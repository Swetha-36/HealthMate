"""Directory and booking records, separate from acute Lifeline dispatch."""

from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class Record:
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class ServiceProvider(Record, Base):
    __tablename__ = "service_providers"
    user_id: Mapped[str | None] = mapped_column(String(64), index=True)
    provider_type: Mapped[str] = mapped_column(Text)
    display_name: Mapped[str] = mapped_column(Text)
    organization_name: Mapped[str] = mapped_column(Text)
    qualifications: Mapped[str] = mapped_column(Text)
    license_number: Mapped[str] = mapped_column(Text)
    verification_status: Mapped[str] = mapped_column(Text)
    phone: Mapped[str] = mapped_column(Text)
    city: Mapped[str] = mapped_column(Text)
    area: Mapped[str] = mapped_column(Text)
    address: Mapped[str] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    operating_hours: Mapped[str] = mapped_column(Text)
    available: Mapped[bool] = mapped_column(Boolean, default=False)
    rating: Mapped[float] = mapped_column(Float, default=0)
    review_count: Mapped[int] = mapped_column(Integer, default=0)


class HealthcareService(Record, Base):
    __tablename__ = "healthcare_services"
    provider_id: Mapped[str] = mapped_column(String(64), index=True)
    category: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    price: Mapped[float] = mapped_column(Float)
    pricing_unit: Mapped[str] = mapped_column(Text)
    requires_prescription: Mapped[bool] = mapped_column(Boolean, default=False)
    home_visit_supported: Mapped[bool] = mapped_column(Boolean)
    available: Mapped[bool] = mapped_column(Boolean, default=False)
    rating: Mapped[float] = mapped_column(Float, default=0)
    review_count: Mapped[int] = mapped_column(Integer, default=0)


class ServiceBooking(Record, Base):
    __tablename__ = "service_bookings"
    booking_code: Mapped[str] = mapped_column(Text)
    service_id: Mapped[str] = mapped_column(String(64), index=True)
    provider_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_name: Mapped[str] = mapped_column(Text)
    family_member_id: Mapped[str | None] = mapped_column(String(64), index=True)
    category: Mapped[str] = mapped_column(Text)
    scheduled_date: Mapped[str] = mapped_column(Text)
    scheduled_time: Mapped[str] = mapped_column(Text)
    duration_label: Mapped[str | None] = mapped_column(Text)
    service_address: Mapped[str] = mapped_column(Text)
    prescription_reference: Mapped[str | None] = mapped_column(Text)
    clinical_notes: Mapped[str | None] = mapped_column(Text)
    amount: Mapped[float] = mapped_column(Float)
    payment_status: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text)


class ProviderReview(Record, Base):
    __tablename__ = "provider_reviews"
    entity_type: Mapped[str] = mapped_column(Text)
    entity_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_name: Mapped[str] = mapped_column(Text)
    rating: Mapped[int] = mapped_column(Integer, default=0)
    comment: Mapped[str] = mapped_column(Text)


class PaymentTransaction(Record, Base):
    __tablename__ = "payment_transactions"
    booking_type: Mapped[str] = mapped_column(Text)
    booking_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_id: Mapped[str] = mapped_column(String(64), index=True)
    amount: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(Text)
    method: Mapped[str] = mapped_column(Text)
    gateway_configured: Mapped[bool] = mapped_column(Boolean)
    status: Mapped[str] = mapped_column(Text)
    invoice_number: Mapped[str | None] = mapped_column(Text)
    refund_reason: Mapped[str | None] = mapped_column(Text)


class BloodBank(Record, Base):
    __tablename__ = "blood_banks"
    staff_user_id: Mapped[str | None] = mapped_column(String(64), index=True)
    hospital_id: Mapped[str | None] = mapped_column(String(64), index=True)
    name: Mapped[str] = mapped_column(Text)
    license_number: Mapped[str] = mapped_column(Text)
    license_document_uri: Mapped[str | None] = mapped_column(Text)
    verification_status: Mapped[str] = mapped_column(Text)
    address: Mapped[str] = mapped_column(Text)
    city: Mapped[str] = mapped_column(Text)
    area: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str] = mapped_column(Text)
    operating_hours: Mapped[str] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    location: Mapped[str | None] = mapped_column(Text)


class BloodInventory(Record, Base):
    __tablename__ = "blood_inventory"
    __table_args__ = (
        UniqueConstraint("blood_bank_id", "blood_group", "component"),
        CheckConstraint("units_available >= 0", name="nonnegative_units"),
    )
    blood_bank_id: Mapped[str] = mapped_column(String(64), index=True)
    blood_group: Mapped[str] = mapped_column(Text)
    component: Mapped[str] = mapped_column(Text)
    units_available: Mapped[int] = mapped_column(Integer)
    availability_status: Mapped[str] = mapped_column(Text)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_by_user_id: Mapped[str | None] = mapped_column(String(64), index=True)


