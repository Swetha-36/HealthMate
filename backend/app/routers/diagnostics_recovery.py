"""REST router for Connected Diagnostics, Recovery at Home & Live OPD Queue."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.schemas.diagnostics_recovery import (
    DiagnosticBookingCreateRequest,
    RecoveryItemToggleRequest,
    RecoveryPlanCreateRequest,
)
from app.services.diagnostics_recovery_service import (
    advance_opd_queue,
    cancel_diagnostic_booking,
    create_diagnostic_booking,
    create_recovery_plan,
    get_diagnostic_booking_detail,
    get_or_init_opd_queue,
    list_diagnostic_bookings,
    list_labs,
    list_recovery_plans,
    toggle_recovery_item,
)

router = APIRouter(tags=["Diagnostics, Recovery at Home & Live OPD Queue"])


@router.get("/diagnostics/labs")
def get_diagnostic_labs(
    booking_type: Optional[str] = Query(default=None),
    query: Optional[str] = Query(default=None),
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return list_labs(db, booking_type=booking_type, query=query)


@router.post("/diagnostics/bookings", status_code=status.HTTP_201_CREATED)
def post_diagnostic_booking(
    payload: DiagnosticBookingCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return create_diagnostic_booking(db, user, payload)


@router.get("/diagnostics/bookings")
def get_diagnostic_bookings(
    status_filter: Optional[str] = Query(default="all", alias="status"),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return list_diagnostic_bookings(db, user, status_filter=status_filter)


@router.get("/diagnostics/bookings/{booking_id}")
def get_diagnostic_booking_by_id(
    booking_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return get_diagnostic_booking_detail(db, user, booking_id)


@router.post("/diagnostics/bookings/{booking_id}/advance-status")
def post_advance_diagnostic_booking(
    booking_id: str,
    user: AuthPrincipal = Depends(get_current_user),
):
    if user.role == UserRole.PATIENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients cannot advance lab booking status. Authorized lab staff must record progress.",
        )
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Generic advance-status is retired. Use explicit lab action endpoints.",
    )


@router.post("/diagnostics/bookings/{booking_id}/cancel")
def post_cancel_diagnostic_booking(
    booking_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return cancel_diagnostic_booking(db, user, booking_id)


@router.get("/recovery-plans")
def get_recovery_plans(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return list_recovery_plans(db, user)


@router.post("/recovery-plans", status_code=status.HTTP_201_CREATED)
def post_recovery_plan(
    payload: RecoveryPlanCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return create_recovery_plan(db, user, payload)


@router.patch("/recovery-plans/{plan_id}/items/{item_id}")
def patch_recovery_item(
    plan_id: str,
    item_id: str,
    payload: RecoveryItemToggleRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return toggle_recovery_item(db, user, plan_id, item_id, payload.completed)


@router.get("/opd-queue/appointment/{appointment_id}")
def get_opd_queue_state(
    appointment_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return get_or_init_opd_queue(db, user, appointment_id)


@router.post("/opd-queue/appointment/{appointment_id}/advance")
def post_advance_opd_queue(
    appointment_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return advance_opd_queue(db, user, appointment_id)
