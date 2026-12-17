
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine, SessionLocal
from .models import Product, Category, User

from .routes.auth import router as auth_router
from .routes.admin import router as admin_router
from .cart import router as cart_router
from .orders import router as orders_router
from .admin_orders import router as admin_orders_router


app = FastAPI(
    title="ShopSphere API",
    description="Cloud-Native E-Commerce Platform",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


Base.metadata.create_all(bind=engine)


app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(admin_orders_router)


# Sample categories and products
db = SessionLocal()

try:
    if db.query(Category).count() == 0:
        categories = [
            Category(name="Electronics"),
            Category(name="Fashion"),
            Category(name="Accessories"),
        ]

        db.add_all(categories)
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

        products = [
            Product(
                name="Wireless Headphones",
                price=1499,
                category_id=electronics.id,
                stock_quantity=20
            ),
            Product(
                name="Smart Watch",
                price=2499,
                category_id=electronics.id,
                stock_quantity=20
            ),
            Product(
                name="Running Shoes",
                price=1999,
                category_id=fashion.id,
                stock_quantity=20
            ),
            Product(
                name="Travel Backpack",
                price=999,
                category_id=accessories.id,
                stock_quantity=20
            ),
        ]

        db.add_all(products)
        db.commit()

finally:
    db.close()


@app.get("/")
def home():
    return {"message": "Welcome to ShopSphere!"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/api/products")
def get_products():
    db = SessionLocal()

    try:
        products = db.query(Product).all()

        return [
            {
                "id": product.id,
                "name": product.name,
                "price": product.price,
                "description": product.description,
                "category_id": product.category_id,
                "stock_quantity": product.stock_quantity
            }
            for product in products
        ]

    finally:
        db.close()


@app.get("/api/categories")
def get_categories():
    db = SessionLocal()

    try:
        categories = db.query(Category).all()

        return [
            {
                "id": category.id,
                "name": category.name
            }
            for category in categories
        ]

    finally:
        db.close()
