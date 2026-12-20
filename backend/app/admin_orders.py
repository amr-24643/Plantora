
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from .database import get_db
from .models import (
    Order,
    OrderItem,
    Product,
    ProductVariant,
    SellerOrderItem,
    SellerProfile,
)
from .security import get_admin_user


router = APIRouter(
    prefix="/api/admin/orders",
    tags=["Admin Orders"]
)


ALLOWED_STATUSES = [
    "pending",
    "processing",
    "shipped",
    "delivered",
    "cancelled"
]


class OrderStatusUpdate(BaseModel):
    status: str


@router.get("/")
def get_all_orders(
    current_user: dict = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    orders = db.query(Order).order_by(
        Order.id.desc()
    ).all()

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

            if not product:
                continue

            variant = None

            if item.variant_id is not None:
                variant = db.query(ProductVariant).filter(
                    ProductVariant.id == item.variant_id
                ).first()

            products.append({
                "product_id": product.id,
                "product_name": product.name,
                "variant_id": item.variant_id,
                "colour_name": (
                    variant.colour_name if variant else None
                ),
                "colour_hex": (
                    variant.colour_hex if variant else None
                ),
                "size_name": variant.size_name if variant else None,
                "quantity": item.quantity,
                "price": item.price
            })
            seller_item = db.query(SellerOrderItem).filter(
                SellerOrderItem.order_item_id == item.id
            ).first()
            seller_profile = (
                db.query(SellerProfile)
                .filter(SellerProfile.user_id == seller_item.seller_id)
                .first()
                if seller_item
                else None
            )
            products[-1]["seller_id"] = (
                seller_item.seller_id if seller_item else None
            )
            products[-1]["seller_name"] = (
                seller_profile.store_name if seller_profile else None
            )
            products[-1]["fulfillment_status"] = (
                seller_item.fulfillment_status if seller_item else None
            )

        result.append({
            "order_id": order.id,
            "user_id": order.user_id,
            "total_amount": order.total_amount,
            "status": order.status,
            "created_at": (
                order.created_at.isoformat()
                if order.created_at else None
            ),
            "products": products
        })

    return result


@router.put("/{order_id}/status")
def update_order_status(
    order_id: int,
    status_data: OrderStatusUpdate,
    current_user: dict = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    new_status = status_data.status.lower().strip()

    if new_status not in ALLOWED_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid order status"
        )

    order = db.query(Order).filter(
        Order.id == order_id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    order.status = new_status

    db.commit()
    db.refresh(order)

    return {
        "message": "Order status updated successfully",
        "order_id": order.id,
        "status": order.status
    }
