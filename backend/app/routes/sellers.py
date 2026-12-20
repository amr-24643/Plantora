import os
import uuid
from pathlib import Path
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..marketplace import PLANTORA_CATEGORIES, serialize_marketplace_product
from ..models import (
    Category,
    MarketplaceListing,
    Order,
    OrderItem,
    Product,
    ProductImage,
    ProductVariant,
    SellerOrderItem,
    SellerProfile,
    User,
)
from ..security import get_current_user


router = APIRouter(prefix="/api/sellers", tags=["Seller Portal"])

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_LISTING_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGES_PER_LISTING = 6
UPLOAD_DIRECTORY = Path(
    os.getenv(
        "PLANTORA_UPLOAD_DIR",
        str(Path(__file__).resolve().parents[2] / "uploads"),
    )
).resolve()
IMAGE_TYPES = {
    "image/jpeg": (".jpg", lambda data: data.startswith(b"\xff\xd8\xff")),
    "image/png": (".png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    "image/webp": (
        ".webp",
        lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    ),
}


class SellerApplicationInput(BaseModel):
    store_name: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=20, max_length=1200)
    location: str = Field(min_length=2, max_length=255)
    contact_email: str = Field(
        min_length=5,
        max_length=150,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    contact_phone: str | None = Field(default=None, max_length=40)


class SellerProfileUpdate(SellerApplicationInput):
    pass


class ListingInput(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    price: float = Field(gt=0, le=10_000_000)
    description: str = Field(min_length=10, max_length=500)
    category_id: int = Field(ge=1)
    location: str = Field(min_length=2, max_length=255)
    stock_quantity: int = Field(ge=0, le=1_000_000)
    product_type: Literal["plant", "gardening_product"]
    care_instructions: str | None = Field(default=None, max_length=2000)
    plant_type: str | None = Field(default=None, max_length=100)
    sunlight_requirements: str | None = Field(default=None, max_length=255)
    watering_requirements: str | None = Field(default=None, max_length=255)
    suitable_location: str | None = Field(default=None, max_length=255)
    care_difficulty: str | None = Field(default=None, max_length=50)
    plant_size: str | None = Field(default=None, max_length=100)
    botanical_name: str | None = Field(default=None, max_length=150)
    material: str | None = Field(default=None, max_length=150)
    usage: str | None = Field(default=None, max_length=255)
    original_price: float | None = Field(default=None, gt=0, le=10_000_000)
    delivery_available: bool = True
    estimated_dispatch_days: int = Field(default=3, ge=0, le=90)
    delivery_charge: float = Field(default=0, ge=0, le=1_000_000)


class FulfillmentUpdate(BaseModel):
    status: Literal["processing", "shipped", "delivered"]


class ListingStatusUpdate(BaseModel):
    status: Literal["active", "inactive"]


def _profile_dict(profile: SellerProfile) -> dict:
    return {
        "id": profile.id,
        "user_id": profile.user_id,
        "store_name": profile.store_name,
        "description": profile.description,
        "location": profile.location,
        "contact_email": profile.contact_email,
        "contact_phone": profile.contact_phone,
        "profile_image_url": profile.profile_image_url,
        "approval_status": profile.approval_status,
        "created_at": profile.created_at.isoformat() if profile.created_at else None,
    }


def _get_profile(db: Session, user_id: int) -> SellerProfile | None:
    return (
        db.query(SellerProfile)
        .filter(SellerProfile.user_id == user_id)
        .first()
    )


def _require_approved_seller(db: Session, user_id: int) -> SellerProfile:
    profile = _get_profile(db, user_id)
    if not profile:
        raise HTTPException(
            status_code=403,
            detail="Submit a seller application before listing products.",
        )
    if profile.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail=f"Seller access is {profile.approval_status}.",
        )
    return profile


def _activate_direct_seller(
    db: Session,
    user_id: int,
    location: str,
) -> SellerProfile:
    profile = _get_profile(db, user_id)
    if profile and profile.approval_status == "suspended":
        raise HTTPException(
            status_code=403,
            detail="Seller access is suspended.",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Account no longer exists.")

    if profile is None:
        profile = SellerProfile(
            user_id=user_id,
            store_name=user.name.strip()[:120] or "Plantora Seller",
            description="Independent plant seller on Plantora.",
            location=location,
            contact_email=user.email,
        )
        db.add(profile)

    profile.approval_status = "approved"
    db.flush()
    return profile


def _validate_category(db: Session, category_id: int) -> Category:
    category = db.query(Category).filter(Category.id == category_id).first()
    if not category or category.name not in PLANTORA_CATEGORIES:
        raise HTTPException(
            status_code=422,
            detail="Choose a Plantora marketplace category.",
        )
    return category


def _validate_listing_images(
    images: list[UploadFile],
    max_image_bytes: int = MAX_IMAGE_BYTES,
) -> list[tuple[str, bytes]]:
    if not images:
        raise HTTPException(
            status_code=422,
            detail="Upload at least one product photo.",
        )
    if len(images) > MAX_IMAGES_PER_LISTING:
        raise HTTPException(
            status_code=413,
            detail=f"A listing can include at most {MAX_IMAGES_PER_LISTING} photos.",
        )

    validated = []
    for image in images:
        content_type = (image.content_type or "").lower()
        image_type = IMAGE_TYPES.get(content_type)
        if not image_type:
            raise HTTPException(
                status_code=415,
                detail="Photos must be JPEG, PNG, or WebP images.",
            )

        content = image.file.read(max_image_bytes + 1)
        if len(content) > max_image_bytes:
            max_megabytes = max_image_bytes // (1024 * 1024)
            raise HTTPException(
                status_code=413,
                detail=f"Each product photo must be {max_megabytes} MB or smaller.",
            )
        if not image_type[1](content):
            raise HTTPException(
                status_code=415,
                detail="The photo content does not match its image format.",
            )

        filename = f"{uuid.uuid4().hex}{image_type[0]}"
        validated.append((filename, content))

    return validated


def _apply_listing_values(
    listing: MarketplaceListing,
    data: ListingInput,
) -> None:
    for field in (
        "product_type",
        "care_instructions",
        "location",
        "plant_type",
        "sunlight_requirements",
        "watering_requirements",
        "suitable_location",
        "care_difficulty",
        "plant_size",
        "botanical_name",
        "material",
        "usage",
        "original_price",
        "delivery_available",
        "estimated_dispatch_days",
        "delivery_charge",
    ):
        value = getattr(data, field)
        setattr(listing, field, value.strip() if field == "location" else value)


@router.get("/application")
def get_application_status(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, int(current_user["sub"]))
    if not profile:
        return {"approval_status": None}
    return _profile_dict(profile)


@router.post("/application", status_code=status.HTTP_201_CREATED)
def apply_to_sell(
    data: SellerApplicationInput,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user["sub"])
    profile = _get_profile(db, user_id)
    if profile and profile.approval_status in {"approved", "suspended"}:
        raise HTTPException(
            status_code=409,
            detail=f"Seller application is {profile.approval_status}.",
        )

    values = data.model_dump()
    for field, value in values.items():
        if isinstance(value, str):
            values[field] = value.strip()

    if profile:
        for field, value in values.items():
            setattr(profile, field, value)
        profile.approval_status = "pending"
    else:
        profile = SellerProfile(
            user_id=user_id,
            approval_status="pending",
            **values,
        )
        db.add(profile)

    db.commit()
    db.refresh(profile)
    return _profile_dict(profile)


@router.get("/me")
def get_seller_profile(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, int(current_user["sub"]))
    if not profile:
        raise HTTPException(status_code=404, detail="Seller profile not found.")
    return _profile_dict(profile)


@router.put("/me")
def update_seller_profile(
    data: SellerProfileUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, int(current_user["sub"]))
    if not profile:
        raise HTTPException(status_code=404, detail="Seller profile not found.")
    for field, value in data.model_dump().items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(profile)
    return _profile_dict(profile)


@router.post("/profile-image")
async def upload_profile_image(
    image: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_profile(db, int(current_user["sub"]))
    if not profile:
        raise HTTPException(status_code=404, detail="Seller profile not found.")

    filename, content = _validate_listing_images([image])[0]
    UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)
    path = (UPLOAD_DIRECTORY / filename).resolve()
    if path.parent != UPLOAD_DIRECTORY:
        raise HTTPException(status_code=400, detail="Invalid image path.")

    old_url = profile.profile_image_url
    try:
        path.write_bytes(content)
        profile.profile_image_url = f"/uploads/{filename}"
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise
    finally:
        await image.close()

    if old_url and old_url.startswith("/uploads/"):
        old_path = (UPLOAD_DIRECTORY / Path(old_url).name).resolve()
        if old_path.parent == UPLOAD_DIRECTORY:
            old_path.unlink(missing_ok=True)
    return {"profile_image_url": profile.profile_image_url}


@router.get("/products")
def get_own_products(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    rows = (
        db.query(Product, MarketplaceListing, Category)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .join(Category, Category.id == Product.category_id)
        .filter(MarketplaceListing.seller_id == profile.user_id)
        .order_by(MarketplaceListing.created_at.desc())
        .all()
    )
    return [
        serialize_marketplace_product(
            db,
            product,
            category,
            listing,
            profile,
        )
        for product, listing, category in rows
    ]


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product_listing(
    product_json: str = Form(...),
    images: list[UploadFile] = File(...),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        data = ListingInput.model_validate_json(product_json)
    except ValidationError as error:
        raise HTTPException(status_code=422, detail=error.errors()) from error

    category = _validate_category(db, data.category_id)
    validated_images = _validate_listing_images(
        images,
        max_image_bytes=MAX_LISTING_IMAGE_BYTES,
    )
    saved_files: list[Path] = []

    try:
        profile = _activate_direct_seller(
            db,
            int(current_user["sub"]),
            data.location.strip(),
        )
        product = Product(
            name=data.name.strip(),
            price=data.price,
            description=data.description.strip(),
            category_id=category.id,
            stock_quantity=data.stock_quantity,
        )
        db.add(product)
        db.flush()

        listing = MarketplaceListing(
            product_id=product.id,
            seller_id=profile.user_id,
            listing_status="active",
            approval_status="pending",
        )
        _apply_listing_values(listing, data)
        db.add(listing)
        db.flush()

        UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)
        for sort_order, (filename, content) in enumerate(validated_images):
            path = (UPLOAD_DIRECTORY / filename).resolve()
            if path.parent != UPLOAD_DIRECTORY:
                raise HTTPException(status_code=400, detail="Invalid image path.")
            path.write_bytes(content)
            saved_files.append(path)
            image_url = f"/uploads/{filename}"
            db.add(
                ProductImage(
                    product_id=product.id,
                    image_url=image_url,
                    sort_order=sort_order,
                )
            )
            if sort_order == 0:
                product.image_url = image_url

        db.commit()
        db.refresh(product)
        return {
            "message": "Plant submitted for approval.",
            "product": {
                **serialize_marketplace_product(
                    db,
                    product,
                    category,
                    listing,
                    profile,
                ),
            },
        }
    except Exception:
        db.rollback()
        for path in saved_files:
            path.unlink(missing_ok=True)
        raise
    finally:
        for image in images:
            await image.close()


@router.put("/products/{product_id}")
def update_own_product(
    product_id: int,
    data: ListingInput,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    row = (
        db.query(Product, MarketplaceListing)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .filter(
            Product.id == product_id,
            MarketplaceListing.seller_id == profile.user_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Your listing was not found.")

    product, listing = row
    category = _validate_category(db, data.category_id)
    product.name = data.name.strip()
    product.price = data.price
    product.description = data.description.strip()
    product.category_id = category.id
    product.stock_quantity = data.stock_quantity
    _apply_listing_values(listing, data)
    listing.approval_status = "pending"
    listing.rejection_reason = None
    db.commit()
    db.refresh(product)
    return {
        "message": "Product listing updated.",
        "product": serialize_marketplace_product(
            db,
            product,
            category,
            listing,
            _get_profile(db, profile.user_id),
        ),
    }


@router.patch("/products/{product_id}/status")
def set_own_listing_status(
    product_id: int,
    data: ListingStatusUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    listing = (
        db.query(MarketplaceListing)
        .filter(
            MarketplaceListing.product_id == product_id,
            MarketplaceListing.seller_id == profile.user_id,
        )
        .first()
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Your listing was not found.")
    if listing.listing_status in {"hidden", "rejected"}:
        raise HTTPException(
            status_code=409,
            detail="Only an administrator can restore a moderated listing.",
        )
    if listing.approval_status != "approved" and data.status == "active":
        raise HTTPException(
            status_code=409,
            detail="Your listing must be approved before it can be activated.",
        )
    listing.listing_status = data.status
    db.commit()
    return {"product_id": product_id, "listing_status": listing.listing_status}


@router.post("/products/{product_id}/images", status_code=201)
async def add_own_product_images(
    product_id: int,
    images: list[UploadFile] = File(...),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    row = (
        db.query(Product, MarketplaceListing)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .filter(
            Product.id == product_id,
            MarketplaceListing.seller_id == profile.user_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Your listing was not found.")
    product, listing = row
    existing_count = db.query(ProductImage).filter(
        ProductImage.product_id == product_id
    ).count()
    if existing_count + len(images) > MAX_IMAGES_PER_LISTING:
        raise HTTPException(
            status_code=413,
            detail=f"A listing can include at most {MAX_IMAGES_PER_LISTING} photos.",
        )

    validated_images = _validate_listing_images(
        images,
        max_image_bytes=MAX_LISTING_IMAGE_BYTES,
    )
    saved_files: list[Path] = []
    try:
        UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)
        for filename, content in validated_images:
            path = (UPLOAD_DIRECTORY / filename).resolve()
            if path.parent != UPLOAD_DIRECTORY:
                raise HTTPException(status_code=400, detail="Invalid image path.")
            path.write_bytes(content)
            saved_files.append(path)
            image_url = f"/uploads/{filename}"
            db.add(
                ProductImage(
                    product_id=product_id,
                    image_url=image_url,
                    sort_order=existing_count + len(saved_files) - 1,
                )
            )
            if not product.image_url:
                product.image_url = image_url
        listing.approval_status = "pending"
        listing.rejection_reason = None
        db.commit()
        return {"message": "Product photos added.", "count": len(saved_files)}
    except Exception:
        db.rollback()
        for path in saved_files:
            path.unlink(missing_ok=True)
        raise
    finally:
        for image in images:
            await image.close()


@router.delete("/products/{product_id}/images/{image_id}")
def delete_own_product_image(
    product_id: int,
    image_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    image = (
        db.query(ProductImage)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == ProductImage.product_id,
        )
        .filter(
            ProductImage.id == image_id,
            ProductImage.product_id == product_id,
            MarketplaceListing.seller_id == profile.user_id,
        )
        .first()
    )
    if not image:
        raise HTTPException(status_code=404, detail="Product photo not found.")

    product = db.query(Product).filter(Product.id == product_id).first()
    image_count = (
        db.query(ProductImage)
        .filter(ProductImage.product_id == product_id)
        .count()
    )
    if image_count <= 1:
        raise HTTPException(
            status_code=409,
            detail="A listing must keep at least one product photo.",
        )
    listing = (
        db.query(MarketplaceListing)
        .filter(MarketplaceListing.product_id == product_id)
        .first()
    )
    removed_url = image.image_url
    db.delete(image)
    db.flush()
    remaining = (
        db.query(ProductImage)
        .filter(ProductImage.product_id == product_id)
        .order_by(ProductImage.sort_order, ProductImage.id)
        .all()
    )
    if product and product.image_url == removed_url:
        product.image_url = remaining[0].image_url if remaining else None
    if listing:
        listing.approval_status = "pending"
        listing.rejection_reason = None
    db.commit()

    if removed_url.startswith("/uploads/"):
        filename = Path(removed_url.removeprefix("/uploads/")).name
        path = (UPLOAD_DIRECTORY / filename).resolve()
        if path.parent == UPLOAD_DIRECTORY:
            path.unlink(missing_ok=True)
    return {"message": "Product photo removed."}


@router.get("/orders")
def get_own_orders(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    rows = (
        db.query(Order, OrderItem, SellerOrderItem, Product, User)
        .join(OrderItem, OrderItem.order_id == Order.id)
        .join(
            SellerOrderItem,
            SellerOrderItem.order_item_id == OrderItem.id,
        )
        .join(Product, Product.id == OrderItem.product_id)
        .join(User, User.id == Order.user_id)
        .filter(SellerOrderItem.seller_id == profile.user_id)
        .order_by(Order.id.desc(), OrderItem.id)
        .all()
    )

    orders: dict[int, dict] = {}
    for order, item, seller_item, product, buyer in rows:
        data = orders.setdefault(
            order.id,
            {
                "order_id": order.id,
                "created_at": order.created_at.isoformat() if order.created_at else None,
                "status": order.status,
                "customer_name": buyer.name,
                "products": [],
            },
        )
        variant = (
            db.query(ProductVariant)
            .filter(ProductVariant.id == item.variant_id)
            .first()
            if item.variant_id
            else None
        )
        data["products"].append(
            {
                "order_item_id": item.id,
                "product_id": product.id,
                "product_name": product.name,
                "variant_id": item.variant_id,
                "colour_name": variant.colour_name if variant else None,
                "size_name": variant.size_name if variant else None,
                "quantity": item.quantity,
                "price": item.price,
                "fulfillment_status": seller_item.fulfillment_status,
            }
        )
    return list(orders.values())


@router.patch("/orders/items/{order_item_id}/status")
def update_own_order_item_status(
    order_item_id: int,
    data: FulfillmentUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    seller_item = (
        db.query(SellerOrderItem)
        .filter(
            SellerOrderItem.order_item_id == order_item_id,
            SellerOrderItem.seller_id == profile.user_id,
        )
        .with_for_update()
        .first()
    )
    if not seller_item:
        raise HTTPException(status_code=404, detail="Seller order item not found.")

    order = (
        db.query(Order)
        .join(OrderItem, OrderItem.order_id == Order.id)
        .filter(OrderItem.id == order_item_id)
        .first()
    )
    if not order or order.status == "cancelled":
        raise HTTPException(
            status_code=409,
            detail="Cancelled orders cannot be fulfilled.",
        )

    next_status = {
        "pending": "processing",
        "processing": "shipped",
        "shipped": "delivered",
    }
    if next_status.get(seller_item.fulfillment_status) != data.status:
        raise HTTPException(
            status_code=409,
            detail="Order items must move one fulfilment step forward at a time.",
        )
    seller_item.fulfillment_status = data.status
    db.commit()
    return {
        "order_item_id": order_item_id,
        "fulfillment_status": seller_item.fulfillment_status,
    }


@router.get("/sales")
def get_sales_summary(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _require_approved_seller(db, int(current_user["sub"]))
    total_listings = db.query(MarketplaceListing).filter(
        MarketplaceListing.seller_id == profile.user_id
    ).count()
    active_listings = db.query(MarketplaceListing).filter(
        MarketplaceListing.seller_id == profile.user_id,
        MarketplaceListing.listing_status == "active",
        MarketplaceListing.approval_status == "approved",
    ).count()
    sold = (
        db.query(
            func.coalesce(func.sum(OrderItem.quantity), 0),
            func.coalesce(func.sum(OrderItem.quantity * OrderItem.price), 0),
        )
        .join(
            SellerOrderItem,
            SellerOrderItem.order_item_id == OrderItem.id,
        )
        .filter(SellerOrderItem.seller_id == profile.user_id)
        .one()
    )
    pending_orders = (
        db.query(func.count(func.distinct(Order.id)))
        .join(OrderItem, OrderItem.order_id == Order.id)
        .join(
            SellerOrderItem,
            SellerOrderItem.order_item_id == OrderItem.id,
        )
        .filter(
            SellerOrderItem.seller_id == profile.user_id,
            SellerOrderItem.fulfillment_status.in_(("pending", "processing")),
            Order.status != "cancelled",
        )
        .scalar()
    )
    completed_orders = (
        db.query(func.count(func.distinct(Order.id)))
        .join(OrderItem, OrderItem.order_id == Order.id)
        .join(
            SellerOrderItem,
            SellerOrderItem.order_item_id == OrderItem.id,
        )
        .filter(
            SellerOrderItem.seller_id == profile.user_id,
            SellerOrderItem.fulfillment_status == "delivered",
        )
        .scalar()
    )
    product_performance = (
        db.query(
            Product.id,
            Product.name,
            func.coalesce(func.sum(OrderItem.quantity), 0).label("units_sold"),
            func.coalesce(
                func.sum(OrderItem.quantity * OrderItem.price),
                0,
            ).label("sales_value"),
        )
        .join(OrderItem, OrderItem.product_id == Product.id)
        .join(
            SellerOrderItem,
            SellerOrderItem.order_item_id == OrderItem.id,
        )
        .filter(SellerOrderItem.seller_id == profile.user_id)
        .group_by(Product.id, Product.name)
        .order_by(func.sum(OrderItem.quantity).desc())
        .all()
    )

    return {
        "total_listings": total_listings,
        "active_products": active_listings,
        "pending_orders": pending_orders or 0,
        "completed_orders": completed_orders or 0,
        "units_sold": int(sold[0]),
        "sales_value": float(sold[1]),
        "products": [
            {
                "product_id": row.id,
                "name": row.name,
                "units_sold": int(row.units_sold),
                "sales_value": float(row.sales_value),
            }
            for row in product_performance
        ],
    }
