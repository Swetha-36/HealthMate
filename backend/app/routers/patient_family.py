"""Patient medicines, dose logs, medical documents, family permissions, and notification preferences."""
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.core.security import decrypt_bytes, encrypt_bytes
from app.db.session import get_db
from app.models.domain import (
    FamilyAccessPermission,
    MedicalDocument,
    Medicine,
    MedicineDoseLog,
    NotificationPreference,
    Patient,
)
from app.schemas.patient_family import (
    DoseLogCreate,
    FamilyMemberCreate,
    FamilyPermissionUpdate,
    MedicalDocumentCreate,
    MedicineCreate,
    MedicineRefillRequest,
    MedicineUpdate,
    NotificationPreferencesUpdate,
)
from app.services.patient_access import resolve_patient_access
from app.services.serializers import create_id, log_audit

router = APIRouter(tags=["Patient Care, Documents & Family Hub"])
settings = get_settings()

ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt"}


def _validate_upload_content(ext: str, content: bytes) -> None:
    valid = False
    if ext == ".pdf":
        valid = content.startswith(b"%PDF-")
    elif ext == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif ext in {".jpg", ".jpeg"}:
        valid = content.startswith(b"\xff\xd8\xff")
    elif ext == ".webp":
        valid = len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    elif ext == ".txt":
        if b"\x00" not in content:
            try:
                content.decode("utf-8")
                valid = True
            except UnicodeDecodeError:
                valid = False
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match allowed file type.",
        )


def _sanitize_download_filename(name: str) -> str:
    base = Path(name or "document").name
    cleaned = re.sub(r'[^a-zA-Z0-9._-]', "_", base).strip("._")
    return cleaned[:120] or "document"


def _medicine_out(med: Medicine) -> dict:
    return {
        "id": med.id,
        "patientId": med.patient_id,
        "name": med.name,
        "category": med.category,
        "dosage": med.dosage,
        "type": med.medicine_type,
        "frequency": med.frequency,
        "timings": med.scheduled_timings or ["08:00"],
        "startDate": med.start_date or "",
        "endDate": med.end_date or "",
        "foodInstruction": med.food_instruction,
        "instructions": med.notes or "",
        "prescriptionDocumentId": med.prescription_document_id,
        "prescriptionAttachment": med.prescription_attachment,
        "photoUri": med.photo_uri,
        "pillsRemaining": med.pills_remaining,
        "refillThreshold": med.refill_threshold if med.refill_threshold is not None else 5,
        "status": med.status,
        "discontinuedAt": med.discontinued_at.isoformat() if med.discontinued_at else None,
        "createdAt": med.created_at.isoformat(),
        "updatedAt": med.updated_at.isoformat(),
    }


def _dose_out(log: MedicineDoseLog) -> dict:
    return {
        "id": log.id,
        "medicineId": log.medicine_id,
        "patientId": log.patient_id,
        "date": log.scheduled_date,
        "scheduledTime": log.scheduled_time,
        "status": log.status,
        "actedAt": log.acted_at.isoformat(),
        "snoozeUntil": log.snooze_until.isoformat() if log.snooze_until else None,
        "notes": log.notes or "",
    }


def _document_out(doc: MedicalDocument) -> dict:
    return {
        "id": doc.id,
        "patientId": doc.patient_id,
        "appointmentId": doc.appointment_id,
        "hospitalId": doc.hospital_id,
        "title": doc.title,
        "category": doc.category,
        "documentDate": doc.document_date or "",
        "hospitalOrDoctor": doc.hospital_or_doctor or "",
        "notes": doc.notes or "",
        "fileName": doc.file_name,
        "mimeType": doc.mime_type,
        "sizeBytes": doc.size_bytes,
        "fileUri": doc.file_uri,
        "downloadPath": f"/api/v1/medical-documents/{doc.id}/download" if doc.storage_key else None,
        "sourceType": getattr(doc, "source_type", "PATIENT_UPLOAD") or "PATIENT_UPLOAD",
        "sourceFacilityId": getattr(doc, "source_facility_id", None),
        "versionNumber": int(getattr(doc, "version_number", 1) or 1),
        "supersedesDocumentId": getattr(doc, "supersedes_document_id", None),
        "correctionReason": getattr(doc, "correction_reason", None),
        "isCurrent": bool(getattr(doc, "is_current", True)),
        "checksumSha256": getattr(doc, "checksum_sha256", None),
        "legacyUnverified": bool(getattr(doc, "legacy_unverified", False)),
        "createdAt": doc.created_at.isoformat(),
        "updatedAt": doc.updated_at.isoformat(),
    }


