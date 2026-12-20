
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field, model_validator

from ..database import get_db
from ..models import (
    Product,
    Category,
    ProductVariant,
    ProductImage,
    CartItem,
    OrderItem,
)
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


class VariantCreate(BaseModel):
    colour_name: str | None = Field(default=None, min_length=1, max_length=50)
    colour_hex: str | None = Field(
        default=None, pattern=r"^#[0-9A-Fa-f]{6}$"
    )
    size_name: str | None = Field(default=None, min_length=1, max_length=50)
    stock_quantity: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_options(self):
        self.colour_name = self.colour_name.strip() if self.colour_name else None
        self.size_name = self.size_name.strip() if self.size_name else None

        if not self.colour_name and not self.size_name:
            raise ValueError("Provide a colour, a size, or both.")

        if self.colour_name and not self.colour_hex:
            self.colour_hex = "#808080"
        elif not self.colour_name:
            self.colour_hex = None

        return self


class VariantUpdate(BaseModel):
    colour_name: str | None = Field(default=None, min_length=1, max_length=50)
    colour_hex: str | None = Field(
        default=None, pattern=r"^#[0-9A-Fa-f]{6}$"
    )
    size_name: str | None = Field(default=None, min_length=1, max_length=50)
    stock_quantity: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_options(self):
        self.colour_name = self.colour_name.strip() if self.colour_name else None
        self.size_name = self.size_name.strip() if self.size_name else None

        if not self.colour_name and not self.size_name:
            raise ValueError("Provide a colour, a size, or both.")

        if self.colour_name and not self.colour_hex:
            self.colour_hex = "#808080"
        elif not self.colour_name:
            self.colour_hex = None

        return self


class ProductImageCreate(BaseModel):
    image_url: str = Field(min_length=5, max_length=1000)
    variant_id: int | None = None
    sort_order: int = Field(default=0, ge=0)


# HELPERS

def update_product_total_stock(db: Session, product_id: int):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        return

    variants = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id
    ).all()

    if variants:
        product.stock_quantity = sum(
            variant.stock_quantity for variant in variants
        )


def get_product_or_404(db: Session, product_id: int):
    product = db.query(Product).filter(
        Product.id == product_id
    ).first()

    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    return product


# PRODUCT MANAGEMENT

@router.post("/products", status_code=status.HTTP_201_CREATED)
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
            raise HTTPException(status_code=404, detail="Category not found")

    new_product = Product(
        name=product_data.name,
        price=product_data.price,
        description=product_data.description,
        image_url=product_data.image_url,
        category_id=product_data.category_id,
        stock_quantity=product_data.stock_quantity,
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
            "stock_quantity": new_product.stock_quantity,
        }
    }


def find_matching_variant(
    db: Session,
    product_id: int,
    colour_name: str | None,
    size_name: str | None,
    exclude_variant_id: int | None = None,
):
    query = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id
    )

    if colour_name:
        query = query.filter(
            ProductVariant.colour_name.ilike(colour_name)
        )
    else:
        query = query.filter(ProductVariant.colour_name.is_(None))

    if size_name:
        query = query.filter(ProductVariant.size_name.ilike(size_name))
    else:
        query = query.filter(ProductVariant.size_name.is_(None))

    if exclude_variant_id is not None:
        query = query.filter(ProductVariant.id != exclude_variant_id)

    return query.first()


@router.put("/products/{product_id}")
def update_product(
    product_id: int,
    product_data: ProductCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = get_product_or_404(db, product_id)

    if product_data.category_id is not None:
        category = db.query(Category).filter(
            Category.id == product_data.category_id
        ).first()

        if not category:
            raise HTTPException(status_code=404, detail="Category not found")

    product.name = product_data.name
    product.price = product_data.price
    product.description = product_data.description
    product.image_url = product_data.image_url
    product.category_id = product_data.category_id

    # Variant stock is authoritative when variants exist.
    has_variants = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id
    ).first()

    if not has_variants:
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
            "stock_quantity": product.stock_quantity,
        }
    }


