from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from .models import (
    Category,
    MarketplaceListing,
    OrderItem,
    Product,
    ProductImage,
    ProductVariant,
    SellerProfile,
)


PLANTORA_CATEGORIES = (
    "Indoor Plants",
    "Outdoor Plants",
    "Flowering Plants",
    "Succulents & Cacti",
    "Plant Pots",
    "Gardening Tools",
    "Soil & Fertilizers",
    "Plant Accessories",
)


def public_products_query(db: Session):
    return (
        db.query(Product, MarketplaceListing, SellerProfile, Category)
        .join(Category, Category.id == Product.category_id)
        .outerjoin(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .outerjoin(
            SellerProfile,
            SellerProfile.user_id == MarketplaceListing.seller_id,
        )
        .filter(Category.name.in_(PLANTORA_CATEGORIES))
        .filter(
            or_(
                MarketplaceListing.product_id.is_(None),
                and_(
                    MarketplaceListing.listing_status == "active",
                    MarketplaceListing.approval_status == "approved",
                    SellerProfile.approval_status == "approved",
                ),
            )
        )
    )


def is_marketplace_product_visible(db: Session, product_id: int) -> bool:
    return (
        public_products_query(db)
        .filter(Product.id == product_id)
        .first()
        is not None
    )


def serialize_marketplace_product(
    db: Session,
    product: Product,
    category: Category,
    listing: MarketplaceListing | None,
    seller_profile: SellerProfile | None,
) -> dict:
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

    if not image_data and product.image_url:
        image_data.append(
            {
                "id": None,
                "product_id": product.id,
                "variant_id": None,
                "image_url": product.image_url,
                "sort_order": 0,
            }
        )

    seller_data = None
    if seller_profile:
        seller_data = {
            "store_name": seller_profile.store_name,
            "description": seller_profile.description,
            "location": seller_profile.location,
            "profile_image_url": seller_profile.profile_image_url,
        }
    product_location = (
        listing.location
        if listing and listing.location
        else seller_profile.location if seller_profile else None
    )

    units_sold = (
        db.query(func.coalesce(func.sum(OrderItem.quantity), 0))
        .filter(OrderItem.product_id == product.id)
        .scalar()
    )

    return {
        "id": product.id,
        "name": product.name,
        "price": product.price,
        "description": product.description,
        "category_id": product.category_id,
        "category_name": category.name,
        "stock_quantity": (
            sum(variant.stock_quantity for variant in variants)
            if variants
            else product.stock_quantity
        ),
        "image_url": product.image_url,
        "variants": [
            {
                "id": variant.id,
                "product_id": variant.product_id,
                "colour_name": variant.colour_name,
                "colour_hex": variant.colour_hex,
                "size_name": variant.size_name,
                "stock_quantity": variant.stock_quantity,
            }
            for variant in variants
        ],
        "images": image_data,
        "seller_id": listing.seller_id if listing else None,
        "location": product_location,
        "seller": seller_data,
        "listing_status": listing.listing_status if listing else "active",
        "approval_status": listing.approval_status if listing else "approved",
        "rejection_reason": listing.rejection_reason if listing else None,
        "product_type": listing.product_type if listing else "plant",
        "care_instructions": listing.care_instructions if listing else None,
        "plant_type": listing.plant_type if listing else None,
        "sunlight_requirements": (
            listing.sunlight_requirements if listing else None
        ),
        "watering_requirements": (
            listing.watering_requirements if listing else None
        ),
        "suitable_location": listing.suitable_location if listing else None,
        "care_difficulty": listing.care_difficulty if listing else None,
        "plant_size": listing.plant_size if listing else None,
        "botanical_name": listing.botanical_name if listing else None,
        "material": listing.material if listing else None,
        "usage": listing.usage if listing else None,
        "original_price": listing.original_price if listing else None,
        "delivery_available": (
            listing.delivery_available if listing else True
        ),
        "estimated_dispatch_days": (
            listing.estimated_dispatch_days if listing else None
        ),
        "delivery_charge": listing.delivery_charge if listing else 0,
        "units_sold": int(units_sold or 0),
    }
