from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Category,
    MarketplaceListing,
    Product,
    ProductImage,
    SellerProfile,
    User,
    UserAccountStatus,
)
from ..security import get_admin_user


router = APIRouter(
    prefix="/api/admin/marketplace",
    tags=["Admin Marketplace"],
)
users_router = APIRouter(prefix="/api/admin/users", tags=["Admin Users"])


class SellerStatusUpdate(BaseModel):
    status: Literal["approved", "rejected", "suspended"]


class ListingStatusUpdate(BaseModel):
    status: Literal["active", "hidden", "rejected"]


class ListingApprovalUpdate(BaseModel):
    status: Literal["approved", "rejected"]
    rejection_reason: str | None = Field(default=None, max_length=2000)


class UserStatusUpdate(BaseModel):
    status: Literal["active", "suspended"]


@users_router.get("/")
def get_users(
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.id).all()
    statuses = {
        row.user_id: row.status
        for row in db.query(UserAccountStatus).all()
    }
    return [
        {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "status": statuses.get(user.id, "active"),
        }
        for user in users
    ]


@users_router.patch("/{user_id}/status")
def update_user_status(
    user_id: int,
    data: UserStatusUpdate,
    current_admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    if user_id == int(current_admin["sub"]) and data.status == "suspended":
        raise HTTPException(
            status_code=409,
            detail="You cannot suspend your own administrator account.",
        )
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    account_status = (
        db.query(UserAccountStatus)
        .filter(UserAccountStatus.user_id == user_id)
        .first()
    )
    if not account_status:
        account_status = UserAccountStatus(user_id=user_id, status=data.status)
        db.add(account_status)
    else:
        account_status.status = data.status
    db.commit()
    return {"user_id": user_id, "status": account_status.status}


@router.get("/seller-applications")
def get_seller_applications(
    status: Literal["pending", "approved", "rejected", "suspended"] | None = None,
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(SellerProfile, User)
        .join(User, User.id == SellerProfile.user_id)
        .order_by(SellerProfile.created_at.desc())
    )
    if status:
        query = query.filter(SellerProfile.approval_status == status)
    return [
        {
            "id": profile.id,
            "user_id": profile.user_id,
            "user_name": user.name,
            "user_email": user.email,
            "store_name": profile.store_name,
            "description": profile.description,
            "location": profile.location,
            "contact_email": profile.contact_email,
            "contact_phone": profile.contact_phone,
            "approval_status": profile.approval_status,
            "created_at": (
                profile.created_at.isoformat()
                if profile.created_at
                else None
            ),
        }
        for profile, user in query.all()
    ]


@router.patch("/seller-applications/{profile_id}/status")
def update_seller_status(
    profile_id: int,
    data: SellerStatusUpdate,
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    profile = (
        db.query(SellerProfile)
        .filter(SellerProfile.id == profile_id)
        .with_for_update()
        .first()
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Seller application not found.")
    if profile.approval_status == "suspended" and data.status == "rejected":
        raise HTTPException(
            status_code=409,
            detail="Suspended sellers can only be reinstated by approval.",
        )
    profile.approval_status = data.status
    db.commit()
    return {
        "seller_id": profile.user_id,
        "approval_status": profile.approval_status,
    }


@router.get("/listings")
def get_seller_listings(
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Product, MarketplaceListing, SellerProfile, Category)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .join(
            SellerProfile,
            SellerProfile.user_id == MarketplaceListing.seller_id,
        )
        .outerjoin(Category, Category.id == Product.category_id)
        .order_by(MarketplaceListing.created_at.desc())
        .all()
    )
    return [
        {
            "product_id": product.id,
            "name": product.name,
            "price": product.price,
            "stock_quantity": product.stock_quantity,
            "category_id": product.category_id,
            "category_name": category.name if category else None,
            "image_url": product.image_url,
            "listing_status": listing.listing_status,
            "product_type": listing.product_type,
            "seller_id": profile.user_id,
            "store_name": profile.store_name,
            "seller_status": profile.approval_status,
        }
        for product, listing, profile, category in rows
    ]


@router.get("/plant-listing-requests")
def get_plant_listing_requests(
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Product, MarketplaceListing, SellerProfile, Category, User)
        .join(
            MarketplaceListing,
            MarketplaceListing.product_id == Product.id,
        )
        .join(
            SellerProfile,
            SellerProfile.user_id == MarketplaceListing.seller_id,
        )
        .join(User, User.id == MarketplaceListing.seller_id)
        .outerjoin(Category, Category.id == Product.category_id)
        .filter(MarketplaceListing.product_type == "plant")
        .order_by(MarketplaceListing.created_at.desc())
        .all()
    )
    results = []
    for product, listing, profile, category, user in rows:
        images = (
            db.query(ProductImage)
            .filter(ProductImage.product_id == product.id)
            .order_by(ProductImage.sort_order, ProductImage.id)
            .all()
        )
        results.append(
            {
                "product_id": product.id,
                "name": product.name,
                "description": product.description,
                "price": product.price,
                "stock_quantity": product.stock_quantity,
                "category_id": product.category_id,
                "category_name": category.name if category else None,
                "image_url": product.image_url,
                "images": [
                    {
                        "id": image.id,
                        "image_url": image.image_url,
                        "sort_order": image.sort_order,
                    }
                    for image in images
                ],
                "location": listing.location,
                "care_instructions": listing.care_instructions,
                "submitted_at": (
                    listing.created_at.isoformat()
                    if listing.created_at
                    else None
                ),
                "approval_status": listing.approval_status,
                "rejection_reason": listing.rejection_reason,
                "seller_id": profile.user_id,
                "seller_name": user.name,
                "seller_email": user.email,
                "seller_contact_email": profile.contact_email,
                "seller_contact_phone": profile.contact_phone,
                "store_name": profile.store_name,
            }
        )
    return results


@router.patch("/plant-listing-requests/{product_id}/approval")
def update_plant_listing_approval(
    product_id: int,
    data: ListingApprovalUpdate,
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    listing = (
        db.query(MarketplaceListing)
        .filter(
            MarketplaceListing.product_id == product_id,
            MarketplaceListing.product_type == "plant",
        )
        .with_for_update()
        .first()
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Plant listing not found.")

    reason = (data.rejection_reason or "").strip()
    if data.status == "rejected" and not reason:
        raise HTTPException(
            status_code=422,
            detail="Provide a reason when rejecting a plant listing.",
        )
    listing.approval_status = data.status
    listing.rejection_reason = reason if data.status == "rejected" else None
    if data.status == "approved":
        listing.listing_status = "active"
    db.commit()
    return {
        "product_id": product_id,
        "approval_status": listing.approval_status,
        "rejection_reason": listing.rejection_reason,
    }


@router.patch("/listings/{product_id}/status")
def moderate_listing(
    product_id: int,
    data: ListingStatusUpdate,
    _admin: dict = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    listing = (
        db.query(MarketplaceListing)
        .filter(MarketplaceListing.product_id == product_id)
        .first()
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Seller listing not found.")
    if data.status == "active":
        profile = (
            db.query(SellerProfile)
            .filter(SellerProfile.user_id == listing.seller_id)
            .first()
        )
        if not profile or profile.approval_status != "approved":
            raise HTTPException(
                status_code=409,
                detail="Approve the seller before restoring this listing.",
            )
    listing.listing_status = data.status
    db.commit()
    return {
        "product_id": product_id,
        "listing_status": listing.listing_status,
    }
