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
    doctorId: Optional[str] = None
    ambulanceId: Optional[str] = None
    specialization: Optional[str] = "General Physician"
    qualifications: Optional[str] = "MBBS, MD"
    experienceYears: Optional[int] = Field(default=5, ge=0, le=70)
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
    otp: Optional[str] = Field(default=None,pattern=r"^[0-9]{6}$",repr=False)
    email: EmailLike
    password: str = Field(min_length=1, max_length=128)


class PasswordResetRequestSchema(BaseModel):
    email: EmailLike


class PasswordResetConfirmSchema(BaseModel):
    email: EmailLike
    resetToken: str = Field(min_length=8, max_length=128)
    newPassword: str = Field(min_length=6, max_length=128)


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
    includeBloodGroup: Optional[bool] = None
    medicineIds: Optional[list[Annotated[str, Field(min_length=1, max_length=64)]]] = Field(default=None, max_length=12)
    rotateToken: bool = False
