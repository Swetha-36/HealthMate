"""SQLAlchemy 2.0 additive ORM models covering all frontend demo features.

Compatible with both PostgreSQL/PostGIS and SQLite (pytest).
"""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MedicalDomain(Base):
    __tablename__ = "medical_domains"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    full_label: Mapped[str] = mapped_column(String(191), nullable=False)
    short_desc: Mapped[Optional[str]] = mapped_column(Text)
    core_specialties_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    deep_subspecialties_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    sub_tags_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class MedicalSpecialty(Base):
    __tablename__ = "medical_specialties"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    domain_id: Mapped[str] = mapped_column(
        ForeignKey("medical_domains.id", ondelete="CASCADE"), nullable=False, index=True
    )
    domain_label: Mapped[str] = mapped_column(String(191), nullable=False)
    specialty: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    short_title: Mapped[str] = mapped_column(String(150), nullable=False)
    age_focus: Mapped[Optional[str]] = mapped_column(String(64))
    age_bands_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    clinical_focus: Mapped[Optional[str]] = mapped_column(Text)
    sub_tags_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    hospital_id: Mapped[Optional[str]] = mapped_column(String(64))
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class PediatricHospital(Base):
    __tablename__ = "pediatric_hospitals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    area: Mapped[Optional[str]] = mapped_column(String(120), index=True)
    pin_code: Mapped[Optional[str]] = mapped_column(String(24))
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    default_distance_km: Mapped[Optional[float]] = mapped_column(Float)
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(191))
    description: Mapped[Optional[str]] = mapped_column(Text)
    operating_hours: Mapped[Optional[str]] = mapped_column(String(191))
    age_range_label: Mapped[str] = mapped_column(String(64), default="0–14 years", nullable=False)
    is_open: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    emergency_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    facilities_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    beds_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    equipment_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    photos_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    raw_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class PediatricDoctor(Base):
    __tablename__ = "pediatric_doctors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(64), default="Pediatrics", nullable=False)
    domain_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    domain: Mapped[str] = mapped_column(String(191), nullable=False)
    specialization: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    qualifications: Mapped[Optional[str]] = mapped_column(String(191))
    experience_years: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    rating: Mapped[float] = mapped_column(Float, default=4.8, nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    in_person_fee: Mapped[float] = mapped_column(Float, default=80.0, nullable=False)
    video_fee: Mapped[float] = mapped_column(Float, default=65.0, nullable=False)
    currency: Mapped[str] = mapped_column(String(12), default="USD", nullable=False)
    hospital_id: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    hospital_name: Mapped[Optional[str]] = mapped_column(String(191))
    city: Mapped[Optional[str]] = mapped_column(String(120))
    area: Mapped[Optional[str]] = mapped_column(String(120))
    age_bands_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    age_range_label: Mapped[str] = mapped_column(String(64), default="0–14 years", nullable=False)
    clinical_focus: Mapped[Optional[str]] = mapped_column(Text)
    sub_tags_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    diseases_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    symptoms_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    consultation_types_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    working_days_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    slot_template_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    video_slot_template_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    raw_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)


