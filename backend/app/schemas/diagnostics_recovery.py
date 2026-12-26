"""Pydantic v2 request schemas for Diagnostics, Recovery at Home & Live OPD Queue."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class DiagnosticTestIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=40)
    name: str = Field(..., min_length=1, max_length=160)
    category: str = Field(default="Lab Test", max_length=64)
    fastingRequired: bool = False
    priceInr: float = Field(..., ge=0)


class DiagnosticBookingCreateRequest(BaseModel):
    familyMemberId: Optional[str] = Field(default=None, max_length=64)
    patientName: str = Field(..., min_length=1, max_length=120)
    labId: str = Field(..., min_length=1, max_length=64)
    bookingType: Literal["home_collection", "centre_scan"] = "home_collection"
    orderedByDoctor: Optional[str] = Field(default=None, max_length=120)
    linkedAppointmentId: Optional[str] = Field(default=None, max_length=64)
    scheduledDate: str = Field(..., min_length=4, max_length=32)
    slotTime: str = Field(default="07:30 AM", min_length=2, max_length=32)
    collectionAddress: Optional[str] = Field(default=None, max_length=500)
    tests: list[DiagnosticTestIn] = Field(..., min_length=1, max_length=20)


class RecoveryChecklistItemIn(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    category: Literal["medicine", "vitals", "diagnostics", "home_care", "appointment", "lifestyle"]
    title: str = Field(..., min_length=1, max_length=160)
    subtitle: str = Field(default="", max_length=240)
    dueLabel: str = Field(default="Today", max_length=60)
    completed: bool = False
    deepLinkRoute: Optional[str] = Field(default=None, max_length=64)
    linkedEntityId: Optional[str] = Field(default=None, max_length=64)


class RecoveryPlanCreateRequest(BaseModel):
    familyMemberId: Optional[str] = Field(default=None, max_length=64)
    patientName: str = Field(..., min_length=1, max_length=120)
    templateKey: Optional[Literal["post_surgery", "cardiac_bp", "general_discharge", "custom"]] = "general_discharge"
    title: str = Field(..., min_length=2, max_length=160)
    hospitalName: Optional[str] = Field(default=None, max_length=160)
    dischargingDoctor: Optional[str] = Field(default=None, max_length=120)
    dischargeDate: str = Field(..., min_length=4, max_length=32)
    targetDays: int = Field(default=14, ge=1, le=180)
    checklist: Optional[list[RecoveryChecklistItemIn]] = None


class RecoveryItemToggleRequest(BaseModel):
    completed: bool
