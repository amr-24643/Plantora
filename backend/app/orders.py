
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import (
    Cart,
    CartItem,
    MarketplaceListing,
    Product,
    ProductVariant,
    Order,
    OrderItem,
    SellerOrderItem,
    SellerProfile,
)
from .marketplace import is_marketplace_product_visible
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

        sorted_items = sorted(
            cart_items,
            key=lambda item: (
                item.product_id,
                item.variant_id or 0
            )
        )

        for item in sorted_items:
            product = (
                db.query(Product)
                .filter(Product.id == item.product_id)
                .with_for_update()
                .first()
            )

            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"Product {item.product_id} not found"
                )

            if not is_marketplace_product_visible(db, product.id):
                raise HTTPException(
                    status_code=409,
                    detail=f"{product.name} is no longer available in Plantora.",
                )

            if item.quantity <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid quantity for {product.name}"
                )

            variants_exist = db.query(ProductVariant.id).filter(
                ProductVariant.product_id == product.id
            ).first()

            variant = None

            if variants_exist and item.variant_id is None:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Please remove {product.name} from your cart "
                        "and select a product option before checkout."
                    )
                )

            if item.variant_id is not None:
                variant = (
                    db.query(ProductVariant)
                    .filter(
                        ProductVariant.id == item.variant_id,
                        ProductVariant.product_id == product.id
                    )
                    .with_for_update()
                    .first()
                )

                if not variant:
                    raise HTTPException(
                        status_code=404,
                        detail=f"Selected option for {product.name} not found"
                    )

                available_stock = variant.stock_quantity
                option_description = ", ".join(
                    option
                    for option in (
                        f"colour {variant.colour_name}" if variant.colour_name else None,
                        f"size {variant.size_name}" if variant.size_name else None,
                    )
                    if option
                )

            else:
                available_stock = product.stock_quantity
                option_description = ""

            if item.quantity > available_stock:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Insufficient stock for {product.name}"
                        + (f" ({option_description})" if option_description else "")
                        + f". Available: {available_stock}, "
                        f"requested: {item.quantity}"
                    )
                )

            total += product.price * item.quantity

            order_products.append({
                "product": product,
                "variant": variant,
                "quantity": item.quantity,
                "price": product.price,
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
            variant = item["variant"]
            quantity = item["quantity"]

            if variant:
                variant.stock_quantity -= quantity

                # Keep the product's total stock synchronized.
                all_variants = db.query(ProductVariant).filter(
                    ProductVariant.product_id == product.id
                ).all()

                product.stock_quantity = sum(
                    v.stock_quantity for v in all_variants
                )
            else:
                product.stock_quantity -= quantity

            order_item = OrderItem(
                order_id=new_order.id,
                product_id=product.id,
                variant_id=variant.id if variant else None,
                quantity=quantity,
                price=item["price"],
            )
            db.add(order_item)
            db.flush()

            listing = (
                db.query(MarketplaceListing)
                .filter(MarketplaceListing.product_id == product.id)
                .first()
            )
            if listing:
                db.add(
                    SellerOrderItem(
                        order_item_id=order_item.id,
                        seller_id=listing.seller_id,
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

    orders = (
        db.query(Order)
        .filter(Order.user_id == user_id)
        .order_by(Order.id.desc())
        .all()
    )

    result = []

    for order in orders:
        order_items = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == order.id)
            .all()
        )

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
            seller_item = (
                db.query(SellerOrderItem)
                .filter(SellerOrderItem.order_item_id == item.id)
                .first()
            )
            seller_profile = (
                db.query(SellerProfile)
                .filter(SellerProfile.user_id == seller_item.seller_id)
                .first()
                if seller_item
                else None
            )
            products[-1]["seller"] = (
                {
                    "store_name": seller_profile.store_name,
                    "location": seller_profile.location,
                }
                if seller_profile
                else None
            )
            products[-1]["fulfillment_status"] = (
                seller_item.fulfillment_status if seller_item else None
            )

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
