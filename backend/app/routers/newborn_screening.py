"""REST router for Newborn Screening (NBS), Neonatal Jaundice & Birth-Condition Ecosystem."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.schemas.newborn_screening import (
    NewbornProfileCreateRequest,
    NewbornProfileUpdateRequest,
    NewbornScreeningResultRequest,
    NewbornStoolCheckRequest,
)
from app.services.newborn_screening_service import (
    create_newborn_profile,
    get_catalog_payload,
    get_nbs_ecosystem_providers,
    list_doctor_nbs_alerts,
    list_newborn_profiles,
    submit_screening_result,
    submit_stool_check,
    update_newborn_profile,
)

router = APIRouter(prefix="/newborn-screening", tags=["Newborn Screening Ecosystem"])


@router.get("/catalog")
def get_newborn_screening_catalog():
    return get_catalog_payload()


@router.get("/providers")
def get_newborn_screening_providers(
    test_code: Optional[str] = Query(default=None),
    condition: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return get_nbs_ecosystem_providers(db, test_code=test_code, condition=condition)


@router.get("/profiles")
def get_newborn_profiles(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return list_newborn_profiles(db, user)


@router.post("/profiles", status_code=status.HTTP_201_CREATED)
def post_newborn_profile(
    payload: NewbornProfileCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return create_newborn_profile(db, user, payload)


@router.patch("/profiles/{profile_id}")
def patch_newborn_profile(
    profile_id: str,
    payload: NewbornProfileUpdateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return update_newborn_profile(db, user, profile_id, payload)


@router.get("/doctor-alerts")
def get_doctor_nbs_alerts(
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return list_doctor_nbs_alerts(db, user)


@router.post("/profiles/{profile_id}/results")
def post_newborn_screening_result(
    profile_id: str,
    payload: NewbornScreeningResultRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return submit_screening_result(db, user, profile_id, payload)


@router.post("/profiles/{profile_id}/stool-checks", status_code=status.HTTP_201_CREATED)
def post_newborn_stool_check(
    profile_id: str,
    payload: NewbornStoolCheckRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return submit_stool_check(db, user, profile_id, payload)
