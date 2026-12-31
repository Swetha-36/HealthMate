"""REST router for Connected Pharmacy Refill & Live Order Tracking."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.schemas.pharmacy import PharmacyOrderCreateRequest
from app.services.pharmacy_service import (
    cancel_order,
    compute_refill_suggestions,
    create_order,
    get_order_detail,
    list_orders,
    list_partners,
)

router = APIRouter(prefix="/pharmacy", tags=["Connected Pharmacy Refill & Orders"])


@router.get("/refill-suggestions")
def get_refill_suggestions(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return compute_refill_suggestions(db, user)


@router.get("/partners")
def get_pharmacy_partners(
    city: Optional[str] = Query(default=None),
    query: Optional[str] = Query(default=None),
    items: Optional[str] = Query(default=None),
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    item_names = [s.strip() for s in (items or "").split(",") if s.strip()]
    return list_partners(db, city=city, query=query, item_names=item_names)


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def post_pharmacy_order(
    payload: PharmacyOrderCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return create_order(db, user, payload)


@router.get("/orders")
def get_pharmacy_orders(
    status_filter: Optional[str] = Query(default="all", alias="status"),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return list_orders(db, user, status_filter=status_filter)


@router.get("/orders/{order_id}")
def get_pharmacy_order_by_id(
    order_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return get_order_detail(db, user, order_id)


@router.post("/orders/{order_id}/advance-status")
def post_advance_order_status(
    order_id: str,
    user: AuthPrincipal = Depends(get_current_user),
):
    if user.role == UserRole.PATIENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients cannot advance pharmacy order status. Authorized pharmacy staff must fulfill orders.",
        )
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Generic advance-status is retired. Use explicit pharmacy action endpoints.",
    )


@router.post("/orders/{order_id}/cancel")
def post_cancel_order(
    order_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return cancel_order(db, user, order_id)