@router.put("/products/{product_id}/stock")
def update_product_stock(
    product_id: int,
    stock_data: StockUpdate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = get_product_or_404(db, product_id)

    has_variants = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id
    ).first()

    if has_variants:
        raise HTTPException(
            status_code=400,
            detail="Update stock separately for each product option."
        )

    product.stock_quantity = stock_data.stock_quantity

    db.commit()
    db.refresh(product)

    return {
        "message": "Stock updated successfully",
        "product_id": product.id,
        "product_name": product.name,
        "stock_quantity": product.stock_quantity,
    }


@router.get("/inventory")
def get_inventory(
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    products = db.query(Product).order_by(Product.id).all()

    result = []

    for product in products:
        variants = db.query(ProductVariant).filter(
            ProductVariant.product_id == product.id
        ).all()

        result.append({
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
            ),
            "variants": [
                {
                    "id": v.id,
                    "colour_name": v.colour_name,
                    "colour_hex": v.colour_hex,
                    "size_name": v.size_name,
                    "stock_quantity": v.stock_quantity,
                }
                for v in variants
            ],
        })

    return result


@router.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    product = get_product_or_404(db, product_id)

    db.delete(product)
    db.commit()

    return {
        "message": "Product deleted successfully",
        "product_id": product_id,
    }


# PRODUCT COLOUR / VARIANT MANAGEMENT

