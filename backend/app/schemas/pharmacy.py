"""Pydantic v2 request schemas for Connected Pharmacy Refill & Orders."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class PharmacyOrderItemIn(BaseModel):
    medicineId: Optional[str] = Field(default=None, max_length=64)
    medicineName: str = Field(..., min_length=1, max_length=160)
    dosage: Optional[str] = Field(default=None, max_length=80)
    rxRequired: bool = True
    packQuantity: int = Field(default=1, ge=1, le=20)
    unitsPerPack: int = Field(default=15, ge=1, le=120)
    unitPriceInr: Optional[float] = Field(default=None, ge=0)


class PharmacyOrderCreateRequest(BaseModel):
    patientScope: Literal["self", "family_member"] = "self"
    familyMemberId: Optional[str] = Field(default=None, max_length=64)
    recipientName: str = Field(..., min_length=1, max_length=120)
    deliveryCity: str = Field(default="Hyderabad", min_length=1, max_length=80)
    deliveryAddress: str = Field(..., min_length=5, max_length=500)
    recipientPhone: str = Field(..., min_length=6, max_length=32)
    pharmacyId: str = Field(..., min_length=1, max_length=64)
    prescriptionRecordId: Optional[str] = Field(default=None, max_length=64)
    prescriptionAttachmentUri: Optional[str] = Field(default=None, max_length=50000)
    pharmacistCallbackRequested: bool = False
    paymentMethod: Literal["upi", "cod", "card_on_delivery"] = "upi"
    isRecurring: bool = False
    recurringIntervalDays: Optional[int] = Field(default=30, ge=7, le=180)
    notes: Optional[str] = Field(default=None, max_length=1000)
    items: list[PharmacyOrderItemIn] = Field(..., min_length=1, max_length=30)
