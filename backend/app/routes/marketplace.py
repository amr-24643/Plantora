from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..marketplace import (
    PLANTORA_CATEGORIES,
    is_marketplace_product_visible,
    public_products_query,
    serialize_marketplace_product,
)
from ..models import Category, Product, SellerProfile, WishlistItem
from ..security import get_current_user


router = APIRouter(tags=["Plantora Marketplace"])
wishlist_router = APIRouter(prefix="/api/wishlist", tags=["Wishlist"])


@router.get("/api/marketplace/categories")
def get_marketplace_categories(db: Session = Depends(get_db)):
    categories = (
        db.query(Category)
        .filter(Category.name.in_(PLANTORA_CATEGORIES))
        .order_by(Category.id)
        .all()
    )
    return [{"id": category.id, "name": category.name} for category in categories]


@router.get("/api/marketplace/products")
def get_marketplace_products(
    search: str | None = Query(default=None, max_length=100),
    category_id: int | None = Query(default=None, ge=1),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    in_stock: bool | None = None,
    sort: str = Query(default="recommended"),
    db: Session = Depends(get_db),
):
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Minimum price cannot exceed maximum price.",
        )

    if sort not in {"recommended", "newest", "price-low", "price-high"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported product sort.",
        )

    query = public_products_query(db)

    if category_id is not None:
        query = query.filter(Product.category_id == category_id)
    if min_price is not None:
        query = query.filter(Product.price >= min_price)
    if max_price is not None:
        query = query.filter(Product.price <= max_price)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.description.ilike(term),
                Category.name.ilike(term),
                SellerProfile.store_name.ilike(term),
            )
        )

    if sort == "newest":
        query = query.order_by(Product.id.desc())
    elif sort == "price-low":
        query = query.order_by(Product.price.asc(), Product.id.desc())
    elif sort == "price-high":
        query = query.order_by(Product.price.desc(), Product.id.desc())
    else:
        query = query.order_by(Product.id.asc())

    result = []
    for product, listing, seller, category in query.all():
        serialized_product = serialize_marketplace_product(
            db,
            product,
            category,
            listing,
            seller,
        )
        if (
            in_stock is not None
            and (serialized_product["stock_quantity"] > 0) != in_stock
        ):
            continue
        result.append(serialized_product)

    return result


@router.get("/api/marketplace/products/{product_id}")
def get_marketplace_product(
    product_id: int,
    db: Session = Depends(get_db),
):
    row = (
        public_products_query(db)
        .filter(Product.id == product_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Plant not found.")

    product, listing, seller, category = row
    return serialize_marketplace_product(
        db,
        product,
        category,
        listing,
        seller,
    )


@wishlist_router.get("/")
def get_wishlist(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user["sub"])
    items = (
        db.query(WishlistItem.product_id)
        .filter(WishlistItem.user_id == user_id)
        .order_by(WishlistItem.created_at.desc())
        .all()
    )
    return {"items": [product_id for (product_id,) in items]}


@wishlist_router.post("/{product_id}", status_code=status.HTTP_201_CREATED)
def add_wishlist_item(
    product_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not is_marketplace_product_visible(db, product_id):
        raise HTTPException(status_code=404, detail="Plant not found.")

    user_id = int(current_user["sub"])
    exists = (
        db.query(WishlistItem)
        .filter(
            WishlistItem.user_id == user_id,
            WishlistItem.product_id == product_id,
        )
        .first()
    )
    if not exists:
        db.add(WishlistItem(user_id=user_id, product_id=product_id))
        db.commit()
    return {"message": "Plant saved to wishlist.", "product_id": product_id}


@wishlist_router.delete("/{product_id}")
def remove_wishlist_item(
    product_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(WishlistItem)
        .filter(
            WishlistItem.user_id == int(current_user["sub"]),
            WishlistItem.product_id == product_id,
        )
        .first()
    )
    if item:
        db.delete(item)
        db.commit()
    return {"message": "Plant removed from wishlist.", "product_id": product_id}
