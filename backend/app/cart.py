from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import get_db
from .models import Cart, CartItem, Product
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


@router.get("/")
def view_cart(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))
    cart = get_or_create_cart(db, user_id)

    rows = (
        db.query(CartItem, Product)
        .join(Product, Product.id == CartItem.product_id)
        .filter(CartItem.cart_id == cart.id)
        .order_by(CartItem.id)
        .all()
    )

    items = []
    total = 0.0
    for item, product in rows:
        subtotal = round(float(product.price) * item.quantity, 2)
        total += subtotal
        items.append({
            "id": item.id,
            "product_id": product.id,
            "name": product.name,
            "price": product.price,
            "quantity": item.quantity,
            "stock_quantity": product.stock_quantity,
            "subtotal": subtotal,
        })

    db.commit()
    return {"cart_id": cart.id, "items": items, "total": round(total, 2)}


@router.post("/add/{product_id}")
def add_to_cart(
    product_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))

    # Lock the product while checking and changing the cart quantity. This
    # prevents two simultaneous add requests from exceeding available stock.
    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .with_for_update()
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if product.stock_quantity <= 0:
        raise HTTPException(status_code=409, detail="This product is out of stock")

    cart = get_or_create_cart(db, user_id)
    cart_item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.product_id == product_id)
        .with_for_update()
        .first()
    )

    current_quantity = cart_item.quantity if cart_item else 0
    if current_quantity + 1 > product.stock_quantity:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Only {product.stock_quantity} unit(s) of {product.name} are available. "
                f"Your cart already contains {current_quantity}."
            ),
        )

    if cart_item:
        cart_item.quantity += 1
    else:
        db.add(CartItem(cart_id=cart.id, product_id=product_id, quantity=1))

    db.commit()
    return {"message": "Product added to cart successfully"}


@router.put("/quantity/{product_id}")
def update_cart_quantity(
    product_id: int,
    quantity_data: CartQuantityUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))
    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .with_for_update()
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    cart = get_or_create_cart(db, user_id)
    item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.product_id == product_id)
        .with_for_update()
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Product not found in cart")
    if quantity_data.quantity > product.stock_quantity:
        raise HTTPException(
            status_code=409,
            detail=f"Only {product.stock_quantity} unit(s) of {product.name} are available",
        )

    item.quantity = quantity_data.quantity
    db.commit()
    return {"message": "Cart quantity updated", "quantity": item.quantity}


@router.delete("/remove/{product_id}")
def remove_from_cart(
    product_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = int(current_user.get("sub"))
    cart = get_or_create_cart(db, user_id)
    item = db.query(CartItem).filter(
        CartItem.cart_id == cart.id,
        CartItem.product_id == product_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Product not found in cart")

    db.delete(item)
    db.commit()
    return {"message": "Product removed from cart successfully"}
