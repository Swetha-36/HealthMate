"""Blood availability & nearby hospital/blood-bank search, inventory, donors, and requests."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.db.spatial import haversine_km, to_wkt_point
from app.models.domain import Notification
from app.models.ecosystem import BloodBank, BloodDonor, BloodInventory, BloodRequest, BloodRequestResponse
from app.models.privacy import Consent
from app.services.privacy import notice_id
from app.services.serializers import create_id, log_audit

router = APIRouter(prefix="/blood", tags=["Blood Availability & Blood Banks"])

BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
BLOOD_COMPONENTS = ["Whole Blood", "Packed Red Blood Cells", "Platelets", "Plasma"]


class BloodBankRegister(BaseModel):
    name: str = Field(min_length=2, max_length=191)
    licenseNumber: str = Field(min_length=3, max_length=120)
    licenseDocumentUri: Optional[str] = None
    address: str = Field(min_length=4)
    city: str = Field(min_length=2, max_length=120)
    area: Optional[str] = ""
    phone: str = Field(min_length=5, max_length=40)
    operatingHours: str = "Open 24 Hours"
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    hospitalId: Optional[str] = None


class InventoryItemUpdate(BaseModel):
    bloodGroup: str
    component: str
    unitsAvailable: int = Field(ge=0, le=10000)
    availabilityStatus: str = "ConfirmedAvailable"


class BloodRequestCreate(BaseModel):
    patientName: str = Field(min_length=2, max_length=150)
    bloodGroup: str
    component: str
    quantityUnits: int = Field(ge=1, le=20)
    hospitalName: str = Field(min_length=2, max_length=191)
    locationText: str = Field(min_length=2)
    urgency: str = "Urgent"
    contactPhone: str = Field(min_length=5, max_length=40)
    targetBloodBankId: Optional[str] = None


class BloodRequestStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = None


class BloodDonorRegister(BaseModel):
    displayName: Optional[str] = None
    bloodGroup: str
    city: str = Field(min_length=2, max_length=120)
    approximateArea: str = Field(min_length=2, max_length=120)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    available: bool = True
    hideExactAddress: bool = True
    allowDirectRequests: bool = True


def _effective_status(item: BloodInventory) -> str:
    if item.units_available <= 0:
        return "Unavailable"
    verified_at = item.last_verified_at
    if verified_at.tzinfo is None:
        verified_at = verified_at.replace(tzinfo=timezone.utc)
    age_hours = (datetime.now(timezone.utc) - verified_at).total_seconds() / 3600.0
    if age_hours > 24 and item.availability_status == "ConfirmedAvailable":
        return "Outdated"
    return item.availability_status


def _inventory(db: Session, banks: list[BloodBank]) -> dict[str, list[BloodInventory]]:
    items: dict[str, list[BloodInventory]] = {bb.id: [] for bb in banks}
    for item in db.query(BloodInventory).filter(BloodInventory.blood_bank_id.in_(items.keys())).all():
        items[item.blood_bank_id].append(item)
    return items


def _blood_bank_out(
    db: Session,
    bb: BloodBank,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    inv_rows: list[BloodInventory] | None = None,
) -> dict:
    if inv_rows is None:
        inv_rows = _inventory(db, [bb])[bb.id]
    dist_km = (
        haversine_km(lat, lng, bb.latitude, bb.longitude) if lat is not None and lng is not None else None
    )
    return {
        "id": bb.id,
        "hospitalId": bb.hospital_id,
        "name": bb.name,
        "licenseNumber": bb.license_number,
        "verificationStatus": bb.verification_status,
        "verified": bb.verification_status == "Verified",
        "address": bb.address,
        "city": bb.city,
        "area": bb.area or "",
        "phone": bb.phone,
        "operatingHours": bb.operating_hours,
        "coordinates": {"latitude": bb.latitude, "longitude": bb.longitude},
        "distanceKm": dist_km,
        "inventory": [
            {
                "id": inv.id,
                "bloodGroup": inv.blood_group,
                "component": inv.component,
                "unitsAvailable": inv.units_available,
                "availabilityStatus": _effective_status(inv),
                "lastVerifiedAt": inv.last_verified_at.isoformat(),
            }
            for inv in inv_rows
        ],
    }


def _blood_req_out(req: BloodRequest) -> dict:
    return {
        "id": req.id,
        "requestCode": req.request_code,
        "patientName": req.patient_name,
        "bloodGroup": req.blood_group,
        "component": req.component,
        "quantityUnits": req.quantity_units,
        "hospitalName": req.hospital_name,
        "locationText": req.location_text,
        "urgency": req.urgency,
        "contactPhone": req.contact_phone,
        "targetBloodBankId": req.target_blood_bank_id,
        "status": req.status,
        "facilityResponseNote": req.facility_response_note,
        "createdAt": req.created_at.isoformat(),
        "updatedAt": req.updated_at.isoformat(),
    }


@router.get("/search")
def search_nearby_blood(
    bloodGroup: str = Query(default=""),
    component: str = Query(default=""),
    q: str = Query(default=""),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    radiusKm: Optional[float] = Query(default=25.0, gt=0, le=500),
    requiredUnits: int = Query(default=1, ge=1, le=50),
    db: Session = Depends(get_db),
):
    banks = db.query(BloodBank).filter(BloodBank.verification_status == "Verified").all()
    inventory = _inventory(db, banks)
    bg = bloodGroup.strip().upper()
    comp_low = component.strip().lower()
    q_low = q.strip().lower()

    results = []
    for bb in banks:
        out = _blood_bank_out(db, bb, lat, lng, inventory[bb.id])
        if radiusKm and out["distanceKm"] is not None and out["distanceKm"] > radiusKm:
            continue
        if q_low and q_low not in f"{bb.name} {bb.address} {bb.city} {bb.area or ''}".lower():
            continue

        matched_items = []
        for item in out["inventory"]:
            if bg and item["bloodGroup"].upper() != bg:
                continue
            if comp_low and comp_low != "all" and comp_low not in item["component"].lower():
                continue
            matched_items.append(item)

        if (bg or comp_low) and not matched_items:
            continue

        best_rank = 3
        best_status = "RequiresConfirmation"
        for item in matched_items or out["inventory"]:
            st = item["availabilityStatus"]
            if st == "ConfirmedAvailable" and item["unitsAvailable"] >= requiredUnits:
                best_rank = 0
                best_status = st
                break
            if st == "RequiresConfirmation" and best_rank > 1:
                best_rank = 1
                best_status = st
            elif st == "Outdated" and best_rank > 2:
                best_rank = 2
                best_status = st

        out["matchedInventory"] = matched_items
        out["primaryAvailabilityStatus"] = best_status
        out["_rank"] = best_rank
        results.append(out)

    results.sort(
        key=lambda r: (
            r["_rank"],
            not r["verified"],
            r["distanceKm"] if r["distanceKm"] is not None else 99999,
        )
    )
    for r in results:
        r.pop("_rank", None)
    return {
        "facilities": results,
        "bloodGroups": BLOOD_GROUPS,
        "components": BLOOD_COMPONENTS,
        "clinicalNotice": "All blood availability and cross-match compatibility must be confirmed by an authorized blood bank before transfusion.",
    }


@router.get("/banks")
def list_blood_banks(
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    db: Session = Depends(get_db),
):
    banks = db.query(BloodBank).filter(BloodBank.verification_status == "Verified").all()
    inventory = _inventory(db, banks)
    return {"bloodBanks": [_blood_bank_out(db, bb, lat, lng, inventory[bb.id]) for bb in banks]}


@router.post("/banks", status_code=status.HTTP_201_CREATED)
def register_blood_bank(
    payload: BloodBankRegister,
    user: AuthPrincipal = Depends(
        require_roles(
            UserRole.BLOOD_BANK_STAFF,
            UserRole.HOSPITAL_ADMIN,
            UserRole.SUPER_ADMIN,
            UserRole.VERIFICATION_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    bb = BloodBank(
        id=create_id("bb"),
        staff_user_id=user.sub,
        hospital_id=payload.hospitalId,
        name=payload.name.strip(),
        license_number=payload.licenseNumber.strip(),
        license_document_uri=payload.licenseDocumentUri,
        verification_status="Pending",
        address=payload.address.strip(),
        city=payload.city.strip(),
        area=(payload.area or "").strip(),
        phone=payload.phone.strip(),
        operating_hours=payload.operatingHours.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=to_wkt_point(payload.latitude, payload.longitude),
    )
    db.add(bb)
    log_audit(
        db,
        "blood_bank",
        bb.id,
        user.sub,
        user.role.value,
        "BLOOD_BANK_REGISTERED",
        {"license": bb.license_number},
    )
    db.commit()
    db.refresh(bb)
    return {"bloodBank": _blood_bank_out(db, bb)}


@router.put("/banks/{blood_bank_id}/inventory")
def update_blood_inventory(
    blood_bank_id: str,
    payload: InventoryItemUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.BLOOD_BANK_STAFF, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    bb = db.get(BloodBank, blood_bank_id)
    if not bb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blood bank not found.")
    if user.role == UserRole.HOSPITAL_ADMIN and bb.hospital_id != user.linked_hospital_id:
        raise HTTPException(403, "Bank outside hospital")
    if user.role == UserRole.BLOOD_BANK_STAFF and user.linked_blood_bank_id != blood_bank_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for another blood bank.")
    if bb.verification_status != "Verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified blood banks may publish live inventory.",
        )

    bg = payload.bloodGroup.strip().upper()
    if bg not in BLOOD_GROUPS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported blood group.")
    if payload.component not in BLOOD_COMPONENTS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported blood component.")

    inv = (
        db.query(BloodInventory)
        .filter(
            BloodInventory.blood_bank_id == blood_bank_id,
            BloodInventory.blood_group == bg,
            BloodInventory.component == payload.component,
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    eff_status = "Unavailable" if payload.unitsAvailable == 0 else payload.availabilityStatus
    if inv:
        inv.units_available = payload.unitsAvailable
        inv.availability_status = eff_status
        inv.last_verified_at = now
        inv.updated_by_user_id = user.sub
    else:
        inv = BloodInventory(
            id=create_id("binv"),
            blood_bank_id=blood_bank_id,
            blood_group=bg,
            component=payload.component,
            units_available=payload.unitsAvailable,
            availability_status=eff_status,
            last_verified_at=now,
            updated_by_user_id=user.sub,
        )
        db.add(inv)
    log_audit(
        db,
        "blood_inventory",
        blood_bank_id,
        user.sub,
        user.role.value,
        "INVENTORY_UPDATED",
        {"bloodGroup": bg, "component": payload.component, "units": payload.unitsAvailable},
    )
    db.commit()
    return {"bloodBank": _blood_bank_out(db, bb)}


@router.get("/requests")
def list_blood_requests(
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(BloodRequest)
    if user.role == UserRole.PATIENT:
        query = query.filter(BloodRequest.requester_user_id == user.sub)
    elif user.role == UserRole.BLOOD_BANK_STAFF and user.linked_blood_bank_id:
        query = query.filter((BloodRequest.target_blood_bank_id == user.linked_blood_bank_id))
    elif user.role == UserRole.HOSPITAL_ADMIN:
        query = query.join(BloodBank, BloodBank.id == BloodRequest.target_blood_bank_id).filter(
            BloodBank.hospital_id == user.linked_hospital_id
        )
    elif user.role not in (UserRole.SUPER_ADMIN, UserRole.OPERATIONS_ADMIN):
        raise HTTPException(403, "No blood request scope")
    return {"requests": [_blood_req_out(r) for r in query.order_by(BloodRequest.created_at.desc()).all()]}


@router.post("/requests", status_code=status.HTTP_201_CREATED)
def create_blood_request(
    payload: BloodRequestCreate,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bg = payload.bloodGroup.strip().upper()
    if bg not in BLOOD_GROUPS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid blood group.")
    if user.role != UserRole.PATIENT:
        raise HTTPException(403, "Patient account required")
    if payload.targetBloodBankId:
        bank = db.get(BloodBank, payload.targetBloodBankId)
        if not bank or bank.verification_status != "Verified":
            raise HTTPException(409, "Blood bank unavailable")
    rid = create_id("breq")
    code = f"BLD-{datetime.now(timezone.utc).strftime('%y%m')}-{rid[-4:].upper()}"
    req = BloodRequest(
        id=rid,
        request_code=code,
        requester_user_id=user.sub,
        patient_name=payload.patientName.strip(),
        blood_group=bg,
        component=payload.component.strip(),
        quantity_units=payload.quantityUnits,
        hospital_name=payload.hospitalName.strip(),
        location_text=payload.locationText.strip(),
        urgency=payload.urgency.strip(),
        contact_phone=payload.contactPhone.strip(),
        target_blood_bank_id=payload.targetBloodBankId,
        status="Pending",
    )
    db.add(req)
    db.add(
        Notification(
            id=create_id("ntf"),
            user_id=user.sub,
            category="BLOOD_REQUEST",
            title=f"Blood Request Submitted ({bg})",
            body=f"Request {code} for {payload.quantityUnits} unit(s) of {payload.component} is Pending review.",
            related_id=rid,
        )
    )
    log_audit(db, "blood_request", rid, user.sub, user.role.value, "BLOOD_REQUEST_CREATED", {})
    db.commit()
    db.refresh(req)
    return {"request": _blood_req_out(req)}


@router.patch("/requests/{request_id}/status")
def update_blood_request_status(
    request_id: str,
    payload: BloodRequestStatusUpdate,
    user: AuthPrincipal = Depends(
        require_roles(
            UserRole.PATIENT,
            UserRole.BLOOD_BANK_STAFF,
            UserRole.HOSPITAL_ADMIN,
            UserRole.SUPER_ADMIN,
            UserRole.OPERATIONS_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    req = db.get(BloodRequest, request_id)
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blood request not found.")
    if user.role == UserRole.PATIENT and (req.requester_user_id != user.sub or payload.status != "Cancelled"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Patients may only cancel their own requests."
        )
    if user.role in (UserRole.BLOOD_BANK_STAFF, UserRole.HOSPITAL_ADMIN):
        bank = db.get(BloodBank, req.target_blood_bank_id) if req.target_blood_bank_id else None
        if (
            not bank
            or bank.verification_status != "Verified"
            or (user.role == UserRole.BLOOD_BANK_STAFF and bank.id != user.linked_blood_bank_id)
            or (user.role == UserRole.HOSPITAL_ADMIN and bank.hospital_id != user.linked_hospital_id)
        ):
            raise HTTPException(403, "Request outside assigned bank")
    req.status = payload.status
    if payload.note:
        req.facility_response_note = payload.note.strip()
    db.add(
        BloodRequestResponse(
            id=create_id("brsp"),
            blood_request_id=req.id,
            responder_type=user.role.value,
            responder_id=user.sub,
            decision=payload.status,
            note=payload.note,
        )
    )
    db.add(
        Notification(
            id=create_id("ntf"),
            user_id=req.requester_user_id,
            category="BLOOD_REQUEST",
            title=f"Blood Request {req.request_code}: {payload.status}",
            body=payload.note or f"Your {req.blood_group} blood request status changed to {payload.status}.",
            related_id=req.id,
        )
    )
    db.commit()
    db.refresh(req)
    return {"request": _blood_req_out(req)}


@router.get("/donors")
def list_public_donors(
    user:AuthPrincipal=Depends(require_roles(UserRole.PATIENT)),
    bloodGroup: str = Query(default=""),
    city: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(BloodDonor)
        .join(Consent,Consent.subject==BloodDonor.user_id)
        .filter(Consent.purpose=="donor_directory",Consent.notice==notice_id("donor_directory"),Consent.granted.is_(True),
                BloodDonor.available.is_(True), BloodDonor.allow_direct_requests.is_(True))
        .order_by(BloodDonor.id).limit(100)
        .all()
    )
    bg = bloodGroup.strip().upper()
    city_low = city.strip().lower()
    out = []
    from app.models.domain import Patient
    from app.services.privacy import adult_verified, restricted
    if rows and restricted():
        patients = db.query(Patient).filter(Patient.user_id.in_([d.user_id for d in rows]))
        verified = {p.user_id for p in patients if p.user_id and adult_verified(db,p.user_id,p)}
        rows = [d for d in rows if d.user_id in verified]
    for d in rows:
        if bg and d.blood_group.upper() != bg:
            continue
        if city_low and city_low not in d.city.lower():
            continue
        # Never expose exact private residential addresses
        out.append(
            {
                "id": d.id,
                "displayName":"Volunteer donor",
                "bloodGroup": d.blood_group,
                "city": d.city,

                "available": d.available,

            }
        )
    return {
        "donors": out,
        "medicalNotice": "Donor eligibility must be assessed by authorized medical professionals prior to donation.",
    }


@router.post("/donors", status_code=status.HTTP_201_CREATED)
def register_or_update_donor(
    payload: BloodDonorRegister,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    bg = payload.bloodGroup.strip().upper()
    if bg not in BLOOD_GROUPS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid blood group.")
    existing = db.query(BloodDonor).filter(BloodDonor.user_id == user.sub).first()
    if existing:
        existing.display_name = (payload.displayName or user.full_name).strip()
        existing.blood_group = bg
        existing.city = payload.city.strip()
        existing.approximate_area = payload.approximateArea.strip()
        existing.latitude = payload.latitude
        existing.longitude = payload.longitude
        existing.available = payload.available
        existing.hide_exact_address = payload.hideExactAddress
        existing.allow_direct_requests = payload.allowDirectRequests
        db.commit()
        db.refresh(existing)
        donor = existing
    else:
        donor = BloodDonor(
            id=create_id("dnr"),
            user_id=user.sub,
            display_name=(payload.displayName or user.full_name).strip(),
            blood_group=bg,
            city=payload.city.strip(),
            approximate_area=payload.approximateArea.strip(),
            latitude=payload.latitude,
            longitude=payload.longitude,
            available=payload.available,
            hide_exact_address=payload.hideExactAddress,
            allow_direct_requests=payload.allowDirectRequests,
            eligibility_status="PendingAssessment",
        )
        db.add(donor)
        db.commit()
        db.refresh(donor)
    return {
        "donor": {
            "id": donor.id,
            "displayName": donor.display_name,
            "bloodGroup": donor.blood_group,
            "city": donor.city,
            "approximateArea": donor.approximate_area,
            "available": donor.available,
            "hideExactAddress": donor.hide_exact_address,
            "allowDirectRequests": donor.allow_direct_requests,
            "eligibilityStatus": donor.eligibility_status,
            "donationCount": donor.donation_count,
        }
    }
