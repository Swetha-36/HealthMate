"""Pydantic v2 request and response schemas for Pregnancy Care & Maternity Journey."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

RhStatus = Literal["Positive", "Negative", "Not sure"]
SeverityLevel = Literal["Mild", "Moderate", "Severe"]


class PregnancyProfileUpsertRequest(BaseModel):
    isActive: bool = True
    currentWeek: Optional[int] = Field(default=None, ge=1, le=42)
    lmpDate: Optional[str] = Field(default=None, max_length=24)
    eddDate: Optional[str] = Field(default=None, max_length=24)
    rhStatus: RhStatus = "Not sure"
    isHighRisk: bool = False


class PregnancyWeekPatchRequest(BaseModel):
    currentWeek: int = Field(..., ge=1, le=42)


class PregnancyVisitToggleRequest(BaseModel):
    visitCode: str = Field(..., min_length=2, max_length=64)
    completed: bool
    visitDate: Optional[str] = Field(default=None, max_length=24)
    notes: Optional[str] = Field(default="", max_length=1200)


class PregnancySupplementToggleRequest(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    supplementCode: str = Field(..., min_length=2, max_length=64)
    taken: bool


class PregnancySymptomCreateRequest(BaseModel):
    gestationalWeek: Optional[int] = Field(default=None, ge=1, le=42)
    symptoms: List[str] = Field(..., min_length=1)
    severity: SeverityLevel = "Mild"
    notes: Optional[str] = Field(default="", max_length=1200)

    @field_validator("symptoms")
    @classmethod
    def clean_symptoms(cls, items: List[str]) -> List[str]:
        cleaned = [str(item).strip() for item in items if str(item).strip()]
        if not cleaned:
            raise ValueError("Select at least one symptom.")
        return cleaned


class PregnancyKickSessionCreateRequest(BaseModel):
    gestationalWeek: Optional[int] = Field(default=None, ge=1, le=42)
    kickCount: int = Field(..., ge=0, le=200)
    durationSeconds: int = Field(..., ge=0, le=86400)
    reducedMovementFlag: Optional[bool] = None
    startedAt: Optional[str] = Field(default=None, max_length=48)
    completedAt: Optional[str] = Field(default=None, max_length=48)
