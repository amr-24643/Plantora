
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from ..database import get_db
from ..models import Product, Category
from ..security import get_admin_user


router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Management"]
)


# REQUEST SCHEMAS

class ProductCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    price: float = Field(gt=0)
    description: str | None = None
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = None
    stock_quantity: int = Field(default=20, ge=0)


class CategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)


class StockUpdate(BaseModel):
    stock_quantity: int = Field(ge=0)


# PRODUCT MANAGEMENT

@router.post(
    "/products",
    status_code=status.HTTP_201_CREATED
)
def add_product(
    product_data: ProductCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    if product_data.category_id is not None:
        category = db.query(Category).filter(
            Category.id == product_data.category_id
        ).first()

        if not category:
            raise HTTPException(
                status_code=404,
                detail="Category not found"
            )

    new_product = Product(
        name=product_data.name,
        price=product_data.price,
        description=product_data.description,
        image_url=product_data.image_url,
        category_id=product_data.category_id,
        stock_quantity=product_data.stock_quantity
    )

    db.add(new_product)
    db.commit()
    db.refresh(new_product)

    return {
        "message": "Product added successfully",
        "product": {
            "id": new_product.id,
            "name": new_product.name,
            "price": new_product.price,
            "description": new_product.description,
            "image_url": new_product.image_url,
            "category_id": new_product.category_id,
            "stock_quantity": new_product.stock_quantity
        }
    }


@router.put("/products/{product_id}")
def update_product(
    product_id: int,
    product_data: ProductCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if product_data.category_id is not None:
        category = db.query(Category).filter(
            Category.id == product_data.category_id
        ).first()

        if not category:
            raise HTTPException(
                status_code=404,
                detail="Category not found"
            )

    product.name = product_data.name
    product.price = product_data.price
    product.description = product_data.description
    product.image_url = product_data.image_url
    product.category_id = product_data.category_id

    if "stock_quantity" in product_data.model_fields_set:
        product.stock_quantity = product_data.stock_quantity

    db.commit()
    db.refresh(product)

    return {
        "message": "Product updated successfully",
        "product": {
            "id": product.id,
            "name": product.name,
            "price": product.price,
            "description": product.description,
            "image_url": product.image_url,
            "category_id": product.category_id,
            "stock_quantity": product.stock_quantity
        }
    }


@router.put("/products/{product_id}/stock")
def update_product_stock(
    product_id: int,
    stock_data: StockUpdate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    product.stock_quantity = stock_data.stock_quantity

    db.commit()
    db.refresh(product)

    return {
        "message": "Stock updated successfully",
        "product_id": product.id,
        "product_name": product.name,
        "stock_quantity": product.stock_quantity
    }


@router.get("/inventory")
def get_inventory(
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    products = db.query(Product).order_by(Product.id).all()

    return [
        {
            "id": product.id,
            "name": product.name,
            "price": product.price,
            "image_url": product.image_url,
            "stock_quantity": product.stock_quantity,
            "stock_status": (
                "Out of stock"
                if product.stock_quantity == 0
                else "Low stock"
                if product.stock_quantity <= 5
                else "In stock"
            )
        }
        for product in products
    ]


@router.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    db.delete(product)
    db.commit()

    return {
        "message": "Product deleted successfully",
        "product_id": product_id
    }


# CATEGORY MANAGEMENT

@router.get("/categories")
def get_admin_categories(
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    categories = db.query(Category).all()

    return [
        {
            "id": category.id,
            "name": category.name
        }
        for category in categories
    ]


@router.post(
    "/categories",
    status_code=status.HTTP_201_CREATED
)
def add_category(
    category_data: CategoryCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    existing_category = db.query(Category).filter(
        Category.name.ilike(category_data.name.strip())
    ).first()

    if existing_category:
        raise HTTPException(
            status_code=400,
            detail="Category already exists"
        )

    new_category = Category(
        name=category_data.name.strip()
    )

    db.add(new_category)
    db.commit()
    db.refresh(new_category)

    return {
        "message": "Category added successfully",
        "category": {
            "id": new_category.id,
            "name": new_category.name
        }
    }


@router.put("/categories/{category_id}")
def update_category(
    category_id: int,
    category_data: CategoryCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    category = db.query(Category).filter(
        Category.id == category_id
    ).first()

    if not category:
        raise HTTPException(
            status_code=404,
            detail="Category not found"
        )

    existing_category = db.query(Category).filter(
        Category.name.ilike(category_data.name.strip()),
        Category.id != category_id
    ).first()

    if existing_category:
        raise HTTPException(
            status_code=400,
            detail="Another category already has this name"
        )

    category.name = category_data.name.strip()

    db.commit()
    db.refresh(category)

    return {
        "message": "Category updated successfully",
        "category": {
            "id": category.id,
            "name": category.name
        }
    }


@router.delete("/categories/{category_id}")
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    category = db.query(Category).filter(
        Category.id == category_id
    ).first()

    if not category:
        raise HTTPException(
            status_code=404,
            detail="Category not found"
        )

    products_using_category = db.query(Product).filter(
        Product.category_id == category_id
    ).count()

    if products_using_category > 0:
        raise HTTPException(
            status_code=400,
            detail=(
                "Cannot delete this category because "
                "products are assigned to it"
            )
        )

    db.delete(category)
    db.commit()

    return {
        "message": "Category deleted successfully",
        "category_id": category_id
    }
