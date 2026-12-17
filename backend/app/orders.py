
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import Cart, CartItem, Product, Order, OrderItem
from .security import get_current_user


router = APIRouter(
    prefix="/api/orders",
    tags=["Orders"]
)


@router.post("/place")
def place_order(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = int(current_user.get("sub"))

    try:
        cart = (
            db.query(Cart)
            .filter(Cart.user_id == user_id)
            .with_for_update()
            .first()
        )

        if not cart:
            raise HTTPException(
                status_code=404,
                detail="Cart not found"
            )

        cart_items = (
            db.query(CartItem)
            .filter(CartItem.cart_id == cart.id)
            .with_for_update()
            .all()
        )

        if not cart_items:
            raise HTTPException(
                status_code=400,
                detail="Your cart is empty"
            )

        total = 0
        order_products = []

        # Lock products in a consistent order to reduce overselling.
        sorted_items = sorted(
            cart_items,
            key=lambda item: item.product_id
        )

        for item in sorted_items:
            product = db.query(Product).filter(
                Product.id == item.product_id
            ).with_for_update().first()

            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"Product {item.product_id} not found"
                )

            if item.quantity <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid quantity for {product.name}"
                )

            if item.quantity > product.stock_quantity:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Insufficient stock for {product.name}. "
                        f"Available: {product.stock_quantity}, "
                        f"requested: {item.quantity}"
                    )
                )

            total += product.price * item.quantity

            order_products.append({
                "product": product,
                "quantity": item.quantity,
                "price": product.price
            })

        new_order = Order(
            user_id=user_id,
            total_amount=total,
            status="pending"
        )

        db.add(new_order)
        db.flush()

        for item in order_products:
            product = item["product"]

            product.stock_quantity -= item["quantity"]

            db.add(
                OrderItem(
                    order_id=new_order.id,
                    product_id=product.id,
                    quantity=item["quantity"],
                    price=item["price"]
                )
            )

        for item in cart_items:
            db.delete(item)

        db.commit()
        db.refresh(new_order)

        return {
            "message": "Order placed successfully",
            "order_id": new_order.id,
            "total_amount": new_order.total_amount,
            "status": new_order.status,
            "created_at": (
                new_order.created_at.isoformat()
                if new_order.created_at else None
            )
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise


@router.get("/my-orders")
def get_my_orders(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = int(current_user.get("sub"))

    orders = db.query(Order).filter(
        Order.user_id == user_id
    ).order_by(Order.id.desc()).all()

    result = []

    for order in orders:
        order_items = db.query(OrderItem).filter(
            OrderItem.order_id == order.id
        ).all()

        products = []

        for item in order_items:
            product = db.query(Product).filter(
                Product.id == item.product_id
            ).first()

            if product:
                products.append({
                    "product_id": product.id,
                    "product_name": product.name,
                    "quantity": item.quantity,
                    "price": item.price
                })

        result.append({
            "order_id": order.id,
            "total_amount": order.total_amount,
            "status": order.status,
            "created_at": (
                order.created_at.isoformat()
                if order.created_at else None
            ),
            "products": products
        })

    return result
