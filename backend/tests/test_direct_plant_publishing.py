import asyncio
import base64
import json
import tempfile
import unittest
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.datastructures import Headers
from starlette.datastructures import UploadFile

from app.database import Base
from app.models import Category, MarketplaceListing, Product, SellerProfile, User
from app.routes.admin_marketplace import (
    ListingApprovalUpdate,
    get_plant_listing_requests,
    update_plant_listing_approval,
)
from app.routes import sellers
from app.routes.marketplace import (
    get_marketplace_product,
    get_marketplace_products,
)
from app.routes.sellers import (
    ListingInput,
    get_own_products,
    update_own_product,
)


ONE_PIXEL_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8"
    "/x8AAwMCAO+jXioAAAAASUVORK5CYII="
)


class DirectPlantPublishingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine)()
        self.uploads = tempfile.TemporaryDirectory()
        self.original_upload_directory = sellers.UPLOAD_DIRECTORY
        sellers.UPLOAD_DIRECTORY = Path(self.uploads.name)

        self.category = Category(name="Indoor Plants")
        self.user = User(
            name="Direct Grower",
            email="grower@example.test",
            hashed_password="test-hash",
            role="customer",
        )
        self.session.add_all([self.category, self.user])
        self.session.commit()

    def tearDown(self):
        sellers.UPLOAD_DIRECTORY = self.original_upload_directory
        self.session.close()
        self.engine.dispose()
        self.uploads.cleanup()

    def test_photos_are_required_before_creating_a_seller_profile(self):
        payload = {
            "name": "Photo Required Plant",
            "category_id": self.category.id,
            "description": "A test plant that needs at least one photo.",
            "location": "Pune",
            "price": 325,
            "stock_quantity": 4,
            "product_type": "plant",
        }

        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                sellers.create_product_listing(
                    product_json=json.dumps(payload),
                    images=[],
                    current_user={"sub": str(self.user.id)},
                    db=self.session,
                )
            )

        self.assertEqual(raised.exception.status_code, 422)
        self.assertEqual(self.session.query(Product).count(), 0)
        self.assertEqual(self.session.query(SellerProfile).count(), 0)

    def test_listing_photos_reject_unsupported_and_oversized_files(self):
        payload = {
            "name": "Validated Fern",
            "category_id": self.category.id,
            "description": "A test plant with validated photo uploads.",
            "location": "Pune",
            "price": 325,
            "stock_quantity": 4,
            "product_type": "plant",
        }
        invalid_photos = [
            (
                UploadFile(
                    filename="fern.gif",
                    file=BytesIO(b"GIF89a"),
                    headers=Headers({"content-type": "image/gif"}),
                ),
                415,
            ),
            (
                UploadFile(
                    filename="large-fern.png",
                    file=BytesIO(
                        ONE_PIXEL_PNG + b"x" * (5 * 1024 * 1024)
                    ),
                    headers=Headers({"content-type": "image/png"}),
                ),
                413,
            ),
        ]
        for photo, expected_status in invalid_photos:
            with self.subTest(expected_status=expected_status):
                try:
                    with self.assertRaises(HTTPException) as raised:
                        asyncio.run(
                            sellers.create_product_listing(
                                product_json=json.dumps(payload),
                                images=[photo],
                                current_user={"sub": str(self.user.id)},
                                db=self.session,
                            )
                        )
                    self.assertEqual(
                        raised.exception.status_code,
                        expected_status,
                    )
                finally:
                    asyncio.run(photo.close())

        self.assertEqual(self.session.query(Product).count(), 0)
        self.assertEqual(self.session.query(SellerProfile).count(), 0)

    def test_plant_submission_stays_hidden_until_admin_approval(self):
        payload = {
            "name": "Test Fern",
            "category_id": self.category.id,
            "description": "A compact fern ready for an indoor space.",
            "location": "Pune",
            "price": 325,
            "stock_quantity": 4,
            "product_type": "plant",
        }
        photos = [
            UploadFile(
                filename=f"fern-{index}.png",
                file=BytesIO(ONE_PIXEL_PNG),
                headers=Headers({"content-type": "image/png"}),
            )
            for index in range(2)
        ]

        result = asyncio.run(
            sellers.create_product_listing(
                product_json=json.dumps(payload),
                images=photos,
                current_user={"sub": str(self.user.id)},
                db=self.session,
            )
        )

        product = result["product"]
        self.assertEqual(product["name"], "Test Fern")
        self.assertEqual(product["location"], "Pune")
        self.assertEqual(product["stock_quantity"], 4)
        self.assertEqual(len(product["images"]), 2)
        self.assertEqual(product["approval_status"], "pending")
        image_path = Path(self.uploads.name) / Path(
            product["images"][0]["image_url"]
        ).name
        self.assertTrue(Path(image_path).is_file())
        with self.assertRaises(HTTPException) as raised:
            get_marketplace_product(product["id"], self.session)
        self.assertEqual(raised.exception.status_code, 404)
        self.assertEqual(
            get_marketplace_products(
                search="Test Fern",
                category_id=None,
                min_price=None,
                max_price=None,
                in_stock=None,
                sort="recommended",
                db=self.session,
            ),
            [],
        )

        requests = get_plant_listing_requests(
            _admin={"sub": "999"},
            db=self.session,
        )
        self.assertEqual(len(requests), 1)
        self.assertEqual(len(requests[0]["images"]), 2)

        profile = (
            self.session.query(SellerProfile)
            .filter_by(user_id=self.user.id)
            .one()
        )
        self.assertEqual(profile.approval_status, "approved")
        self.assertEqual(
            self.session.query(MarketplaceListing)
            .filter_by(product_id=product["id"])
            .one()
            .location,
            "Pune",
        )

        owner_update = ListingInput(**{**payload, "name": "Renamed Fern"})
        update_own_product(
            product["id"],
            owner_update,
            {"sub": str(self.user.id)},
            self.session,
        )
        listing = (
            self.session.query(MarketplaceListing)
            .filter_by(product_id=product["id"])
            .one()
        )
        self.assertEqual(listing.approval_status, "pending")
        with self.assertRaises(HTTPException) as raised:
            get_marketplace_product(product["id"], self.session)
        self.assertEqual(raised.exception.status_code, 404)

        update_plant_listing_approval(
            product["id"],
            ListingApprovalUpdate(status="approved"),
            _admin={"sub": "999"},
            db=self.session,
        )
        public_product = get_marketplace_product(product["id"], self.session)
        self.assertEqual(len(public_product["images"]), 2)
        self.assertEqual(public_product["images"], product["images"])
        seller_products = get_own_products(
            current_user={"sub": str(self.user.id)},
            db=self.session,
        )
        self.assertEqual(len(seller_products[0]["images"]), 2)
        for search_term in ("fern", "INDOOR PLANTS", "direct GROWER"):
            with self.subTest(search_term=search_term):
                matches = get_marketplace_products(
                    search=search_term,
                    category_id=None,
                    min_price=None,
                    max_price=None,
                    in_stock=None,
                    sort="recommended",
                    db=self.session,
                )
                self.assertIn(
                    product["id"],
                    [match["id"] for match in matches],
                )

        self.assertEqual(
            listing.location,
            "Pune",
        )

        other_user = User(
            name="Other Grower",
            email="other@example.test",
            hashed_password="test-hash",
            role="customer",
        )
        self.session.add(other_user)
        self.session.flush()
        self.session.add(
            SellerProfile(
                user_id=other_user.id,
                store_name="Other Grower",
                description="Another independent plant store.",
                location="Delhi",
                contact_email=other_user.email,
                approval_status="approved",
            )
        )
        self.session.commit()

        update_data = ListingInput(**{**payload, "name": "Renamed Fern"})
        with self.assertRaises(HTTPException) as raised:
            update_own_product(
                product["id"],
                update_data,
                {"sub": str(other_user.id)},
                self.session,
            )
        self.assertEqual(raised.exception.status_code, 404)

    def test_admin_rejection_requires_reason_and_seller_can_track_rejection(self):
        payload = {
            "name": "Rejected Fern",
            "category_id": self.category.id,
            "description": "A test plant submitted for approval review.",
            "location": "Pune",
            "price": 325,
            "stock_quantity": 4,
            "product_type": "plant",
        }
        photos = [
            UploadFile(
                filename=f"fern-{index}.png",
                file=BytesIO(ONE_PIXEL_PNG),
                headers=Headers({"content-type": "image/png"}),
            )
            for index in range(2)
        ]
        result = asyncio.run(
            sellers.create_product_listing(
                product_json=json.dumps(payload),
                images=photos,
                current_user={"sub": str(self.user.id)},
                db=self.session,
            )
        )
        product_id = result["product"]["id"]

        with self.assertRaises(HTTPException) as raised:
            update_plant_listing_approval(
                product_id,
                ListingApprovalUpdate(status="rejected"),
                _admin={"sub": "999"},
                db=self.session,
            )
        self.assertEqual(raised.exception.status_code, 422)

        update_plant_listing_approval(
            product_id,
            ListingApprovalUpdate(
                status="rejected",
                rejection_reason="Please provide clearer photos.",
            ),
            _admin={"sub": "999"},
            db=self.session,
        )

        with self.assertRaises(HTTPException) as raised:
            get_marketplace_product(product_id, self.session)
        self.assertEqual(raised.exception.status_code, 404)
        seller_products = get_own_products(
            current_user={"sub": str(self.user.id)},
            db=self.session,
        )
        self.assertEqual(seller_products[0]["approval_status"], "rejected")
        self.assertEqual(
            seller_products[0]["rejection_reason"],
            "Please provide clearer photos.",
        )
        requests = get_plant_listing_requests(
            _admin={"sub": "999"},
            db=self.session,
        )
        self.assertEqual(len(requests[0]["images"]), 2)


if __name__ == "__main__":
    unittest.main()
