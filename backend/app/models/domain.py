"""SQLAlchemy 2.0 + PostGIS models for HealthMate Python Backend."""
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    false,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.spatial import geo_point_type


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str] = mapped_column(String(191), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    linked_patient_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_doctor_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_hospital_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_blood_bank_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_caretaker_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_provider_id: Mapped[Optional[str]] = mapped_column(String(64))
    linked_ambulance_id: Mapped[Optional[str]] = mapped_column(String(64))
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    password_changed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF', 'BLOOD_BANK_STAFF', 'CARETAKER', 'SERVICE_PROVIDER', 'NURSE', 'PHYSIOTHERAPIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'SUPER_ADMIN', 'OPERATIONS_ADMIN', 'VERIFICATION_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN')",
            name="valid_user_role",
        ),
    )


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    date_of_birth: Mapped[Optional[str]] = mapped_column(String(24))
    gender: Mapped[Optional[str]] = mapped_column(String(32))
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(191))
    photo_uri: Mapped[Optional[str]] = mapped_column(Text)
    blood_group: Mapped[Optional[str]] = mapped_column(String(16))
    height_cm: Mapped[Optional[str]] = mapped_column(String(16))
    weight_kg: Mapped[Optional[str]] = mapped_column(String(16))
    address: Mapped[Optional[str]] = mapped_column(Text)
    emergency_contact_name: Mapped[Optional[str]] = mapped_column(String(150))
    emergency_contact_relation: Mapped[Optional[str]] = mapped_column(String(64))
    emergency_contact_phone: Mapped[Optional[str]] = mapped_column(String(40))
    allergies: Mapped[Optional[str]] = mapped_column(Text)
    conditions: Mapped[Optional[str]] = mapped_column(Text)
    emergency_instructions: Mapped[Optional[str]] = mapped_column(Text)
    qr_consent_granted: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    qr_include_allergies: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    qr_include_emergency_contact: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    qr_include_instructions: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    qr_include_blood: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    qr_medicine_ids: Mapped[Optional[list]] = mapped_column(JSON)
    qr_access_token: Mapped[Optional[str]] = mapped_column(String(120))
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Hospital(Base):
    __tablename__ = "hospitals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    admin_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    logo_uri: Mapped[Optional[str]] = mapped_column(Text)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    area: Mapped[Optional[str]] = mapped_column(String(120), index=True)
    pin_code: Mapped[Optional[str]] = mapped_column(String(24), index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location: Mapped[Optional[str]] = mapped_column(geo_point_type(), nullable=True)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(191))
    description: Mapped[Optional[str]] = mapped_column(Text)
    operating_hours: Mapped[str] = mapped_column(String(191), default="Open 24 Hours", nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    is_open: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    emergency_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    verified_badge: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    google_place_id: Mapped[Optional[str]] = mapped_column(String(191))
    facility_type: Mapped[str] = mapped_column(
        String(64), default="Multi-Specialty Hospital", server_default="Multi-Specialty Hospital", nullable=False
    )
    supported_systems_json: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    photos: Mapped[List["HospitalPhoto"]] = relationship(back_populates="hospital", cascade="all, delete-orphan")
    facilities: Mapped[List["HospitalFacility"]] = relationship(back_populates="hospital", cascade="all, delete-orphan")
    equipment: Mapped[List["HospitalEquipment"]] = relationship(back_populates="hospital", cascade="all, delete-orphan")
    beds: Mapped[List["HospitalBed"]] = relationship(back_populates="hospital", cascade="all, delete-orphan")
    doctor_assignments: Mapped[List["DoctorHospitalAssignment"]] = relationship(back_populates="hospital", cascade="all, delete-orphan")


class HospitalPhoto(Base):
    __tablename__ = "hospital_photos"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    hospital_id: Mapped[str] = mapped_column(ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True)
    photo_uri: Mapped[str] = mapped_column(Text, nullable=False)
    caption: Mapped[Optional[str]] = mapped_column(String(191))
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="photos")