def _family_perm_out(row: FamilyAccessPermission) -> dict:
    return {
        "id": row.id,
        "familyGroupId": row.family_group_id,
        "patientId": row.patient_id,
        "caregiverUserId": row.caregiver_user_id,
        "memberName": row.member_name,
        "relationship": row.relationship,
        "phone": row.phone or "",
        "email": row.email or "",
        "dateOfBirth": row.date_of_birth or "",
        "bloodGroup": row.blood_group or "",
        "emergencyContact": row.emergency_contact or "",
        "roleLabel": row.role_label,
        "invitationStatus": row.invitation_status,
        "canViewProfile": bool(row.can_view_profile),
        "canViewMedicines": bool(row.can_view_medicines),
        "canManageMedicines": bool(row.can_manage_medicines),
        "canViewRecords": bool(row.can_view_records),
        "canManageAppointments": bool(row.can_manage_appointments),
        "canReceiveMissedDoseAlerts": bool(row.can_receive_missed_dose_alerts),
        "grantedByUserId": row.granted_by_user_id,
        "updatedAt": row.updated_at.isoformat(),
    }


def _prefs_out(pref: NotificationPreference, user_id: str) -> dict:
    return {
        "userId": user_id,
        "soundEnabled": bool(pref.sound_enabled),
        "tone": pref.tone,
        "vibrationEnabled": bool(pref.vibration_enabled),
        "vibrationPattern": pref.vibration_pattern,
        "snoozeMinutes": pref.snooze_minutes,
        "missedDoseAlerts": bool(pref.missed_dose_alerts),
        "appointmentReminders": bool(pref.appointment_reminders),
        "emergencyAlerts": bool(pref.emergency_alerts),
        "quietHoursStart": pref.quiet_hours_start,
        "quietHoursEnd": pref.quiet_hours_end,
        "updatedAt": pref.updated_at.isoformat(),
    }


# ---------------------------------------------------------------------------
# Medicines & Dose Logs
# ---------------------------------------------------------------------------


@router.get("/medicines")
def list_medicines(
    patientId: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    q: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, patientId, required_permission="can_view_medicines")
    query = db.query(Medicine).filter(Medicine.patient_id == pat.id, Medicine.deleted_at.is_(None))
    if status_filter in {"Active", "Discontinued"}:
        query = query.filter(Medicine.status == status_filter)
    if q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(Medicine.name.ilike(pattern) | Medicine.category.ilike(pattern))
    total = query.count()
    rows = query.order_by(Medicine.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "medicines": [_medicine_out(m) for m in rows],
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.post("/medicines", status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: MedicineCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, payload.patientId, required_permission="can_manage_medicines")
    clean_name = payload.name.strip()
    clean_dosage = payload.dosage.strip()

    existing_active = (
        db.query(Medicine)
        .filter(
            Medicine.patient_id == pat.id,
            Medicine.deleted_at.is_(None),
            Medicine.status == "Active",
        )
        .all()
    )
    for item in existing_active:
        if item.name.strip().lower() == clean_name.lower() and item.dosage.strip().lower() == clean_dosage.lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'An active medicine record for "{item.name}" ({item.dosage}) already exists.',
            )

    med = Medicine(
        id=create_id("med"),
        patient_id=pat.id,
        name=clean_name,
        category=payload.category.strip(),
        dosage=clean_dosage,
        medicine_type=payload.type.strip(),
        frequency=payload.frequency.strip(),
        scheduled_timings=payload.timings or ["08:00"],
        start_date=(payload.startDate or "").strip() or datetime.now(timezone.utc).date().isoformat(),
        end_date=(payload.endDate or "").strip(),
        food_instruction=payload.foodInstruction.strip(),
        notes=payload.instructions.strip(),
        prescription_document_id=payload.prescriptionDocumentId,
        prescription_attachment=payload.prescriptionAttachment,
        photo_uri=payload.photoUri,
        pills_remaining=payload.pillsRemaining,
        refill_threshold=payload.refillThreshold if payload.refillThreshold is not None else 5,
        status="Active",
    )
    db.add(med)
    log_audit(db, "medicine", med.id, user.sub, user.role.value, "MEDICINE_CREATED", {"patientId": pat.id})
    db.commit()
    db.refresh(med)
    return {"medicine": _medicine_out(med)}