@router.get("/products/{product_id}/variants")
def get_product_variants(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    get_product_or_404(db, product_id)

    variants = db.query(ProductVariant).filter(
        ProductVariant.product_id == product_id
    ).order_by(ProductVariant.id).all()

    return [
        {
            "id": v.id,
            "product_id": v.product_id,
            "colour_name": v.colour_name,
            "colour_hex": v.colour_hex,
            "size_name": v.size_name,
            "stock_quantity": v.stock_quantity,
        }
        for v in variants
    ]


@router.post("/products/{product_id}/variants", status_code=201)
def add_product_variant(
    product_id: int,
    variant_data: VariantCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    get_product_or_404(db, product_id)

    existing = find_matching_variant(
        db,
        product_id,
        variant_data.colour_name,
        variant_data.size_name,
    )

    if existing:
        raise HTTPException(
            status_code=400,
            detail="This product option already exists.",
        )

    variant = ProductVariant(
        product_id=product_id,
        colour_name=variant_data.colour_name,
        colour_hex=variant_data.colour_hex,
        size_name=variant_data.size_name,
        stock_quantity=variant_data.stock_quantity,
    )

    db.add(variant)
    db.flush()

    update_product_total_stock(db, product_id)

    db.commit()
    db.refresh(variant)

    return {
        "message": "Product option added successfully",
        "variant": {
            "id": variant.id,
            "product_id": variant.product_id,
            "colour_name": variant.colour_name,
            "colour_hex": variant.colour_hex,
            "size_name": variant.size_name,
            "stock_quantity": variant.stock_quantity,
        }
    }


@router.put("/variants/{variant_id}")
def update_product_variant(
    variant_id: int,
    variant_data: VariantUpdate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id
    ).first()

    if not variant:
        raise HTTPException(status_code=404, detail="Product option not found")

    duplicate = find_matching_variant(
        db,
        variant.product_id,
        variant_data.colour_name,
        variant_data.size_name,
        exclude_variant_id=variant_id,
    )

    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="This product option already exists.",
        )

    variant.colour_name = variant_data.colour_name
    variant.colour_hex = variant_data.colour_hex
    variant.size_name = variant_data.size_name
    variant.stock_quantity = variant_data.stock_quantity

    update_product_total_stock(db, variant.product_id)

    db.commit()
    db.refresh(variant)

    return {
        "message": "Product option updated successfully",
        "variant": {
            "id": variant.id,
            "product_id": variant.product_id,
            "colour_name": variant.colour_name,
            "colour_hex": variant.colour_hex,
            "size_name": variant.size_name,
            "stock_quantity": variant.stock_quantity,
        }
    }


@router.delete("/variants/{variant_id}")
def delete_product_variant(
    variant_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    variant = db.query(ProductVariant).filter(
        ProductVariant.id == variant_id
    ).first()

    if not variant:
        raise HTTPException(status_code=404, detail="Product option not found")

    # Keep cart and order history references valid.
    in_cart = db.query(CartItem).filter(
        CartItem.variant_id == variant_id
    ).first()

    in_orders = db.query(OrderItem).filter(
        OrderItem.variant_id == variant_id
    ).first()

    if in_cart or in_orders:
        raise HTTPException(
            status_code=409,
            detail="This product option is used in a cart or order and cannot be deleted."
        )

    product_id = variant.product_id
    db.delete(variant)
    db.flush()

    update_product_total_stock(db, product_id)

    db.commit()

    return {"message": "Product option deleted successfully"}


# PRODUCT IMAGE MANAGEMENT

@router.get("/products/{product_id}/images")
def get_product_images(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    get_product_or_404(db, product_id)

    images = db.query(ProductImage).filter(
        ProductImage.product_id == product_id
    ).order_by(ProductImage.sort_order, ProductImage.id).all()

    return [
        {
            "id": image.id,
            "product_id": image.product_id,
            "variant_id": image.variant_id,
            "image_url": image.image_url,
            "sort_order": image.sort_order,
        }
        for image in images
    ]


@router.post("/products/{product_id}/images", status_code=201)
def add_product_image(
    product_id: int,
    image_data: ProductImageCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    get_product_or_404(db, product_id)

    if image_data.variant_id is not None:
        variant = db.query(ProductVariant).filter(
            ProductVariant.id == image_data.variant_id,
            ProductVariant.product_id == product_id
        ).first()

        if not variant:
            raise HTTPException(
                status_code=404,
                detail="Colour variant not found for this product"
            )

    image = ProductImage(
        product_id=product_id,
        variant_id=image_data.variant_id,
        image_url=image_data.image_url.strip(),
        sort_order=image_data.sort_order,
    )

    db.add(image)
    db.commit()
    db.refresh(image)

    return {
        "message": "Product image added successfully",
        "image": {
            "id": image.id,
            "product_id": image.product_id,
            "variant_id": image.variant_id,
            "image_url": image.image_url,
            "sort_order": image.sort_order,
        }
    }


@router.delete("/images/{image_id}")
def delete_product_image(
    image_id: int,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    image = db.query(ProductImage).filter(
        ProductImage.id == image_id
    ).first()

    if not image:
        raise HTTPException(status_code=404, detail="Image not found")

    db.delete(image)
    db.commit()

    return {"message": "Product image deleted successfully"}


# CATEGORY MANAGEMENT

@router.get("/categories")
def get_admin_categories(
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    categories = db.query(Category).order_by(Category.id).all()

    return [
        {"id": category.id, "name": category.name}
        for category in categories
    ]


@router.post("/categories", status_code=status.HTTP_201_CREATED)
def add_category(
    category_data: CategoryCreate,
    db: Session = Depends(get_db),
    current_admin: dict = Depends(get_admin_user)
):
    name = category_data.name.strip()

    existing = db.query(Category).filter(
        Category.name.ilike(name)
    ).first()

    if existing:
        raise HTTPException(status_code=400, detail="Category already exists")

    category = Category(name=name)
    db.add(category)
    db.commit()
    db.refresh(category)

    return {
        "message": "Category added successfully",
        "category": {"id": category.id, "name": category.name}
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
        raise HTTPException(status_code=404, detail="Category not found")

    name = category_data.name.strip()

    existing = db.query(Category).filter(
        Category.name.ilike(name),
        Category.id != category_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Another category already has this name"
        )

    category.name = name
    db.commit()
    db.refresh(category)

    return {
        "message": "Category updated successfully",
        "category": {"id": category.id, "name": category.name}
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
        raise HTTPException(status_code=404, detail="Category not found")

    products_using_category = db.query(Product).filter(
        Product.category_id == category_id
    ).count()

    if products_using_category > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete this category because products are assigned to it"
        )

    db.delete(category)
    db.commit()

    return {
        "message": "Category deleted successfully",
        "category_id": category_id
    }
