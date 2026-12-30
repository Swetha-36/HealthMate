"""Emergency SOS, scoped QR, ambulance dispatch, live tracking, and Google Maps schemas."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class ConsentMedicalPayload(BaseModel):
    patientFirstName: Optional[str] = None
    bloodGroup: Optional[str] = "Unknown"
    allergies: Optional[str] = "Not disclosed"
    conditions: Optional[str] = "Not disclosed"
    emergencyInstructions: Optional[str] = ""
    emergencyContact: Optional[str] = ""


class EmergencyTriggerRequest(BaseModel):
    patientName: Optional[str] = None
    patientLocationText: str = ""
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    emergencyType: str = "Urgent Medical Emergency"
    preferredHospitalId: Optional[str] = None
    emergencyQrToken: Optional[str] = None
    consentMedical: Optional[ConsentMedicalPayload] = None
    emergencyQrPayload: Optional[ConsentMedicalPayload] = None
    emergencyContactName: Optional[str] = None
    emergencyContactPhone: Optional[str] = None


class EmergencyAcceptRequest(BaseModel):
    ambulanceId: Optional[str] = None
    readinessNotes: str = "ER trauma bay ready"


class EmergencyRejectRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=500)


class EmergencyReadinessUpdate(BaseModel):
    readinessNotes: str = ""
    confirmArrival: bool = False


class EmergencyQrAccessRequest(BaseModel):
    token: Optional[str] = None


class AmbulanceCreate(BaseModel):
    vehicleNumber: str = Field(min_length=3, max_length=64)
    driverName: str = Field(min_length=2, max_length=150)
    driverPhone: str = Field(min_length=5, max_length=40)
    hospitalId: Optional[str] = None
    category: Literal[
        "Basic Life Support",
        "Advanced Life Support",
        "ICU Mobile Unit",
        "Patient Transport",
        "NICU/PICU",
    ] = "Basic Life Support"
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class AmbulanceUpdate(BaseModel):
    vehicleNumber: Optional[str] = None
    driverName: Optional[str] = None
    driverPhone: Optional[str] = None
    category: Optional[
        Literal[
            "Basic Life Support",
            "Advanced Life Support",
            "ICU Mobile Unit",
            "Patient Transport",
        "NICU/PICU",
        ]
    ] = None
    availabilityStatus: Optional[Literal["Available", "Dispatched", "On Trip", "Offline"]] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class AmbulanceLocationPush(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    speedKmh: Optional[float] = Field(default=None, ge=0, le=300)
    heading: Optional[float] = Field(default=None, ge=0, le=360)


class AssignmentRespondRequest(BaseModel):
    reason: str = "Unavailable"


class AssignmentTripStatusRequest(BaseModel):
    status: Literal["En Route", "Picked Up", "Arrived"]


class MapsNearbyPlacesQuery(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radiusMeters: int = Field(default=5000, ge=500, le=50000)
    maxResults: int = Field(default=10, ge=1, le=20)
    keyword: Optional[str] = None


class MapsRouteRequest(BaseModel):
    originLatitude: float = Field(ge=-90, le=90)
    originLongitude: float = Field(ge=-180, le=180)
    destinationLatitude: float = Field(ge=-90, le=90)
    destinationLongitude: float = Field(ge=-180, le=180)
    travelMode: Literal["DRIVE", "TWO_WHEELER", "WALK"] = "DRIVE"


class MapsGeocodeRequest(BaseModel):
    address: str = Field(min_length=2, max_length=250)


class MapsResolveHospitalRequest(BaseModel):
    name: str = Field(min_length=2, max_length=191)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