class HospitalFacility(Base):
    __tablename__ = "hospital_facilities"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    hospital_id: Mapped[str] = mapped_column(ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True)
    facility_code: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    details: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="facilities")

    __table_args__ = (UniqueConstraint("hospital_id", "facility_code", name="uq_hospital_facility_code"),)


class HospitalEquipment(Base):
    __tablename__ = "hospital_equipment"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    hospital_id: Mapped[str] = mapped_column(ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    total_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    available_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="Operational", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="equipment")

    __table_args__ = (
        CheckConstraint("total_quantity >= 0", name="equip_total_nonneg"),
        CheckConstraint("available_quantity >= 0 AND available_quantity <= total_quantity", name="equip_avail_bounds"),
        CheckConstraint("status IN ('Operational', 'Maintenance', 'Unavailable')", name="equip_valid_status"),
    )


class HospitalBed(Base):
    __tablename__ = "hospital_beds"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    hospital_id: Mapped[str] = mapped_column(ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    total_beds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    occupied_beds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    available_beds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="beds")

    __table_args__ = (
        UniqueConstraint("hospital_id", "category", name="uq_hospital_bed_category"),
        CheckConstraint("category IN ('ICU', 'General', 'Emergency')", name="bed_valid_category"),
        CheckConstraint("total_beds >= 0", name="bed_total_nonneg"),
        CheckConstraint("occupied_beds >= 0 AND occupied_beds <= total_beds", name="bed_occupied_bounds"),
        CheckConstraint("available_beds >= 0 AND available_beds <= total_beds", name="bed_available_bounds"),
    )


class Doctor(Base):
    __tablename__ = "doctors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    full_name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    specialization: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    qualifications: Mapped[Optional[str]] = mapped_column(String(191))
    experience_years: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    rating: Mapped[float] = mapped_column(Float, default=4.8, nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    in_person_fee: Mapped[float] = mapped_column(Float, default=80.0, nullable=False)
    video_fee: Mapped[float] = mapped_column(Float, default=65.0, nullable=False)
    currency: Mapped[str] = mapped_column(String(12), default="USD", nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    photo_url: Mapped[Optional[str]] = mapped_column(Text)
    about: Mapped[Optional[str]] = mapped_column(Text)
    languages: Mapped[list] = mapped_column(JSON, default=lambda: ["English"], nullable=False)
    emergency_available: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    medical_system_key: Mapped[str] = mapped_column(
        String(32), default="allopathy", server_default="allopathy", nullable=False, index=True
    )
    role_key: Mapped[Optional[str]] = mapped_column(String(64), index=True)
    degree_qualification: Mapped[Optional[str]] = mapped_column(String(140))
    registration_council: Mapped[Optional[str]] = mapped_column(String(120))
    registration_number: Mapped[Optional[str]] = mapped_column(String(80))
    languages_json: Mapped[Optional[str]] = mapped_column(Text)
    role_summary: Mapped[Optional[str]] = mapped_column(Text)
    treats_keywords_json: Mapped[Optional[str]] = mapped_column(Text)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class DoctorHospitalAssignment(Base):
    __tablename__ = "doctor_hospital_assignments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    hospital_id: Mapped[str] = mapped_column(ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    consultation_timings: Mapped[Optional[str]] = mapped_column(String(191))
    working_days: Mapped[list] = mapped_column(JSON, default=lambda: [1, 2, 3, 4, 5], nullable=False)
    emergency_on_call: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="Active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="doctor_assignments")
    doctor: Mapped["Doctor"] = relationship()

    __table_args__ = (UniqueConstraint("doctor_id", "hospital_id", name="uq_doc_hospital"),)


class DoctorAvailability(Base):
    __tablename__ = "doctor_availability"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"))
    consultation_types: Mapped[list] = mapped_column(JSON, default=lambda: ["In-Person", "Video"], nullable=False)
    slot_template: Mapped[list] = mapped_column(JSON, default=lambda: ["09:00", "10:30", "14:00", "16:00"], nullable=False)
    video_slot_template: Mapped[list] = mapped_column(JSON, default=lambda: ["09:30", "13:00", "17:00"], nullable=False)
    unavailable_dates: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    current_status: Mapped[str] = mapped_column(String(32), default="Available", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("current_status IN ('Available', 'In Surgery', 'Emergency Duty', 'Off Duty')", name="doc_valid_status"),
    )


class Appointment(Base):
    __tablename__ = "appointments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    patient_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    patient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"), index=True)
    appointment_date: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    appointment_time: Mapped[str] = mapped_column(String(20), nullable=False)
    consultation_type: Mapped[str] = mapped_column(String(32), default="In-Person", nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(32), default="Upcoming", nullable=False, index=True)
    fee: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    payment_status: Mapped[str] = mapped_column(String(32), default="Pending", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('Upcoming', 'Completed', 'Cancelled')", name="appt_valid_status"),
        CheckConstraint("consultation_type IN ('In-Person', 'Video')", name="appt_valid_mode"),
    )


