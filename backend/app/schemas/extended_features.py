"""Pydantic v2 schemas for taxonomy, childcare, services directory, and patient preferences."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class ChildcarePreferencesUpdate(BaseModel):
    enabled: bool = False
    ageBand: Literal["all", "0-1y", "1-3y", "3-6y", "6-14y"] = "all"


class ChildcareVaccineReviewToggle(BaseModel):
    vaccineId: str = Field(..., min_length=2, max_length=64)
    reviewed: bool
    notes: Optional[str] = Field(default="", max_length=800)


class ChildcareAppointmentCreate(BaseModel):
    doctorId: str = Field(..., min_length=2, max_length=64)
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(..., min_length=4, max_length=16)
    consultationType: Literal["In-Person", "Video"] = "In-Person"
    reason: Optional[str] = Field(default="", max_length=800)
    notes: Optional[str] = Field(default="", max_length=1200)


class ChildcareAppointmentReschedule(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(..., min_length=4, max_length=16)


class ChildcareAppointmentCancel(BaseModel):
    reason: Optional[str] = Field(default="", max_length=500)


class ServiceInquiryCreate(BaseModel):
    routeKey: str = Field(..., min_length=2, max_length=80)
    itemCode: str = Field(..., min_length=2, max_length=80)
    notes: Optional[str] = Field(default="", max_length=800)


class RecentSearchCreate(BaseModel):
    query: str = Field(..., min_length=1, max_length=191)
    scope: Literal["doctors", "pediatric", "services"] = "doctors"


class MedicineReminderSettingsUpdate(BaseModel):
    soundEnabled: bool = True
    vibrationEnabled: bool = True
    vibrationPattern: Literal["gentle", "standard", "heartbeat", "strong"] = "standard"
    snoozeMinutesDefault: int = Field(default=15, ge=5, le=120)
    quietHoursStart: Optional[str] = Field(default=None, max_length=16)
    quietHoursEnd: Optional[str] = Field(default=None, max_length=16)
