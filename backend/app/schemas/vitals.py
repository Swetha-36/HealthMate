"""Pydantic v2 schemas for the Vitals & Biomarker Trend Hub."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

MetricType = Literal["BP", "GLUCOSE", "HEART_RATE", "WEIGHT", "SPO2"]


class VitalCreateRequest(BaseModel):
    metricType: MetricType
    valuePrimary: float
    valueSecondary: Optional[float] = None
    context: Optional[str] = Field(default=None, max_length=32)
    notes: Optional[str] = Field(default=None, max_length=500)
    recordedAt: Optional[str] = None