class Ambulance(Base):
    __tablename__ = "ambulances"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    staff_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"), index=True)
    vehicle_number: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    driver_name: Mapped[str] = mapped_column(String(150), nullable=False)
    driver_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="Basic Life Support", nullable=False)
    availability_status: Mapped[str] = mapped_column(String(32), default="Available", nullable=False, index=True)
    current_latitude: Mapped[Optional[float]] = mapped_column(Float)
    current_longitude: Mapped[Optional[float]] = mapped_column(Float)
    current_location: Mapped[Optional[str]] = mapped_column(geo_point_type(), nullable=True)
    last_location_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "availability_status IN ('Available', 'Dispatched', 'On Trip', 'Offline')",
            name="amb_valid_avail_status",
        ),
    )


class EmergencyRequest(Base):
    __tablename__ = "emergency_requests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    patient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    patient_location_text: Mapped[Optional[str]] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location: Mapped[Optional[str]] = mapped_column(geo_point_type(), nullable=True)
    emergency_type: Mapped[Optional[str]] = mapped_column(String(120))
    consent_authorized_medical_enc: Mapped[Optional[str]] = mapped_column(Text)
    emergency_qr_token: Mapped[Optional[str]] = mapped_column(String(120))
    emergency_qr_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    assigned_hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"), index=True)
    assigned_ambulance_id: Mapped[Optional[str]] = mapped_column(ForeignKey("ambulances.id", ondelete="SET NULL"), index=True)
    status: Mapped[str] = mapped_column(String(32), default="SOS_TRIGGERED", nullable=False, index=True)
    hospital_readiness_notes: Mapped[Optional[str]] = mapped_column(Text)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    escalation_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "status IN ('SOS_TRIGGERED', 'HOSPITAL_NOTIFIED', 'HOSPITAL_ACCEPTED', 'HOSPITAL_REJECTED', "
            "'AMBULANCE_ASSIGNED', 'AMBULANCE_EN_ROUTE', 'PATIENT_ARRIVED', 'ESCALATED', 'CANCELLED')",
            name="sos_valid_status",
        ),
    )


class EmergencyNotification(Base):
    __tablename__ = "emergency_notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    emergency_request_id: Mapped[str] = mapped_column(ForeignKey("emergency_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    target_role: Mapped[str] = mapped_column(String(32), nullable=False)
    target_entity_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    recipient_user_id: Mapped[Optional[str]] = mapped_column(String(64))
    title: Mapped[str] = mapped_column(String(191), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    delivery_status: Mapped[str] = mapped_column(String(32), default="DELIVERED", nullable=False)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class AmbulanceAssignment(Base):
    __tablename__ = "ambulance_assignments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    emergency_request_id: Mapped[str] = mapped_column(ForeignKey("emergency_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    ambulance_id: Mapped[str] = mapped_column(ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False, index=True)
    hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"))
    staff_user_id: Mapped[Optional[str]] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(32), default="Assigned", nullable=False, index=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    eta_minutes: Mapped[Optional[int]] = mapped_column(Integer)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    picked_up_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    arrived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "status IN ('Assigned', 'Accepted', 'Rejected', 'En Route', 'Picked Up', 'Arrived', 'Cancelled')",
            name="amb_assign_valid_status",
        ),
    )


