
from sqlalchemy import (
    Boolean,
    Column,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.sql import func

from .database import Base


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    price = Column(Float, nullable=False)
    description = Column(String(500), nullable=True)
    image_url = Column(String(500), nullable=True)

    stock_quantity = Column(
        Integer,
        nullable=False,
        default=20,
        server_default="20",
    )

    category_id = Column(
        Integer,
        ForeignKey("categories.id"),
        nullable=True,
    )


class ProductVariant(Base):
    __tablename__ = "product_variants"
    __table_args__ = (
        CheckConstraint(
            "((colour_name IS NULL) = (colour_hex IS NULL)) "
            "AND (colour_name IS NOT NULL OR size_name IS NOT NULL)",
            name="ck_product_variant_has_valid_option",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    colour_name = Column(String(50), nullable=True)
    colour_hex = Column(String(7), nullable=True)
    size_name = Column(String(50), nullable=True)
    stock_quantity = Column(Integer, nullable=False, default=0)


class ProductImage(Base):
    __tablename__ = "product_images"

    id = Column(Integer, primary_key=True, index=True)

    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        nullable=True,
    )

    image_url = Column(String(1000), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), default="customer", nullable=False)


class Cart(Base):
    __tablename__ = "carts"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=False,
    )


class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(Integer, primary_key=True, index=True)

    cart_id = Column(
        Integer,
        ForeignKey("carts.id"),
        nullable=False,
    )

    product_id = Column(
        Integer,
        ForeignKey("products.id"),
        nullable=False,
    )

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id"),
        nullable=True,
    )

    quantity = Column(Integer, default=1, nullable=False)


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
    )

    total_amount = Column(Float, nullable=False)
    status = Column(String(30), default="pending", nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)

    order_id = Column(
        Integer,
        ForeignKey("orders.id"),
        nullable=False,
    )

    product_id = Column(
        Integer,
        ForeignKey("products.id"),
        nullable=False,
    )

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id"),
        nullable=True,
    )

    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)


class SellerProfile(Base):
    __tablename__ = "seller_profiles"
    __table_args__ = (
        CheckConstraint(
            "approval_status IN ('pending', 'approved', 'rejected', 'suspended')",
            name="ck_seller_profiles_approval_status",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    store_name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    location = Column(String(255), nullable=False)
    contact_email = Column(String(150), nullable=False)
    contact_phone = Column(String(40), nullable=True)
    profile_image_url = Column(String(1000), nullable=True)
    approval_status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MarketplaceListing(Base):
    __tablename__ = "marketplace_listings"
    __table_args__ = (
        CheckConstraint(
            "approval_status IN ('pending', 'approved', 'rejected')",
            name="ck_marketplace_listings_approval_status",
        ),
        CheckConstraint(
            "listing_status IN ('active', 'inactive', 'hidden', 'rejected')",
            name="ck_marketplace_listings_status",
        ),
        CheckConstraint(
            "product_type IN ('plant', 'gardening_product')",
            name="ck_marketplace_listings_product_type",
        ),
        CheckConstraint(
            "original_price IS NULL OR original_price > 0",
            name="ck_marketplace_listings_original_price",
        ),
        CheckConstraint(
            "estimated_dispatch_days >= 0 AND delivery_charge >= 0",
            name="ck_marketplace_listings_delivery",
        ),
    )

    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        primary_key=True,
    )
    seller_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    location = Column(String(255), nullable=True)
    listing_status = Column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
    )
    approval_status = Column(
        String(20),
        nullable=False,
        default="approved",
        server_default="approved",
    )
    rejection_reason = Column(Text, nullable=True)
    product_type = Column(
        String(30),
        nullable=False,
        default="plant",
        server_default="plant",
    )
    care_instructions = Column(Text, nullable=True)
    plant_type = Column(String(100), nullable=True)
    sunlight_requirements = Column(String(255), nullable=True)
    watering_requirements = Column(String(255), nullable=True)
    suitable_location = Column(String(255), nullable=True)
    care_difficulty = Column(String(50), nullable=True)
    plant_size = Column(String(100), nullable=True)
    botanical_name = Column(String(150), nullable=True)
    material = Column(String(150), nullable=True)
    usage = Column(String(255), nullable=True)
    original_price = Column(Float, nullable=True)
    delivery_available = Column(
        Boolean,
        nullable=False,
        default=True,
        server_default="true",
    )
    estimated_dispatch_days = Column(
        Integer,
        nullable=False,
        default=3,
        server_default="3",
    )
    delivery_charge = Column(
        Float,
        nullable=False,
        default=0,
        server_default="0",
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class SellerOrderItem(Base):
    __tablename__ = "seller_order_items"
    __table_args__ = (
        CheckConstraint(
            "fulfillment_status IN "
            "('pending', 'processing', 'shipped', 'delivered', 'cancelled')",
            name="ck_seller_order_items_fulfillment_status",
        ),
    )

    order_item_id = Column(
        Integer,
        ForeignKey("order_items.id", ondelete="CASCADE"),
        primary_key=True,
    )
    seller_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    fulfillment_status = Column(
        String(30),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class WishlistItem(Base):
    __tablename__ = "wishlist_items"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "product_id",
            name="uq_wishlist_items_user_product",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class UserAccountStatus(Base):
    __tablename__ = "user_account_status"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'suspended')",
            name="ck_user_account_status_status",
        ),
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    status = Column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