@router.get("/medicines/adherence")
def get_medicine_adherence(
    patientId: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, patientId, required_permission="can_view_medicines")
    logs = (
        db.query(MedicineDoseLog)
        .filter(MedicineDoseLog.patient_id == pat.id)
        .order_by(MedicineDoseLog.scheduled_date.desc(), MedicineDoseLog.acted_at.desc())
        .limit(limit)
        .all()
    )
    counts = {"Taken": 0, "Skipped": 0, "Snoozed": 0, "Missed": 0, "Pending": 0, "Upcoming": 0}
    for item in logs:
        counts[item.status] = counts.get(item.status, 0) + 1
    completed_denominator = counts["Taken"] + counts["Skipped"] + counts["Missed"]
    adherence_pct = round((counts["Taken"] / completed_denominator) * 100, 1) if completed_denominator else 100.0
    return {
        "patientId": pat.id,
        "summary": {
            "totalLogged": len(logs),
            "taken": counts["Taken"],
            "skipped": counts["Skipped"],
            "snoozed": counts["Snoozed"],
            "missed": counts["Missed"],
            "adherencePercent": adherence_pct,
        },
        "logs": [_dose_out(log) for log in logs],
    }


@router.get("/medicines/{medicine_id}")
def get_medicine(
    medicine_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_view_medicines")
    return {"medicine": _medicine_out(med)}


@router.put("/medicines/{medicine_id}")
def update_medicine(
    medicine_id: str,
    payload: MedicineUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_manage_medicines")

    updates = payload.model_dump(exclude_unset=True)
    field_map = {
        "name": "name",
        "category": "category",
        "dosage": "dosage",
        "type": "medicine_type",
        "frequency": "frequency",
        "timings": "scheduled_timings",
        "startDate": "start_date",
        "endDate": "end_date",
        "foodInstruction": "food_instruction",
        "instructions": "notes",
        "prescriptionDocumentId": "prescription_document_id",
        "prescriptionAttachment": "prescription_attachment",
        "photoUri": "photo_uri",
    }
    for k, col in field_map.items():
        if k in updates and updates[k] is not None:
            val = updates[k].strip() if isinstance(updates[k], str) else updates[k]
            setattr(med, col, val)
    if "pillsRemaining" in updates:
        med.pills_remaining = updates["pillsRemaining"]
    if "refillThreshold" in updates and updates["refillThreshold"] is not None:
        med.refill_threshold = updates["refillThreshold"]

    log_audit(db, "medicine", med.id, user.sub, user.role.value, "MEDICINE_UPDATED", {"fields": list(updates.keys())})
    db.commit()
    db.refresh(med)
    return {"medicine": _medicine_out(med)}


@router.post("/medicines/{medicine_id}/refill")
def refill_medicine(
    medicine_id: str,
    payload: MedicineRefillRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_manage_medicines")

    if payload.setCount is not None:
        med.pills_remaining = payload.setCount
    elif payload.addCount is not None:
        med.pills_remaining = (med.pills_remaining or 0) + payload.addCount
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide addCount or setCount to refill stock.",
        )

    log_audit(
        db,
        "medicine",
        med.id,
        user.sub,
        user.role.value,
        "MEDICINE_REFILLED",
        {"pillsRemaining": med.pills_remaining},
    )
    db.commit()
    db.refresh(med)
    return {"medicine": _medicine_out(med)}


@router.post("/medicines/{medicine_id}/discontinue")
def discontinue_medicine(
    medicine_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_manage_medicines")
    med.status = "Discontinued"
    med.discontinued_at = datetime.now(timezone.utc)
    log_audit(db, "medicine", med.id, user.sub, user.role.value, "MEDICINE_DISCONTINUED", {})
    db.commit()
    db.refresh(med)
    return {"medicine": _medicine_out(med)}


@router.delete("/medicines/{medicine_id}")
def delete_medicine(
    medicine_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_manage_medicines")
    med.deleted_at = datetime.now(timezone.utc)
    med.status = "Discontinued"
    log_audit(db, "medicine", med.id, user.sub, user.role.value, "MEDICINE_DELETED", {})
    db.commit()
    return {"ok": True}


@router.get("/medicines/{medicine_id}/doses")
def list_medicine_doses(
    medicine_id: str,
    limit: int = Query(default=60, ge=1, le=200),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_view_medicines")
    rows = (
        db.query(MedicineDoseLog)
        .filter(MedicineDoseLog.medicine_id == medicine_id)
        .order_by(MedicineDoseLog.scheduled_date.desc(), MedicineDoseLog.scheduled_time.asc())
        .limit(limit)
        .all()
    )
    return {"doses": [_dose_out(r) for r in rows]}


@router.post("/medicines/{medicine_id}/doses", status_code=status.HTTP_201_CREATED)
def log_medicine_dose(
    medicine_id: str,
    payload: DoseLogCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    med = db.get(Medicine, medicine_id)
    if not med or med.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    resolve_patient_access(db, user, med.patient_id, required_permission="can_manage_medicines")

    scheduled_date = payload.date.strip()
    scheduled_time = payload.scheduledTime.strip()
    existing = (
        db.query(MedicineDoseLog)
        .filter(
            MedicineDoseLog.medicine_id == medicine_id,
            MedicineDoseLog.scheduled_date == scheduled_date,
            MedicineDoseLog.scheduled_time == scheduled_time,
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    snooze_until = (now + timedelta(minutes=payload.snoozeMinutes or 15)) if payload.status == "Snoozed" else None
    prev_status = existing.status if existing else None

    if existing:
        existing.status = payload.status
        existing.acted_at = now
        existing.snooze_until = snooze_until
        existing.notes = payload.notes
        row = existing
    else:
        row = MedicineDoseLog(
            id=create_id("dose"),
            medicine_id=medicine_id,
            patient_id=med.patient_id,
            scheduled_date=scheduled_date,
            scheduled_time=scheduled_time,
            status=payload.status,
            acted_at=now,
            snooze_until=snooze_until,
            notes=payload.notes,
        )
        db.add(row)

    # Decrement tracked pill stock once when a dose transitions into Taken.
    if payload.status == "Taken" and prev_status != "Taken" and med.pills_remaining is not None:
        med.pills_remaining = max(0, med.pills_remaining - 1)

    log_audit(
        db,
        "medicine_dose",
        row.id,
        user.sub,
        user.role.value,
        "DOSE_LOGGED",
        {"status": row.status, "pillsRemaining": med.pills_remaining},
    )
    db.commit()
    db.refresh(row)
    db.refresh(med)
    return {"dose": _dose_out(row), "medicine": _medicine_out(med)}


# ---------------------------------------------------------------------------
# Medical Documents
# ---------------------------------------------------------------------------


@router.get("/medical-documents")
def list_medical_documents(
    patientId: Optional[str] = Query(default=None),
    category: str = Query(default=""),
    q: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, patientId, required_permission="can_view_records")
    query = db.query(MedicalDocument).filter(
        MedicalDocument.patient_id == pat.id,
        MedicalDocument.deleted_at.is_(None),
    )
    if category.strip() and category.strip().lower() != "all":
        query = query.filter(MedicalDocument.category == category.strip())
    if q.strip():
        pat_str = f"%{q.strip()}%"
        query = query.filter(
            MedicalDocument.title.ilike(pat_str)
            | MedicalDocument.file_name.ilike(pat_str)
            | MedicalDocument.hospital_or_doctor.ilike(pat_str)
        )
    total = query.count()
    rows = query.order_by(MedicalDocument.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "documents": [_document_out(d) for d in rows],
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.post("/medical-documents", status_code=status.HTTP_201_CREATED)
def create_medical_document_metadata(
    payload: MedicalDocumentCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, payload.patientId, required_permission="can_view_records")
    doc = MedicalDocument(
        id=create_id("docu"),
        patient_id=pat.id,
        appointment_id=payload.appointmentId,
        hospital_id=payload.hospitalId,
        uploaded_by_user_id=user.sub,
        title=payload.title.strip(),
        category=payload.category.strip(),
        document_date=payload.documentDate or datetime.now(timezone.utc).date().isoformat(),
        hospital_or_doctor=payload.hospitalOrDoctor,
        notes=payload.notes,
        file_name=payload.fileName.strip(),
        mime_type=payload.mimeType.strip(),
        size_bytes=payload.sizeBytes,
        file_uri=payload.fileUri,
    )
    db.add(doc)
    log_audit(db, "medical_document", doc.id, user.sub, user.role.value, "DOCUMENT_REGISTERED", {"patientId": pat.id})
    db.commit()
    db.refresh(doc)
    return {"document": _document_out(doc)}


@router.post("/medical-documents/upload", status_code=status.HTTP_201_CREATED)
async def upload_medical_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    category: str = Form(default="Other Documents"),
    patientId: Optional[str] = Form(default=None),
    documentDate: Optional[str] = Form(default=None),
    hospitalOrDoctor: Optional[str] = Form(default=None),
    notes: Optional[str] = Form(default=None),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat = resolve_patient_access(db, user, patientId, required_permission="can_view_records")
    raw_name = Path(file.filename or "record.pdf").name
    ext = Path(raw_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file extension '{ext}'. Allowed: {sorted(ALLOWED_UPLOAD_EXTENSIONS)}",
        )
    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds maximum allowed size ({settings.max_upload_bytes} bytes).",
        )
    _validate_upload_content(ext, content)

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(raw_name).stem)[:48] or "record"
    storage_key = f"{pat.id}_{secrets.token_hex(6)}_{safe_stem}{ext}"
    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)
    target_path = upload_root / storage_key
    target_path.write_bytes(encrypt_bytes(content))

    doc = MedicalDocument(
        id=create_id("docu"),
        patient_id=pat.id,
        uploaded_by_user_id=user.sub,
        title=title.strip(),
        category=category.strip(),
        document_date=documentDate or datetime.now(timezone.utc).date().isoformat(),
        hospital_or_doctor=hospitalOrDoctor,
        notes=notes,
        file_name=raw_name,
        mime_type=file.content_type or "application/octet-stream",
        size_bytes=len(content),
        storage_key=storage_key,
    )
    db.add(doc)
    log_audit(db, "medical_document", doc.id, user.sub, user.role.value, "DOCUMENT_UPLOADED", {"sizeBytes": len(content)})
    db.commit()
    db.refresh(doc)
    return {"document": _document_out(doc)}


@router.get("/medical-documents/{doc_id}/download")
def download_medical_document(
    doc_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    doc = db.get(MedicalDocument, doc_id)
    if not doc or doc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    subject=resolve_patient_access(db, user, doc.patient_id, required_permission="can_view_records")
    if not doc.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No binary artifact stored on server.")
    path = Path(settings.upload_dir) / Path(doc.storage_key).name
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    try:
        plaintext = decrypt_bytes(path.read_bytes())
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to decrypt stored document.",
        ) from exc
    from app.services.privacy import record
    record(db,subject.user_id or user.sub,user.sub,"DOWNLOAD","medical_document",user.role.value,{"document":doc.id})
    db.commit()
    safe_name = _sanitize_download_filename(doc.file_name)
    return Response(
        content=plaintext,
        media_type=doc.mime_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.delete("/medical-documents/{doc_id}")
def delete_medical_document(
    doc_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    doc = db.get(MedicalDocument, doc_id)
    if not doc or doc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    resolve_patient_access(db, user, doc.patient_id, required_permission="can_view_records")
    doc.deleted_at = datetime.now(timezone.utc)
    log_audit(db, "medical_document", doc.id, user.sub, user.role.value, "DOCUMENT_DELETED", {})
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Family Hub & Explicit Care Permissions
# ---------------------------------------------------------------------------


def _visible_family(db: Session, subject: str, own: str, rows: list[FamilyAccessPermission]) -> list[FamilyAccessPermission]:
    from app.services.privacy import guardian_matches, live_authorities, restricted
    if not restricted():
        return rows
    proofs = live_authorities(db, subject, "guardian")
    return [
        row for row in rows if row.patient_id == own or (
            row.caregiver_user_id == subject and row.invitation_status == "Active"
            and guardian_matches(proofs, row.member_name or "", row.date_of_birth or "")
        )
    ]


@router.get("/family/members")
def list_family_members(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    own_patient_id = user.linked_patient_id or user.sub
    rows = (
        db.query(FamilyAccessPermission)
        .filter(
            (FamilyAccessPermission.granted_by_user_id == user.sub)
            | (FamilyAccessPermission.patient_id == own_patient_id)
            | (FamilyAccessPermission.caregiver_user_id == user.sub)
        )
        .order_by(FamilyAccessPermission.created_at.asc())
        .all()
    )
    return {"members": [_family_perm_out(r) for r in _visible_family(db,user.sub,own_patient_id,rows)]}


@router.post("/family/members", status_code=status.HTTP_201_CREATED)
def add_family_member(
    payload: FamilyMemberCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    own_patient_id = user.linked_patient_id or user.sub
    family_group_id = f"fam_{own_patient_id}"

    from app.services.privacy import adult, require_guardian, restricted
    if restricted():
        if not payload.dateOfBirth:
            raise HTTPException(403,"Verified date of birth required")
        if adult(Patient(date_of_birth=payload.dateOfBirth)):
            raise HTTPException(403,"Adult dependents require verified delegated access")
        require_guardian(db,user.sub,payload.memberName,payload.dateOfBirth)
    # Contact information is not proof that another account granted access.
    # Create an isolated dependent until verified invitations are supported.
    member_patient_id = create_id("pat")
    if not db.get(Patient, member_patient_id):
        db.add(
            Patient(
                id=member_patient_id,
                user_id=None,
                full_name=payload.memberName.strip(),
                date_of_birth=payload.dateOfBirth,
                phone=(payload.phone or "").strip(),
                email=payload.email.strip().lower() if payload.email else None,
                blood_group=payload.bloodGroup,
                emergency_contact_phone=payload.emergencyContact,
            )
        )
        db.flush()

    if payload.caregiverUserId and payload.caregiverUserId != user.sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Linking another caregiver requires an accepted invitation.",
        )

    perm = FamilyAccessPermission(
        id=create_id("fperm"),
        family_group_id=family_group_id,
        patient_id=member_patient_id,
        caregiver_user_id=user.sub,
        member_name=payload.memberName.strip(),
        relationship=payload.relationship.strip(),
        phone=(payload.phone or "").strip(),
        email=payload.email.strip().lower() if payload.email else None,
        date_of_birth=payload.dateOfBirth,
        blood_group=payload.bloodGroup,
        emergency_contact=payload.emergencyContact,
        role_label=payload.roleLabel,
        invitation_status="Active",
        can_view_profile=payload.canViewProfile,
        can_view_medicines=payload.canViewMedicines,
        can_manage_medicines=payload.canManageMedicines,
        can_view_records=payload.canViewRecords,
        can_manage_appointments=payload.canManageAppointments,
        can_receive_missed_dose_alerts=payload.canReceiveMissedDoseAlerts,
        granted_by_user_id=user.sub,
    )
    db.add(perm)
    log_audit(db, "family_permission", perm.id, user.sub, user.role.value, "FAMILY_MEMBER_ADDED", {"patientId": member_patient_id})
    db.commit()
    db.refresh(perm)
    return {"member": _family_perm_out(perm)}


@router.put("/family/members/{permission_id}")
@router.put("/family/permissions/{permission_id}")
def update_family_member_or_permissions(
    permission_id: str,
    payload: FamilyPermissionUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    perm = db.get(FamilyAccessPermission, permission_id)
    if not perm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member permission not found.")
    own_patient_id = user.linked_patient_id or user.sub
    if perm.granted_by_user_id != user.sub and perm.patient_id != own_patient_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot edit another user's family permissions.")

    updates = payload.model_dump(exclude_unset=True)
    from app.services.privacy import restricted
    if restricted():
        if not _visible_family(db,user.sub,own_patient_id,[perm]):
            raise HTTPException(403, "Verified authority required")
        if any(k in updates for k in ("memberName","dateOfBirth","invitationStatus")):
            raise HTTPException(403, "Identity and invitation changes require review")
    field_map = {
        "memberName": "member_name",
        "relationship": "relationship",
        "phone": "phone",
        "email": "email",
        "dateOfBirth": "date_of_birth",
        "bloodGroup": "blood_group",
        "emergencyContact": "emergency_contact",
        "roleLabel": "role_label",
        "invitationStatus": "invitation_status",
        "canViewProfile": "can_view_profile",
        "canViewMedicines": "can_view_medicines",
        "canManageMedicines": "can_manage_medicines",
        "canViewRecords": "can_view_records",
        "canManageAppointments": "can_manage_appointments",
        "canReceiveMissedDoseAlerts": "can_receive_missed_dose_alerts",
    }
    for k, col in field_map.items():
        if k in updates and updates[k] is not None:
            setattr(perm, col, updates[k])

    log_audit(db, "family_permission", perm.id, user.sub, user.role.value, "FAMILY_PERMISSION_UPDATED", {"fields": list(updates.keys())})
    db.commit()
    db.refresh(perm)
    return {"member": _family_perm_out(perm)}


@router.delete("/family/members/{permission_id}")
def remove_family_member(
    permission_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    perm = db.get(FamilyAccessPermission, permission_id)
    if not perm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member not found.")
    own_patient_id = user.linked_patient_id or user.sub
    if perm.granted_by_user_id != user.sub and perm.patient_id != own_patient_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot remove another user's family member.")
    db.delete(perm)
    log_audit(db, "family_permission", permission_id, user.sub, user.role.value, "FAMILY_MEMBER_REMOVED", {})
    db.commit()
    return {"ok": True}


@router.get("/family/alerts")
def get_family_health_alerts(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    own_patient_id = user.linked_patient_id or user.sub
    authorized_perms = (
        db.query(FamilyAccessPermission)
        .filter(
            FamilyAccessPermission.invitation_status == "Active",
            FamilyAccessPermission.can_receive_missed_dose_alerts.is_(True),
            (
                (FamilyAccessPermission.caregiver_user_id == user.sub)
            ),
        )
        .all()
    )
    authorized_perms = _visible_family(db,user.sub,own_patient_id,authorized_perms)
    allowed_patient_ids = {own_patient_id} | {p.patient_id for p in authorized_perms}
    dose_alerts = (
        db.query(MedicineDoseLog)
        .filter(
            MedicineDoseLog.patient_id.in_(allowed_patient_ids),
            MedicineDoseLog.status.in_(["Missed", "Skipped"]),
        )
        .order_by(MedicineDoseLog.acted_at.desc())
        .limit(50)
        .all()
    )
    return {
        "alerts": [_dose_out(a) for a in dose_alerts],
        "authorizedPatientIds": sorted(allowed_patient_ids),
    }


# ---------------------------------------------------------------------------
# Notification Preferences
# ---------------------------------------------------------------------------


@router.get("/notifications/preferences")
def get_notification_preferences(
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.get(NotificationPreference, user.sub)
    if not pref:
        pref = NotificationPreference(user_id=user.sub)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {"preferences": _prefs_out(pref, user.sub)}


@router.put("/notifications/preferences")
def update_notification_preferences(
    payload: NotificationPreferencesUpdate,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.get(NotificationPreference, user.sub)
    if not pref:
        pref = NotificationPreference(user_id=user.sub)
        db.add(pref)

    updates = payload.model_dump(exclude_unset=True)
    field_map = {
        "soundEnabled": "sound_enabled",
        "tone": "tone",
        "vibrationEnabled": "vibration_enabled",
        "vibrationPattern": "vibration_pattern",
        "snoozeMinutes": "snooze_minutes",
        "missedDoseAlerts": "missed_dose_alerts",
        "appointmentReminders": "appointment_reminders",
        "emergencyAlerts": "emergency_alerts",
        "quietHoursStart": "quiet_hours_start",
        "quietHoursEnd": "quiet_hours_end",
    }
    for k, col in field_map.items():
        if k in updates and updates[k] is not None:
            setattr(pref, col, updates[k])

    db.commit()
    db.refresh(pref)
    return {"preferences": _prefs_out(pref, user.sub)}