class AmbulanceLocation(Base):
    __tablename__ = "ambulance_locations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    assignment_id: Mapped[Optional[str]] = mapped_column(ForeignKey("ambulance_assignments.id", ondelete="SET NULL"), index=True)
    ambulance_id: Mapped[str] = mapped_column(ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False, index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location: Mapped[Optional[str]] = mapped_column(geo_point_type(), nullable=True)
    speed_kmh: Mapped[Optional[float]] = mapped_column(Float)
    heading: Mapped[Optional[float]] = mapped_column(Float)
    recorded_by_user_id: Mapped[Optional[str]] = mapped_column(String(64))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(40), default="GENERAL", nullable=False)
    title: Mapped[str] = mapped_column(String(191), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    related_id: Mapped[Optional[str]] = mapped_column(String(64))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    actor_user_id: Mapped[Optional[str]] = mapped_column(String(64))
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    details: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    jti: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Medicine(Base):
    __tablename__ = "medicines"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), default="General", nullable=False)
    dosage: Mapped[str] = mapped_column(String(80), nullable=False)
    medicine_type: Mapped[str] = mapped_column(String(40), default="Tablet", nullable=False)
    frequency: Mapped[str] = mapped_column(String(64), default="Once daily", nullable=False)
    scheduled_timings: Mapped[list] = mapped_column(JSON, default=lambda: ["08:00"], nullable=False)
    start_date: Mapped[Optional[str]] = mapped_column(String(24))
    end_date: Mapped[Optional[str]] = mapped_column(String(24))
    food_instruction: Mapped[str] = mapped_column(String(40), default="After food", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    prescription_document_id: Mapped[Optional[str]] = mapped_column(String(64))
    prescription_attachment: Mapped[Optional[dict]] = mapped_column(JSON)
    photo_uri: Mapped[Optional[str]] = mapped_column(Text)
    pills_remaining: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    refill_threshold: Mapped[Optional[int]] = mapped_column(Integer, default=5, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="Active", nullable=False, index=True)
    discontinued_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('Active', 'Discontinued')", name="medicine_valid_status"),
    )


class MedicineDoseLog(Base):
    __tablename__ = "medicine_dose_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    medicine_id: Mapped[str] = mapped_column(ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    scheduled_date: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    scheduled_time: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    acted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    snooze_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('Upcoming', 'Pending', 'Taken', 'Skipped', 'Snoozed', 'Missed')", name="dose_valid_status"),
        UniqueConstraint("medicine_id", "scheduled_date", "scheduled_time", name="uq_dose_log_slot"),
    )


