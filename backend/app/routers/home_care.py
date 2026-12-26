"""REST router for Verified Home Caretakers, Nursing, Physio & Hospital Companions."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.schemas.home_care import (
    CareShiftLogCreateRequest,
    HomeCareBookingCreateRequest,
    ReplacementRequestIn,
)
from app.services.home_care_service import (
    append_shift_log,
    cancel_booking,
    create_booking,
    get_booking_detail,
    list_bookings,
    list_providers,
    request_replacement,
)

router = APIRouter(prefix="/home-care", tags=["Home Caretakers & Hospital Companions"])


@router.get("/providers")
def get_home_care_providers(
    category: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    gender: Optional[str] = Query(default=None),
    area: Optional[str] = Query(default=None),
    query: Optional[str] = Query(default=None),
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return list_providers(
        db,
        category=category,
        language=language,
        gender=gender,
        area=area,
        query=query,
    )


@router.get("/bookings")
def get_home_care_bookings(
    status_filter: Optional[str] = Query(default="all", alias="status"),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return list_bookings(db, user, status_filter=status_filter)


@router.post("/bookings", status_code=status.HTTP_201_CREATED)
def post_home_care_booking(
    payload: HomeCareBookingCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return create_booking(db, user, payload)


@router.get("/bookings/{booking_id}")
def get_home_care_booking_by_id(
    booking_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return get_booking_detail(db, user, booking_id)


@router.post("/bookings/{booking_id}/logs")
def post_care_shift_log(
    booking_id: str,
    payload: CareShiftLogCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return append_shift_log(db, user, booking_id, payload)


@router.post("/bookings/{booking_id}/request-replacement")
def post_request_replacement(
    booking_id: str,
    payload: ReplacementRequestIn,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return request_replacement(db, user, booking_id, payload)


@router.post("/bookings/{booking_id}/cancel")
def post_cancel_booking(
    booking_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return cancel_booking(db, user, booking_id)
