"""Pydantic v2 request schemas for Home Caretakers, Nursing & Hospital Companions."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class HomeCareBookingCreateRequest(BaseModel):
    familyMemberId: Optional[str] = Field(default=None, max_length=64)
    patientName: str = Field(..., min_length=1, max_length=120)
    linkedAppointmentId: Optional[str] = Field(default=None, max_length=64)
    providerId: str = Field(..., min_length=1, max_length=64)
    bookingMode: Literal["hourly", "shift_12h", "per_trip", "package_5"] = "shift_12h"
    scheduledDate: str = Field(..., min_length=4, max_length=32)
    startTime: str = Field(default="08:00", min_length=3, max_length=16)
    hoursCount: Optional[int] = Field(default=2, ge=1, le=12)
    serviceAddress: str = Field(..., min_length=5, max_length=500)
    hospitalName: Optional[str] = Field(default=None, max_length=160)
    careInstructions: Optional[str] = Field(default=None, max_length=1000)
    consentFamilyUpdates: bool = True


class CareShiftLogCreateRequest(BaseModel):
    eventType: Literal[
        "arrived",
        "meal",
        "medicine_reminder",
        "mobility",
        "vitals_check",
        "hospital_checkin",
        "report_collected",
        "note",
        "departed",
        "escalation",
    ] = "note"
    title: str = Field(..., min_length=2, max_length=140)
    detail: Optional[str] = Field(default=None, max_length=1000)
    statusBadge: Literal["completed", "info", "attention"] = "completed"
    transitionStatus: Optional[Literal["en_route", "in_progress", "completed"]] = None
    arrivalOtp: Optional[str] = Field(default=None, max_length=6)


class ReplacementRequestIn(BaseModel):
    reason: str = Field(..., min_length=5, max_length=500)
    urgency: Literal["standard", "urgent"] = "standard"
