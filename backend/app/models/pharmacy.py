"""SQLAlchemy ORM models for Connected Pharmacy Refill & Live Order Tracking."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PharmacyPartner(Base):
    __tablename__ = "pharmacy_partners"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    license_number: Mapped[str] = mapped_column(String(80), nullable=False)
    area: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    distance_km: Mapped[float] = mapped_column(Float, nullable=False, default=1.5)
    eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    rating: Mapped[float] = mapped_column(Float, nullable=False, default=4.7)
    is_24x7: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    delivery_fee_inr: Mapped[float] = mapped_column(Float, nullable=False, default=25.0)
    phone: Mapped[str] = mapped_column(String(32), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    verified_fulfillment: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())


class PharmacyOrder(Base):
    __tablename__ = "pharmacy_orders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_scope: Mapped[str] = mapped_column(String(24), nullable=False, default="self")
    family_member_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    recipient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    delivery_city: Mapped[str] = mapped_column(String(80), nullable=False)
    delivery_address: Mapped[str] = mapped_column(Text, nullable=False)
    recipient_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    pharmacy_id: Mapped[str] = mapped_column(
        ForeignKey("pharmacy_partners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    pharmacy_name: Mapped[str] = mapped_column(String(160), nullable=False)
    prescription_record_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    prescription_attachment_uri: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    pharmacist_callback_requested: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="placed", index=True)
    payment_method: Mapped[str] = mapped_column(String(32), nullable=False, default="upi")
    subtotal_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    delivery_fee_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    discount_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    courier_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    courier_phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    stock_restocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    invoice_record_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    invoice_evidence_ref: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    tenant_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    verified_by_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    packed_by_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    packed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    pack_evidence_ref: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    dispatched_by_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    dispatched_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    dispatch_evidence_ref: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    delivery_evidence_ref: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    delivery_adapter: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    delivery_verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    prescription_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    has_reconciliation_issue: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    legacy_unverified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    is_recurring: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    recurring_interval_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    delivered_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    items: Mapped[list["PharmacyOrderItem"]] = relationship(
        "PharmacyOrderItem",
        back_populates="order",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    __table_args__ = (
        CheckConstraint(
            "patient_scope IN ('self', 'family_member')",
            name="pharmacy_order_valid_scope",
        ),
        CheckConstraint(
            "status IN ('placed', 'pharmacist_verified', 'packed', 'out_for_delivery', 'delivered', 'rejected', 'cancelled')",
            name="pharmacy_order_valid_status",
        ),
        CheckConstraint(
            "payment_method IN ('upi', 'cod', 'card_on_delivery')",
            name="pharmacy_order_valid_payment",
        ),
    )


class PharmacyOrderItem(Base):
    __tablename__ = "pharmacy_order_items"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_id: Mapped[str] = mapped_column(
        ForeignKey("pharmacy_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medicine_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    medicine_name: Mapped[str] = mapped_column(String(160), nullable=False)
    dosage: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    rx_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    pack_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    units_per_pack: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    unit_price_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    line_total_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    order: Mapped[PharmacyOrder] = relationship("PharmacyOrder", back_populates="items")
