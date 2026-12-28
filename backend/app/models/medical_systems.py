"""Normalized ORM models for the 8-system medical care taxonomy."""
from typing import Optional

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MedicalSystem(Base):
    __tablename__ = "medical_systems"

    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    short_label: Mapped[str] = mapped_column(String(32), nullable=False)
    degrees: Mapped[str] = mapped_column(String(140), nullable=False)
    council_name: Mapped[str] = mapped_column(String(120), nullable=False)
    best_suited_for: Mapped[str] = mapped_column(Text, nullable=False)
    emergency_capable: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    scope_disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    keywords_json: Mapped[Optional[str]] = mapped_column(Text)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class MedicalSystemRole(Base):
    __tablename__ = "medical_system_roles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    system_key: Mapped[str] = mapped_column(
        ForeignKey("medical_systems.key", ondelete="CASCADE"), nullable=False, index=True
    )
    role_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(200), nullable=False)
    treats_keywords_json: Mapped[Optional[str]] = mapped_column(Text)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