class BloodDonor(Record, Base):
    __tablename__ = "blood_donors"
    user_id: Mapped[str] = mapped_column(String(64), index=True, unique=True)
    display_name: Mapped[str] = mapped_column(Text)
    blood_group: Mapped[str] = mapped_column(Text)
    city: Mapped[str] = mapped_column(Text)
    approximate_area: Mapped[str | None] = mapped_column(Text)
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    available: Mapped[bool] = mapped_column(Boolean, default=False)
    hide_exact_address: Mapped[bool] = mapped_column(Boolean)
    allow_direct_requests: Mapped[bool] = mapped_column(Boolean)
    eligibility_status: Mapped[str] = mapped_column(Text)
    donation_count: Mapped[int] = mapped_column(Integer, default=0)
    last_donated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BloodRequest(Record, Base):
    __tablename__ = "blood_requests"
    request_code: Mapped[str] = mapped_column(Text)
    requester_user_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_name: Mapped[str] = mapped_column(Text)
    blood_group: Mapped[str] = mapped_column(Text)
    component: Mapped[str] = mapped_column(Text)
    quantity_units: Mapped[int] = mapped_column(Integer)
    hospital_name: Mapped[str] = mapped_column(Text)
    location_text: Mapped[str] = mapped_column(Text)
    urgency: Mapped[str] = mapped_column(Text)
    contact_phone: Mapped[str] = mapped_column(Text)
    target_blood_bank_id: Mapped[str | None] = mapped_column(String(64), index=True)
    status: Mapped[str] = mapped_column(Text)
    facility_response_note: Mapped[str | None] = mapped_column(Text)


class BloodRequestResponse(Record, Base):
    __tablename__ = "blood_request_responses"
    blood_request_id: Mapped[str] = mapped_column(String(64), index=True)
    responder_type: Mapped[str] = mapped_column(Text)
    responder_id: Mapped[str] = mapped_column(String(64), index=True)
    decision: Mapped[str] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)


class Caretaker(Record, Base):
    __tablename__ = "caretakers"
    user_id: Mapped[str | None] = mapped_column(String(64), index=True)
    full_name: Mapped[str] = mapped_column(Text)
    photo_uri: Mapped[str | None] = mapped_column(Text)
    categories: Mapped[list[str]] = mapped_column(JSON)
    languages: Mapped[list[str]] = mapped_column(JSON)
    qualifications: Mapped[str] = mapped_column(Text)
    experience_years: Mapped[int] = mapped_column(Integer)
    city: Mapped[str] = mapped_column(Text)
    service_area: Mapped[str] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    hourly_rate: Mapped[float] = mapped_column(Float)
    daily_rate: Mapped[float] = mapped_column(Float)
    night_shift_rate: Mapped[float] = mapped_column(Float)
    monthly_rate: Mapped[float] = mapped_column(Float)
    identity_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    background_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verification_status: Mapped[str] = mapped_column(Text)
    available: Mapped[bool] = mapped_column(Boolean, default=False)
    rating: Mapped[float] = mapped_column(Float, default=0)
    review_count: Mapped[int] = mapped_column(Integer, default=0)


class CaretakerBooking(Record, Base):
    __tablename__ = "caretaker_bookings"
    booking_code: Mapped[str] = mapped_column(Text)
    caretaker_id: Mapped[str] = mapped_column(String(64), index=True)
    requester_user_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_name: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(Text)
    arrangement: Mapped[str] = mapped_column(Text)
    booking_date: Mapped[str] = mapped_column(Text)
    start_time: Mapped[str] = mapped_column(Text)
    duration_label: Mapped[str] = mapped_column(Text)
    service_address: Mapped[str] = mapped_column(Text)
    care_instructions: Mapped[str | None] = mapped_column(Text)
    price: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(Text)
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checked_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    feedback_rating: Mapped[int | None] = mapped_column(Integer)
    feedback_comment: Mapped[str | None] = mapped_column(Text)


class AmbulanceBooking(Record, Base):
    __tablename__ = "ambulance_bookings"
    booking_code: Mapped[str] = mapped_column(Text)
    patient_id: Mapped[str] = mapped_column(String(64), index=True)
    patient_name: Mapped[str] = mapped_column(Text)
    ambulance_id: Mapped[str | None] = mapped_column(String(64), index=True)
    ambulance_type: Mapped[str] = mapped_column(Text)
    pickup_address: Mapped[str] = mapped_column(Text)
    destination_address: Mapped[str] = mapped_column(Text)
    pickup_latitude: Mapped[float | None] = mapped_column(Float)
    pickup_longitude: Mapped[float | None] = mapped_column(Float)
    scheduled_at: Mapped[str | None] = mapped_column(Text)
    contact_phone: Mapped[str] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    estimated_fee: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(Text)


class AdminAnnouncement(Record, Base):
    __tablename__ = "admin_announcements"
    title: Mapped[str] = mapped_column(Text)
    body: Mapped[str] = mapped_column(Text)
    target_audience: Mapped[str] = mapped_column(Text)
    created_by_user_id: Mapped[str] = mapped_column(String(64), index=True)


class UserComplaint(Record, Base):
    __tablename__ = "user_complaints"
    user_id: Mapped[str | None] = mapped_column(String(64), index=True)
    target_type: Mapped[str] = mapped_column(Text)
    target_id: Mapped[str] = mapped_column(String(64), index=True)
    subject: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text)
    resolution_notes: Mapped[str | None] = mapped_column(Text)
    resolved_by_user_id: Mapped[str | None] = mapped_column(String(64), index=True)