class PediatricProblem(Base):
    __tablename__ = "pediatric_problems"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    problem_tag: Mapped[Optional[str]] = mapped_column(String(80))
    subtitle: Mapped[Optional[str]] = mapped_column(Text)
    specialization: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    age_bands_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    icon: Mapped[Optional[str]] = mapped_column(String(64))
    tone: Mapped[str] = mapped_column(String(32), default="primary", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ChildcareOtcMedication(Base):
    __tablename__ = "childcare_otc_medications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    prescription_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    age_rule: Mapped[str] = mapped_column(Text, nullable=False)
    age_bands_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    treats: Mapped[Optional[str]] = mapped_column(Text)
    safe_parent_steps_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    avoid_when: Mapped[Text] = mapped_column(Text, nullable=False)
    red_flags_to_doctor: Mapped[Optional[str]] = mapped_column(Text)
    recommended_specialty: Mapped[str] = mapped_column(String(191), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ChildhoodVaccine(Base):
    __tablename__ = "childhood_vaccines"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    vaccine_name: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    dose_label: Mapped[Optional[str]] = mapped_column(String(120))
    milestone_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    age_label: Mapped[str] = mapped_column(String(120), nullable=False)
    route: Mapped[Optional[str]] = mapped_column(String(120))
    diseases_prevented_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    why_required: Mapped[str] = mapped_column(Text, nullable=False)
    typical_mild_reactions: Mapped[Optional[str]] = mapped_column(Text)
    when_to_consult_doctor: Mapped[Optional[str]] = mapped_column(Text)
    recommended_specialty: Mapped[str] = mapped_column(String(191), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ChildcarePreference(Base):
    __tablename__ = "childcare_preferences"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    age_band: Mapped[str] = mapped_column(String(24), default="all", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class ChildcareVaccineReview(Base):
    __tablename__ = "childcare_vaccine_reviews"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vaccine_id: Mapped[str] = mapped_column(
        ForeignKey("childhood_vaccines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("patient_id", "vaccine_id", name="uq_childcare_vaccine_review_patient"),
    )


class ChildcareAppointment(Base):
    __tablename__ = "childcare_appointments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    doctor_id: Mapped[str] = mapped_column(
        ForeignKey("pediatric_doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doctor_name: Mapped[str] = mapped_column(String(150), nullable=False)
    specialty: Mapped[str] = mapped_column(String(191), nullable=False)
    hospital_id: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    hospital_name: Mapped[Optional[str]] = mapped_column(String(191))
    hospital_address: Mapped[Optional[str]] = mapped_column(Text)
    appointment_date: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    appointment_time: Mapped[str] = mapped_column(String(20), nullable=False)
    consultation_type: Mapped[str] = mapped_column(String(32), default="In-Person", nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="Upcoming", nullable=False, index=True)
    fee: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    currency: Mapped[str] = mapped_column(String(12), default="USD", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('Upcoming', 'Completed', 'Cancelled')", name="ck_ped_appt_status"),
        CheckConstraint("consultation_type IN ('In-Person', 'Video')", name="ck_ped_appt_type"),
    )


class ServiceCategory(Base):
    __tablename__ = "service_categories"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    subtitle: Mapped[Optional[str]] = mapped_column(String(191))
    icon: Mapped[Optional[str]] = mapped_column(String(64))
    route: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    keywords_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    category_type: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)
    group_name: Mapped[str] = mapped_column(String(32), default="primary", nullable=False)
    direct_shortcuts_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ServiceItem(Base):
    __tablename__ = "service_items"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    category_id: Mapped[str] = mapped_column(
        ForeignKey("service_categories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    route_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    item_code: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    subtitle: Mapped[Optional[str]] = mapped_column(Text)
    icon: Mapped[Optional[str]] = mapped_column(String(64))
    availability: Mapped[str] = mapped_column(String(32), default="available", nullable=False)
    target_type: Mapped[Optional[str]] = mapped_column(String(32))
    target_route: Mapped[Optional[str]] = mapped_column(String(80))
    params_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    __table_args__ = (
        UniqueConstraint("route_key", "item_code", name="uq_service_item_route_code"),
    )


class ServiceInquiry(Base):
    __tablename__ = "service_inquiries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    route_key: Mapped[str] = mapped_column(String(80), nullable=False)
    item_code: Mapped[str] = mapped_column(String(80), nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="INTEREST_RECORDED", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PatientRecentSearch(Base):
    __tablename__ = "patient_recent_searches"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scope: Mapped[str] = mapped_column(String(32), default="doctors", nullable=False, index=True)
    query: Mapped[str] = mapped_column(String(191), nullable=False)
    searched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class MedicineReminderSetting(Base):
    __tablename__ = "medicine_reminder_settings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    sound_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    vibration_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    vibration_pattern: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)
    snooze_minutes_default: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    quiet_hours_start: Mapped[Optional[str]] = mapped_column(String(16))
    quiet_hours_end: Mapped[Optional[str]] = mapped_column(String(16))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
