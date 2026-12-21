"""Hospital management, beds, facilities, equipment, and doctor assignment schemas."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, model_validator


class HospitalCreate(BaseModel):
    name: str = Field(min_length=2, max_length=191)
    logoUri: Optional[str] = None
    address: str = Field(min_length=3)
    city: str = Field(default="Springfield", min_length=2, max_length=120)
    area: str = ""
    pinCode: str = ""
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    phone: str = Field(min_length=5, max_length=40)
    email: str = ""
    description: str = ""
    operatingHours: str = "Open 24 Hours"
    isOpen: bool = True
    emergencyAvailable: bool = True


class HospitalUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=191)
    logoUri: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    area: Optional[str] = None
    pinCode: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    phone: Optional[str] = None
    email: Optional[str] = None
    description: Optional[str] = None
    operatingHours: Optional[str] = None
    isOpen: Optional[bool] = None
    emergencyAvailable: Optional[bool] = None


class HospitalPhotoCreate(BaseModel):
    uri: str = Field(min_length=1)
    caption: str = ""


class FacilityItem(BaseModel):
    code: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=120)
    available: bool = True
    details: str = ""


class HospitalFacilitiesUpdate(BaseModel):
    facilities: List[FacilityItem]


class EquipmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    category: str = Field(default="General", min_length=2, max_length=80)
    totalQuantity: int = Field(ge=0)
    availableQuantity: int = Field(ge=0)
    status: Literal["Operational", "Maintenance", "Unavailable"] = "Operational"

    @model_validator(mode="after")
    def check_quantities(self) -> "EquipmentCreate":
        if self.availableQuantity > self.totalQuantity:
            raise ValueError("Available quantity cannot exceed total quantity.")
        return self


class EquipmentUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    category: Optional[str] = None
    totalQuantity: Optional[int] = Field(default=None, ge=0)
    availableQuantity: Optional[int] = Field(default=None, ge=0)
    status: Optional[Literal["Operational", "Maintenance", "Unavailable"]] = None


class BedCategoryUpdate(BaseModel):
    category: Literal["ICU", "General", "Emergency"]
    totalBeds: int = Field(ge=0)
    occupiedBeds: int = Field(ge=0)

    @model_validator(mode="after")
    def check_bed_bounds(self) -> "BedCategoryUpdate":
        if self.occupiedBeds > self.totalBeds:
            raise ValueError(f"Occupied beds ({self.occupiedBeds}) cannot exceed total beds ({self.totalBeds}) for {self.category}.")
        return self


class HospitalBedsUpdate(BaseModel):
    beds: List[BedCategoryUpdate]


class HospitalDoctorAssign(BaseModel):
    doctorId: Optional[str] = None
    fullName: Optional[str] = None
    specialization: Optional[str] = None
    qualifications: str = "MD"
    experienceYears: int = Field(default=6, ge=0, le=80)
    inPersonFee: float = Field(default=90.0, ge=0)
    videoFee: float = Field(default=70.0, ge=0)
    phone: str = ""
    about: str = ""
    consultationTimings: str = "09:00 AM - 05:00 PM"
    workingDays: List[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5])
    consultationTypes: List[Literal["In-Person", "Video"]] = Field(default_factory=lambda: ["In-Person", "Video"])
    emergencyAvailable: Optional[bool] = None
    currentStatus: Literal["Available", "In Surgery", "Emergency Duty", "Off Duty"] = "Available"
    isPrimary: bool = True
