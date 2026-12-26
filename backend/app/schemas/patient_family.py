"""Pydantic schemas for Medicines, Dose Logs, Medical Documents, Family Permissions, and Notification Preferences."""
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class MedicineCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    patientId: Optional[str] = None
    name: str = Field(min_length=1, max_length=191)
    category: str = Field(default="General", max_length=80)
    dosage: str = Field(min_length=1, max_length=80)
    type: str = Field(default="Tablet", max_length=40)
    frequency: str = Field(default="Once daily", max_length=64)
    timings: List[str] = Field(default_factory=lambda: ["08:00"])
    startDate: Optional[str] = None
    endDate: Optional[str] = ""
    foodInstruction: str = Field(default="No instruction", max_length=40)
    instructions: str = Field(default="", max_length=1000)
    prescriptionDocumentId: Optional[str] = None
    prescriptionAttachment: Optional[Dict[str, Any]] = None
    photoUri: Optional[str] = None
    pillsRemaining: Optional[int] = Field(default=None, ge=0, le=10000)
    refillThreshold: Optional[int] = Field(default=5, ge=1, le=500)


class MedicineUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=191)
    category: Optional[str] = Field(default=None, max_length=80)
    dosage: Optional[str] = Field(default=None, min_length=1, max_length=80)
    type: Optional[str] = Field(default=None, max_length=40)
    frequency: Optional[str] = Field(default=None, max_length=64)
    timings: Optional[List[str]] = None
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    foodInstruction: Optional[str] = Field(default=None, max_length=40)
    instructions: Optional[str] = Field(default=None, max_length=1000)
    prescriptionDocumentId: Optional[str] = None
    prescriptionAttachment: Optional[Dict[str, Any]] = None
    photoUri: Optional[str] = None
    pillsRemaining: Optional[int] = Field(default=None, ge=0, le=10000)
    refillThreshold: Optional[int] = Field(default=None, ge=1, le=500)


class MedicineRefillRequest(BaseModel):
    addCount: Optional[int] = Field(default=None, ge=1, le=5000)
    setCount: Optional[int] = Field(default=None, ge=0, le=10000)


class DoseLogCreate(BaseModel):
    date: str = Field(min_length=8, max_length=20)
    scheduledTime: str = Field(min_length=3, max_length=20)
    status: Literal["Upcoming", "Pending", "Taken", "Skipped", "Snoozed", "Missed"]
    snoozeMinutes: Optional[int] = Field(default=15, ge=1, le=240)
    notes: Optional[str] = Field(default=None, max_length=300)


class MedicalDocumentCreate(BaseModel):
    patientId: Optional[str] = None
    appointmentId: Optional[str] = None
    hospitalId: Optional[str] = None
    title: str = Field(min_length=1, max_length=191)
    category: str = Field(default="Other Documents", max_length=64)
    documentDate: Optional[str] = None
    hospitalOrDoctor: Optional[str] = Field(default=None, max_length=191)
    notes: Optional[str] = Field(default=None, max_length=2000)
    fileName: str = Field(min_length=1, max_length=255)
    mimeType: str = Field(default="application/pdf", max_length=120)
    sizeBytes: int = Field(default=0, ge=0, le=10 * 1024 * 1024)
    fileUri: Optional[str] = None


class FamilyMemberCreate(BaseModel):
    memberName: str = Field(min_length=2, max_length=150)
    relationship: str = Field(default="Family", max_length=64)
    phone: Optional[str] = Field(default="", max_length=40)
    email: Optional[str] = Field(default=None, max_length=191)
    dateOfBirth: Optional[str] = Field(default=None, max_length=24)
    bloodGroup: Optional[str] = Field(default=None, max_length=16)
    emergencyContact: Optional[str] = Field(default=None, max_length=191)
    roleLabel: Literal["ADMIN", "CAREGIVER", "MEMBER"] = "CAREGIVER"
    caregiverUserId: Optional[str] = None
    canViewProfile: bool = True
    canViewMedicines: bool = False
    canManageMedicines: bool = False
    canViewRecords: bool = False
    canManageAppointments: bool = False
    canReceiveMissedDoseAlerts: bool = False


class FamilyPermissionUpdate(BaseModel):
    memberName: Optional[str] = Field(default=None, min_length=2, max_length=150)
    relationship: Optional[str] = Field(default=None, max_length=64)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=191)
    dateOfBirth: Optional[str] = Field(default=None, max_length=24)
    bloodGroup: Optional[str] = Field(default=None, max_length=16)
    emergencyContact: Optional[str] = Field(default=None, max_length=191)
    roleLabel: Optional[Literal["ADMIN", "CAREGIVER", "MEMBER"]] = None
    invitationStatus: Optional[Literal["Pending", "Active", "Revoked"]] = None
    canViewProfile: Optional[bool] = None
    canViewMedicines: Optional[bool] = None
    canManageMedicines: Optional[bool] = None
    canViewRecords: Optional[bool] = None
    canManageAppointments: Optional[bool] = None
    canReceiveMissedDoseAlerts: Optional[bool] = None


class NotificationPreferencesUpdate(BaseModel):
    soundEnabled: Optional[bool] = None
    tone: Optional[str] = Field(default=None, max_length=40)
    vibrationEnabled: Optional[bool] = None
    vibrationPattern: Optional[str] = Field(default=None, max_length=40)
    snoozeMinutes: Optional[int] = Field(default=None, ge=1, le=120)
    missedDoseAlerts: Optional[bool] = None
    appointmentReminders: Optional[bool] = None
    emergencyAlerts: Optional[bool] = None
    quietHoursStart: Optional[str] = Field(default=None, max_length=16)
    quietHoursEnd: Optional[str] = Field(default=None, max_length=16)
