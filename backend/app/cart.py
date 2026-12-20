
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import get_db
from .models import Cart, CartItem, Product, ProductVariant
from .marketplace import is_marketplace_product_visible
from .security import get_current_user

router = APIRouter(prefix="/api/cart", tags=["Shopping Cart"])


class CartQuantityUpdate(BaseModel):
    quantity: int = Field(ge=1, le=999)


def get_or_create_cart(db: Session, user_id: int) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user_id).first()

    if cart:
        return cart

    cart = Cart(user_id=user_id)
    db.add(cart)
    db.flush()
    return cart


def get_product_or_404(db: Session, product_id: int):
    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .with_for_update()
        .first()
    )

    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if not is_marketplace_product_visible(db, product.id):
        raise HTTPException(status_code=404, detail="Product not found")

    return product


def get_selected_variant(
    db: Session,
    product_id: int,
    variant_id: int | None,
):
    variants_exist = db.query(ProductVariant.id).filter(
        ProductVariant.product_id == product_id
    ).first()

    if variants_exist and variant_id is None:
        raise HTTPException(
            status_code=400,
            detail="Please select a product option first."
        )

    if variant_id is None:
        return None

    variant = (
        db.query(ProductVariant)
        .filter(
            ProductVariant.id == variant_id,
            ProductVariant.product_id == product_id,
        )
        .with_for_update()
        .first()
    )

    if not variant:
        raise HTTPException(
            status_code=404,
            detail="Selected product option not found."
        )

    return variant


def get_cart_item(
    db: Session,
    cart_id: int,
    product_id: int,
    variant_id: int | None,
):
    query = db.query(CartItem).filter(
        CartItem.cart_id == cart_id,
        CartItem.product_id == product_id,
    )

    if variant_id is None:
        query = query.filter(CartItem.variant_id.is_(None))
    else:
        query = query.filter(CartItem.variant_id == variant_id)

    return query.with_for_update().first()


@router.get("/")
def view_cart(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))
    cart = get_or_create_cart(db, user_id)

    rows = (
        db.query(CartItem, Product, ProductVariant)
        .join(Product, Product.id == CartItem.product_id)
        .outerjoin(
            ProductVariant,
            ProductVariant.id == CartItem.variant_id
        )
        .filter(CartItem.cart_id == cart.id)
        .order_by(CartItem.id)
        .all()
    )

    items = []
    total = 0.0

    for item, product, variant in rows:
        is_available = is_marketplace_product_visible(db, product.id)
        stock = (
            variant.stock_quantity
            if variant
            else product.stock_quantity
        ) if is_available else 0

        subtotal = (
            round(float(product.price) * item.quantity, 2)
            if is_available
            else 0
        )
        total += subtotal

        items.append({
            "id": item.id,
            "product_id": product.id,
            "variant_id": variant.id if variant else None,
            "name": product.name,
            "colour_name": variant.colour_name if variant else None,
            "colour_hex": variant.colour_hex if variant else None,
            "size_name": variant.size_name if variant else None,
            "price": product.price,
            "quantity": item.quantity,
            "stock_quantity": stock,
            "subtotal": subtotal,
            "is_available": is_available,
        })

    db.commit()

    return {
        "cart_id": cart.id,
        "items": items,
        "total": round(total, 2),
    }


@router.post("/add/{product_id}")
def add_to_cart(
    product_id: int,
    variant_id: int | None = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))

    product = get_product_or_404(db, product_id)

    variant = get_selected_variant(
        db,
        product_id,
        variant_id,
    )

    stock = (
        variant.stock_quantity
        if variant
        else product.stock_quantity
    )

    if stock <= 0:
        raise HTTPException(
            status_code=409,
            detail="This product option is out of stock."
            if variant
            else "This product is out of stock."
        )

    cart = get_or_create_cart(db, user_id)

    cart_item = get_cart_item(
        db,
        cart.id,
        product_id,
        variant.id if variant else None,
    )

    current_quantity = cart_item.quantity if cart_item else 0

    if current_quantity + 1 > stock:
        option_description = ", ".join(
            option
            for option in (
                f"colour {variant.colour_name}" if variant and variant.colour_name else None,
                f"size {variant.size_name}" if variant and variant.size_name else None,
            )
            if option
        )
        raise HTTPException(
            status_code=409,
            detail=(
                f"Only {stock} unit(s) of {product.name}"
                + (f" ({option_description})" if option_description else "")
                + f" are available. Your cart already contains "
                f"{current_quantity}."
            ),
        )

    if cart_item:
        cart_item.quantity += 1
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=product_id,
                variant_id=variant.id if variant else None,
                quantity=1,
            )
        )

    db.commit()

    return {
        "message": "Product added to cart successfully",
        "product_id": product_id,
        "variant_id": variant.id if variant else None,
    }


@router.put("/quantity/{product_id}")
def update_cart_quantity(
    product_id: int,
    quantity_data: CartQuantityUpdate,
    variant_id: int | None = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))

    product = get_product_or_404(db, product_id)

    variant = get_selected_variant(
        db,
        product_id,
        variant_id,
    )

    stock = (
        variant.stock_quantity
        if variant
        else product.stock_quantity
    )

    cart = get_or_create_cart(db, user_id)

    item = get_cart_item(
        db,
        cart.id,
        product_id,
        variant.id if variant else None,
    )

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Product not found in cart"
        )

    if quantity_data.quantity > stock:
        raise HTTPException(
            status_code=409,
            detail=f"Only {stock} unit(s) are available."
        )

    item.quantity = quantity_data.quantity
    db.commit()

    return {
        "message": "Cart quantity updated",
        "quantity": item.quantity,
        "variant_id": variant.id if variant else None,
    }


@router.delete("/remove/{product_id}")
def remove_from_cart(
    product_id: int,
    variant_id: int | None = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))

    cart = get_or_create_cart(db, user_id)

    item = get_cart_item(
        db,
        cart.id,
        product_id,
        variant_id,
    )

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Product not found in cart"
        )

    db.delete(item)
    db.commit()

    return {"message": "Product removed from cart successfully"}
