
import os
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .database import Base, engine, SessionLocal
from .models import (
    Product,
    Category,
    User,
    ProductVariant,
    ProductImage,
)
from .marketplace import public_products_query, serialize_marketplace_product
from .security import get_optional_current_user

from .routes.auth import router as auth_router
from .routes.admin import router as admin_router
from .routes.admin_marketplace import router as admin_marketplace_router
from .routes.admin_marketplace import users_router as admin_users_router
from .routes.marketplace import router as marketplace_router
from .routes.marketplace import wishlist_router
from .routes.sellers import router as sellers_router
from .cart import router as cart_router
from .orders import router as orders_router
from .admin_orders import router as admin_orders_router


app = FastAPI(
    title="Plantora API",
    description="Plantora botanical marketplace",
    version="1.0.0",
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Create missing database tables without deleting existing data.
Base.metadata.create_all(bind=engine)

upload_directory = Path(
    os.getenv(
        "PLANTORA_UPLOAD_DIR",
        str(Path(__file__).resolve().parents[1] / "uploads"),
    )
).resolve()
upload_directory.mkdir(parents=True, exist_ok=True)
app.mount(
    "/uploads",
    StaticFiles(directory=str(upload_directory)),
    name="uploads",
)


# Register API routes.
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(admin_marketplace_router)
app.include_router(admin_users_router)
app.include_router(marketplace_router)
app.include_router(wishlist_router)
app.include_router(sellers_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(admin_orders_router)


# Create sample data only if the database is empty.
db = SessionLocal()

try:
    if db.query(Category).count() == 0:
        db.add_all([
            Category(name="Electronics"),
            Category(name="Fashion"),
            Category(name="Accessories"),
        ])
        db.commit()

    if db.query(Product).count() == 0:
        electronics = db.query(Category).filter_by(
            name="Electronics"
        ).first()

        fashion = db.query(Category).filter_by(
            name="Fashion"
        ).first()

        accessories = db.query(Category).filter_by(
            name="Accessories"
        ).first()

        db.add_all([
            Product(
                name="Wireless Headphones",
                price=1499,
                description="Enjoy clear sound with wireless headphones.",
                category_id=electronics.id,
                stock_quantity=20,
            ),
            Product(
                name="Smart Watch",
                price=2499,
                description="A stylish smartwatch for everyday use.",
                category_id=electronics.id,
                stock_quantity=20,
            ),
            Product(
                name="Running Shoes",
                price=1999,
                description="Comfortable shoes for running and fitness.",
                category_id=fashion.id,
                stock_quantity=20,
            ),
            Product(
                name="Travel Backpack",
                price=999,
                description="A spacious backpack for everyday travel.",
                category_id=accessories.id,
                stock_quantity=20,
            ),
        ])
        db.commit()

finally:
    db.close()


@app.get("/")
def home():
    return {"message": "Welcome to Plantora!"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/api/products")
def get_products(current_user: dict | None = Depends(get_optional_current_user)):
    db = SessionLocal()

    try:
        if not current_user or current_user.get("role") != "admin":
            rows = (
                public_products_query(db)
                .order_by(Product.id)
                .all()
            )
            return [
                serialize_marketplace_product(
                    db,
                    product,
                    category,
                    listing,
                    seller,
                )
                for product, listing, seller, category in rows
            ]

        products = db.query(Product).order_by(Product.id).all()

        result = []

        for product in products:
            variants = (
                db.query(ProductVariant)
                .filter(ProductVariant.product_id == product.id)
                .order_by(ProductVariant.id)
                .all()
            )

            images = (
                db.query(ProductImage)
                .filter(ProductImage.product_id == product.id)
                .order_by(ProductImage.sort_order, ProductImage.id)
                .all()
            )

            variant_data = [
                {
                    "id": variant.id,
                    "product_id": variant.product_id,
                    "colour_name": variant.colour_name,
                    "colour_hex": variant.colour_hex,
                    "size_name": variant.size_name,
                    "stock_quantity": variant.stock_quantity,
                }
                for variant in variants
            ]

            image_data = [
                {
                    "id": image.id,
                    "product_id": image.product_id,
                    "variant_id": image.variant_id,
                    "image_url": image.image_url,
                    "sort_order": image.sort_order,
                }
                for image in images
            ]

            # Keep compatibility with products that use only image_url.
            if not image_data and product.image_url:
                image_data.append({
                    "id": None,
                    "product_id": product.id,
                    "variant_id": None,
                    "image_url": product.image_url,
                    "sort_order": 0,
                })

            # When variants exist, their combined stock is authoritative.
            available_stock = (
                sum(variant.stock_quantity for variant in variants)
                if variants
                else product.stock_quantity
            )

            result.append({
                "id": product.id,
                "name": product.name,
                "price": product.price,
                "description": product.description,
                "category_id": product.category_id,
                "stock_quantity": available_stock,
                "image_url": product.image_url,
                "variants": variant_data,
                "images": image_data,
            })

        return result

    finally:
        db.close()


@app.get("/api/categories")
def get_categories():
    db = SessionLocal()

    try:
        categories = db.query(Category).order_by(Category.id).all()

        return [
            {
                "id": category.id,
                "name": category.name,
            }
            for category in categories
        ]

    finally:
        db.close()
