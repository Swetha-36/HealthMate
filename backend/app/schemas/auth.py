"""Authentication, user role, and patient profile schemas."""
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

EmailLike = Annotated[str, Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=191)]


class RegisterRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    email: EmailLike
    password: str = Field(min_length=6, max_length=128)
    fullName: str = Field(min_length=2, max_length=150)
    role: Literal["PATIENT", "DOCTOR", "HOSPITAL_ADMIN", "AMBULANCE_STAFF"] = "PATIENT"
    phone: str = ""
    hospitalId: Optional[str] = None
    ambulanceId: Optional[str] = None
    hospitalName: Optional[str] = None
    hospitalAddress: Optional[str] = None
    city: Optional[str] = "Springfield"
    area: Optional[str] = ""
    pinCode: Optional[str] = ""
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    vehicleNumber: Optional[str] = None
    category: Optional[str] = "Basic Life Support"


class LoginRequest(BaseModel):
    email: EmailLike
    password: str = Field(min_length=1, max_length=128)


class PatientProfileUpdate(BaseModel):
    fullName: Optional[str] = Field(default=None, min_length=2, max_length=150)
    dateOfBirth: Optional[str] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailLike] = None
    photoUri: Optional[str] = None
    bloodGroup: Optional[str] = None
    height: Optional[str] = None
    weight: Optional[str] = None
    address: Optional[str] = None
    emergencyContactName: Optional[str] = None
    emergencyContactRelation: Optional[str] = None
    emergencyContactPhone: Optional[str] = None
    allergies: Optional[str] = None
    conditions: Optional[str] = None
    emergencyInstructions: Optional[str] = None


class EmergencyConsentUpdate(BaseModel):
    consentGranted: Optional[bool] = None
    includeAllergiesAndConditions: Optional[bool] = None
    includeEmergencyContact: Optional[bool] = None
    includeInstructions: Optional[bool] = None
    rotateToken: bool = False
