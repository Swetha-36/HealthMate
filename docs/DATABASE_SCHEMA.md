# HealthMate / MediConnect — Database Schema & Planned Extensions (Phase 1)

**Engine & ORM:** PostgreSQL 16 + PostGIS 3.4 (`GeoAlchemy2`), SQLAlchemy 2.x, Alembic (`backend/alembic/versions/`).  
**Existing Migration:** `0001_initial_postgis` (`CREATE EXTENSION IF NOT EXISTS postgis` on PostgreSQL + `Base.metadata.create_all`).

---

## 1. Existing Implemented Tables (`backend/app/models/domain.py` — 18 Tables)

| Table | Primary Key | Key Foreign Keys & Relations | Important Constraints & Indexes | Notes / Current Gaps |
| --- | --- | --- | --- | --- |
| `users` | `id` (`String`) | Optional logical links (`linked_patient_id`, `linked_doctor_id`, `linked_hospital_id`, `linked_ambulance_id`) | Unique `email`; `role` (`PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN`, `AMBULANCE_STAFF`); `bcrypt` `password_hash` | Lacks `deleted_at`; `linked_doctor_id` not auto-provisioned on `DOCTOR` signup. |
| `patients` | `id` (`String`) | `user_id -> users.id` | Emergency consent flags (`consent_granted`, `include_allergies_and_conditions`, `include_emergency_contact`, `include_instructions`, `emergency_qr_token`) | Lacks `deleted_at`; emergency consent endpoint exists (`PUT /patients/me/emergency-consent`) but frontend doesn't call it yet. |
| `hospitals` | `id` (`String`) | `admin_user_id -> users.id` | Coordinates (`latitude`, `longitude`) + PostGIS `location` (`Geometry(POINT, 4326)`) with `GIST` index | Lacks `deleted_at`. |
| `hospital_photos` | `id` (`String`) | `hospital_id -> hospitals.id` | Cascade delete from `hospitals` | Stores verified/uploaded photo URIs. |
| `hospital_facilities` | `id` (`String`) | `hospital_id -> hospitals.id` | Code, label, availability boolean | Normalized facility matrix per hospital. |
| `hospital_equipment` | `id` (`String`) | `hospital_id -> hospitals.id` | Check constraints enforcing `0 <= available_quantity <= total_quantity` | Operational status tracking (`Operational` / `Maintenance` / `Unavailable`). |
| `hospital_beds` | `id` (`String`) | `hospital_id -> hospitals.id` | Category (`ICU`, `General`, `Emergency`), `total_beds >= 0`, `occupied_beds >= 0`, `occupied_beds <= total_beds`, `available_beds` computed | Row-level `SELECT FOR UPDATE` recommended during concurrent SOS/bed updates on PostgreSQL. |
| `doctors` | `id` (`String`) | `user_id -> users.id` (optional) | Rating, fees (`in_person_fee`, `video_fee`), `emergency_available`, `languages` JSON | Lacks `deleted_at`. |
| `doctor_hospital_assignments` | `id` (`String`) | `doctor_id -> doctors.id`, `hospital_id -> hospitals.id` | `is_primary`, `consultation_timings`, `working_days` JSON | Supports multi-hospital affiliations cleanly. |
| `doctor_availability` | `id` (`String`) | `doctor_id -> doctors.id` (unique 1:1) | `consultation_types`, `slot_template`, `video_slot_template`, `unavailable_dates`, `current_status` | Missing `GET /doctors/{id}/availability` route to expose computed slots to frontend. |
| `appointments` | `id` (`String`) | `patient_id -> patients.id`, `doctor_id -> doctors.id`, `hospital_id -> hospitals.id` | `appointment_date`, `appointment_time`, `consultation_type`, `status`, `payment_mode` | **Critical Gap:** Lacks partial unique index `(doctor_id, appointment_date, appointment_time) WHERE status != 'Cancelled'` for atomic double-booking prevention. |
| `ambulances` | `id` (`String`) | `staff_user_id -> users.id`, `hospital_id -> hospitals.id` | Unique `vehicle_number`, `availability_status`, coordinates + PostGIS `current_location` (`GIST`) | Stores latest vehicle telemetry. |
| `emergency_requests` | `id` (`String`) | `patient_id -> patients.id`, `assigned_hospital_id -> hospitals.id`, `assigned_ambulance_id -> ambulances.id` | Coordinates + PostGIS `location` (`GIST`), `encrypted_medical_payload` (AES-256-GCM), `emergency_qr_token`, `emergency_qr_expires_at`, status state machine | Core SOS workflow table. |
| `emergency_notifications` | `id` (`String`) | `emergency_request_id -> emergency_requests.id`, `hospital_id -> hospitals.id`, `doctor_id -> doctors.id` | Delivery & acceptance status per recipient | Tracks hospital & on-call doctor dispatch alerts. |
| `ambulance_assignments` | `id` (`String`) | `emergency_request_id -> emergency_requests.id`, `ambulance_id -> ambulances.id`, `hospital_id -> hospitals.id` | Status (`Assigned`, `Accepted`, `Rejected`, `En Route`, `Picked Up`, `Arrived`), `rejection_reason` | Tracks dispatch & trip lifecycle. |
| `ambulance_locations` | `id` (`String`) | `ambulance_id -> ambulances.id`, `emergency_request_id -> emergency_requests.id` | Latitude, longitude, PostGIS `location` (`GIST`), speed/heading/ETA metadata, timestamp | Historical telemetry breadcrumb trail. |
| `notifications` | `id` (`String`) | `user_id -> users.id` (nullable / role-targeted) | `is_read`, `category`, `entity_id`, `created_at` | Frontend `notificationService.js` does not sync with it yet. |
| `audit_logs` | `id` (`String`) | `actor_user_id -> users.id` (nullable) | `entity_type`, `entity_id`, `actor_role`, `action`, `details` JSON, `created_at` | Records SOS, QR access, and cancellation audits. |

