"""Pydantic v2 request schemas for Newborn Screening (NBS) & Birth-Condition Ecosystem."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

RISK_FLAG_VALUES = Literal[
    "preterm",
    "lbw",
    "breech",
    "diabetic_mother",
    "nicu_stay",
    "family_history",
    "maternal_abo_rh_mismatch",
    "nicu_transfusion",
]

NBS_STATUS_VALUES = Literal[
    "PENDING",
    "BOOKED",
    "NORMAL",
    "BORDERLINE_REPEAT",
    "SCREEN_POSITIVE_PRIORITY",
    "EMERGENCY_RED_FLAG",
]


class NewbornProfileCreateRequest(BaseModel):
    babyName: str = Field(..., min_length=1, max_length=120)
    birthDatetime: str = Field(..., min_length=10, max_length=64)
    gestationalWeeks: float = Field(..., ge=22.0, le=44.0)
    birthWeightGrams: int = Field(..., ge=400, le=6500)
    riskFlags: list[RISK_FLAG_VALUES] = Field(default_factory=list, max_length=8)
    linkedPediatricianId: Optional[str] = Field(default=None, max_length=64)
    linkedHospitalId: Optional[str] = Field(default=None, max_length=64)


class NewbornProfileUpdateRequest(BaseModel):
    linkedPediatricianId: Optional[str] = Field(default=None, max_length=64)
    linkedHospitalId: Optional[str] = Field(default=None, max_length=64)
    riskFlags: Optional[list[RISK_FLAG_VALUES]] = Field(default=None, max_length=8)


class NewbornScreeningResultRequest(BaseModel):
    testCode: str = Field(..., min_length=2, max_length=64)
    collectedAgeHours: Optional[float] = Field(default=None, ge=0.0, le=5000.0)
    labName: Optional[str] = Field(default=None, max_length=160)
    analyte: Optional[str] = Field(default=None, max_length=48)
    numericValue: Optional[float] = Field(default=None)
    secondaryValue: Optional[float] = Field(default=None)
    symptomFlags: list[str] = Field(default_factory=list, max_length=12)
    qualitativeStatus: Optional[NBS_STATUS_VALUES] = None
    resultSummary: Optional[str] = Field(default=None, max_length=1000)


class NewbornStoolCheckRequest(BaseModel):
    swatchNumber: int = Field(..., ge=1, le=6)
    babyAgeDays: int = Field(..., ge=0, le=365)
    jaundicePresent: bool = False
    darkUrine: bool = False
    notes: Optional[str] = Field(default=None, max_length=600)
