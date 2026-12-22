"""Doctor availability and appointment schemas."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class DoctorAvailabilityUpdate(BaseModel):
    consultationTypes: Optional[List[Literal["In-Person", "Video"]]] = None
    slotTemplate: Optional[List[str]] = None
    videoSlotTemplate: Optional[List[str]] = None
    unavailableDates: Optional[List[str]] = None
    currentStatus: Optional[Literal["Available", "In Surgery", "Emergency Duty", "Off Duty"]] = None
    emergencyAvailable: Optional[bool] = None


class AppointmentCreate(BaseModel):
    doctorId: str = Field(min_length=1)
    hospitalId: Optional[str] = None
    date: str = Field(min_length=8, max_length=20)
    time: str = Field(min_length=4, max_length=20)
    consultationType: Literal["In-Person", "Video"] = "In-Person"
    reason: str = Field(default="Routine Consultation", max_length=500)
    fee: Optional[float] = Field(default=None, ge=0)
    paymentMode: Literal["PAY_NOW", "PAY_AT_CLINIC", "PENDING"] = "PENDING"


class AppointmentReschedule(BaseModel):
    date: str = Field(min_length=8, max_length=20)
    time: str = Field(min_length=4, max_length=20)
    consultationType: Optional[Literal["In-Person", "Video"]] = None
    reason: Optional[str] = None


class AppointmentCancel(BaseModel):
    reason: str = ""


class VideoSessionCreate(BaseModel):
    appointmentId: str = Field(min_length=1)
    notes: Optional[str] = Field(default=None, max_length=1000)


class VideoSessionEnd(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=1000)