---

## 2. Missing Tables & Constraints Required (Planned Alembic Migration `0002_*`)

To close every gap without duplicating any of the 18 existing tables above, migration `0002` will add:

| Proposed Table / Alteration | Key Columns & Foreign Keys | Purpose & Integrity Rules |
| --- | --- | --- |
| `revoked_tokens` | `jti` (PK), `user_id -> users.id`, `expires_at`, `revoked_at` | Enables true `POST /auth/logout` JWT invalidation (with optional Redis cache check). |
| `password_reset_tokens` | `id` (PK), `user_id -> users.id`, `token_hash`, `expires_at`, `used_at`, `created_at` | Secure time-limited single-use password reset flow (`token_hash` only, never plaintext). |
| `medicines` | `id` (PK), `patient_id -> patients.id`, `name`, `category`, `dosage`, `medicine_type`, `frequency`, `timings_json`, `start_date`, `end_date`, `food_instruction`, `notes`, `prescription_document_id`, `status` (`Active`/`Discontinued`), `deleted_at` | Central persistence for prescriptions & daily medication schedules owned by a specific patient. |
| `medicine_dose_logs` | `id` (PK), `medicine_id -> medicines.id`, `patient_id -> patients.id`, `scheduled_date`, `scheduled_time`, `status` (`Taken`/`Skipped`/`Snoozed`/`Missed`), `acted_at`, `snooze_until`, `notes` | Unique `(medicine_id, scheduled_date, scheduled_time)` or indexed daily log for server-side adherence calculation (`GET /medicines/adherence`). |
| `medical_documents` | `id` (PK), `patient_id -> patients.id`, `appointment_id -> appointments.id` (nullable), `hospital_id -> hospitals.id` (nullable), `title`, `category`, `file_name`, `mime_type`, `size_bytes`, `storage_key`, `uploaded_by_user_id -> users.id`, `deleted_at`, `created_at` | Metadata & safe file-reference registry for uploaded reports, scans, and prescriptions. |
| `family_access_permissions` | `id` (PK), `family_group_id`, `patient_id -> patients.id`, `caregiver_user_id -> users.id`, `relationship`, `status` (`Pending`/`Active`/`Revoked`), `can_view_profile`, `can_view_medicines`, `can_manage_medicines`, `can_view_records`, `can_manage_appointments`, `can_receive_missed_dose_alerts`, `granted_by_user_id -> users.id`, `updated_at` | Explicit, non-transitive authorization per patient profile (administrator status alone does not grant unrestricted access without permission flags). |
| `notification_preferences` | `user_id` (PK & FK `-> users.id`), `sound_enabled`, `tone`, `vibration_enabled`, `vibration_pattern`, `snooze_minutes`, `missed_dose_alerts`, `appointment_reminders`, `emergency_alerts`, `quiet_hours_start`, `quiet_hours_end`, `updated_at` | Synchronizes reminder & alert preferences across devices for a user. |
| `video_consultation_sessions` | `id` (PK), `appointment_id -> appointments.id` (unique), `doctor_id -> doctors.id`, `patient_id -> patients.id`, `provider`, `room_reference`, `status` (`Scheduled`/`Ready`/`Ended`/`ProviderUnconfigured`), `started_at`, `ended_at` | Tracks consultation session metadata linked to verified appointments without fabricating live media transport when WebRTC SDK keys are absent. |
| **`appointments` Alteration** | Partial unique index: `uq_appointments_active_doctor_slot` on `(doctor_id, appointment_date, appointment_time)` `WHERE status != 'Cancelled'` | Enforces atomic double-booking prevention at the PostgreSQL/SQLite constraint level alongside `IntegrityError -> 409 Conflict`. |
| **Soft-Delete Columns** | Nullable `deleted_at` (`DateTime(timezone=True)`) on `patients`, `doctors`, `hospitals`, `medicines`, `medical_documents` | Preserves medical/audit integrity on deactivation instead of destructive row deletion. |