class MedicalDocument(Base):
    __tablename__ = "medical_documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id: Mapped[Optional[str]] = mapped_column(ForeignKey("appointments.id", ondelete="SET NULL"))
    hospital_id: Mapped[Optional[str]] = mapped_column(ForeignKey("hospitals.id", ondelete="SET NULL"))
    uploaded_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(191), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="Other Documents", nullable=False, index=True)
    document_date: Mapped[Optional[str]] = mapped_column(String(24))
    hospital_or_doctor: Mapped[Optional[str]] = mapped_column(String(191))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), default="application/octet-stream", nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    storage_key: Mapped[Optional[str]] = mapped_column(String(255))
    file_uri: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[str] = mapped_column(String(40), default="PATIENT_UPLOAD", server_default="PATIENT_UPLOAD", nullable=False)
    source_facility_id: Mapped[Optional[str]] = mapped_column(String(64))
    version_number: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    supersedes_document_id: Mapped[Optional[str]] = mapped_column(String(64))
    correction_reason: Mapped[Optional[str]] = mapped_column(String(500))
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    checksum_sha256: Mapped[Optional[str]] = mapped_column(String(64))
    legacy_unverified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class FamilyAccessPermission(Base):
    __tablename__ = "family_access_permissions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    family_group_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    caregiver_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    member_name: Mapped[str] = mapped_column(String(150), nullable=False)
    relationship: Mapped[str] = mapped_column(String(64), default="Family", nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(191), index=True)
    date_of_birth: Mapped[Optional[str]] = mapped_column(String(24))
    blood_group: Mapped[Optional[str]] = mapped_column(String(16))
    emergency_contact: Mapped[Optional[str]] = mapped_column(String(191))
    role_label: Mapped[str] = mapped_column(String(32), default="CAREGIVER", nullable=False)
    invitation_status: Mapped[str] = mapped_column(String(24), default="Active", nullable=False)
    can_view_profile: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    can_view_medicines: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    can_manage_medicines: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    can_view_records: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    can_manage_appointments: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    can_receive_missed_dose_alerts: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    granted_by_user_id: Mapped[Optional[str]] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("invitation_status IN ('Pending', 'Active', 'Revoked')", name="family_valid_status"),
    )


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    sound_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    tone: Mapped[str] = mapped_column(String(40), default="gentle_chime", nullable=False)
    vibration_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    vibration_pattern: Mapped[str] = mapped_column(String(40), default="standard", nullable=False)
    snooze_minutes: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    missed_dose_alerts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    appointment_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    emergency_alerts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    quiet_hours_start: Mapped[Optional[str]] = mapped_column(String(16))
    quiet_hours_end: Mapped[Optional[str]] = mapped_column(String(16))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class VideoConsultationSession(Base):
    __tablename__ = "video_consultation_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    appointment_id: Mapped[str] = mapped_column(ForeignKey("appointments.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(64), default="unconfigured", nullable=False)
    room_reference: Mapped[str] = mapped_column(String(120), nullable=False)
    provider_configured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="ProviderUnconfigured", nullable=False)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "status IN ('Scheduled', 'Ready', 'Active', 'Ended', 'ProviderUnconfigured')",
            name="video_valid_status",
        ),
    )


class ConsultationMessage(Base):
    __tablename__ = "consultation_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    appointment_id: Mapped[str] = mapped_column(
        ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("video_consultation_sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    sender_user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sender_role: Mapped[str] = mapped_column(String(20), nullable=False)
    sender_name: Mapped[str] = mapped_column(String(120), nullable=False)
    message_type: Mapped[str] = mapped_column(String(32), default="text", nullable=False)
    body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    payload_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reply_to_message_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    client_temp_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    delivered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )

    __table_args__ = (
        CheckConstraint(
            "sender_role IN ('patient', 'doctor', 'system')",
            name="consult_msg_valid_role",
        ),
        CheckConstraint(
            "message_type IN ('text', 'vitals_card', 'visit_brief_card', 'clinical_note', 'attachment', 'call_event')",
            name="consult_msg_valid_type",
        ),
    )


class ConsultationCallEvent(Base):
    __tablename__ = "consultation_call_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    appointment_id: Mapped[str] = mapped_column(
        ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("video_consultation_sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    actor_user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_role: Mapped[str] = mapped_column(String(20), nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "actor_role IN ('patient', 'doctor')",
            name="consult_evt_valid_role",
        ),
        CheckConstraint(
            "event_type IN ('joined', 'connected', 'reconnected', 'media_toggled', 'ended')",
            name="consult_evt_valid_type",
        ),
    )


Index("ix_amb_locations_amb_time", AmbulanceLocation.ambulance_id, AmbulanceLocation.recorded_at)
Index("ix_appointments_doc_date_time", Appointment.doctor_id, Appointment.appointment_date, Appointment.appointment_time)
Index(
    "uq_appointments_active_doctor_slot",
    Appointment.doctor_id,
    Appointment.appointment_date,
    Appointment.appointment_time,
    unique=True,
    sqlite_where=text("status != 'Cancelled'"),
    postgresql_where=text("status != 'Cancelled'"),
)
Index("ix_hospitals_location_gist", Hospital.location, postgresql_using="gist")
Index("ix_ambulances_location_gist", Ambulance.current_location, postgresql_using="gist")
Index("ix_emergency_requests_location_gist", EmergencyRequest.location, postgresql_using="gist")
Index("ix_ambulance_locations_gist", AmbulanceLocation.location, postgresql_using="gist")
