-- =============================================================================
-- HealthMate / MediConnect — Complete Supabase PostgreSQL + PostGIS Schema
-- Generated directly from backend/app/models/domain.py (26 tables).
-- Safe to paste directly into Supabase Dashboard -> SQL Editor and run.
-- =============================================================================

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
  ELSE
    CREATE EXTENSION IF NOT EXISTS postgis;
  END IF;
END $$;

SET search_path TO public, extensions;


CREATE TABLE IF NOT EXISTS audit_logs (
	id VARCHAR(64) NOT NULL, 
	entity_type VARCHAR(64) NOT NULL, 
	entity_id VARCHAR(64) NOT NULL, 
	actor_user_id VARCHAR(64), 
	actor_role VARCHAR(32) NOT NULL, 
	action VARCHAR(80) NOT NULL, 
	details JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_audit_logs PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS ix_audit_logs_entity_id ON audit_logs (entity_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_entity_type ON audit_logs (entity_type);


CREATE TABLE IF NOT EXISTS notifications (
	id VARCHAR(64) NOT NULL, 
	user_id VARCHAR(64) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	title VARCHAR(191) NOT NULL, 
	body TEXT NOT NULL, 
	related_id VARCHAR(64), 
	is_read BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_notifications PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS ix_notifications_user_id ON notifications (user_id);


CREATE TABLE IF NOT EXISTS users (
	id VARCHAR(64) NOT NULL, 
	email VARCHAR(191) NOT NULL, 
	password_hash TEXT NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	full_name VARCHAR(150) NOT NULL, 
	phone VARCHAR(40), 
	linked_patient_id VARCHAR(64), 
	linked_doctor_id VARCHAR(64), 
	linked_hospital_id VARCHAR(64), 
	linked_ambulance_id VARCHAR(64), 
	active BOOLEAN NOT NULL, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_users PRIMARY KEY (id), 
	CONSTRAINT ck_users_valid_user_role CHECK (role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email);
CREATE INDEX IF NOT EXISTS ix_users_role ON users (role);


CREATE TABLE IF NOT EXISTS doctors (
	id VARCHAR(64) NOT NULL, 
	user_id VARCHAR(64), 
	full_name VARCHAR(150) NOT NULL, 
	specialization VARCHAR(120) NOT NULL, 
	qualifications VARCHAR(191), 
	experience_years INTEGER NOT NULL, 
	rating FLOAT NOT NULL, 
	review_count INTEGER NOT NULL, 
	in_person_fee FLOAT NOT NULL, 
	video_fee FLOAT NOT NULL, 
	currency VARCHAR(12) NOT NULL, 
	phone VARCHAR(40), 
	photo_url TEXT, 
	about TEXT, 
	languages JSON NOT NULL, 
	emergency_available BOOLEAN NOT NULL, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_doctors PRIMARY KEY (id), 
	CONSTRAINT fk_doctors_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_doctors_emergency_available ON doctors (emergency_available);
CREATE INDEX IF NOT EXISTS ix_doctors_full_name ON doctors (full_name);
CREATE INDEX IF NOT EXISTS ix_doctors_specialization ON doctors (specialization);


CREATE TABLE IF NOT EXISTS hospitals (
	id VARCHAR(64) NOT NULL, 
	admin_user_id VARCHAR(64), 
	name VARCHAR(191) NOT NULL, 
	logo_uri TEXT, 
	address TEXT NOT NULL, 
	city VARCHAR(120) NOT NULL, 
	area VARCHAR(120), 
	pin_code VARCHAR(24), 
	latitude FLOAT NOT NULL, 
	longitude FLOAT NOT NULL, 
	location geography(POINT,4326), 
	phone VARCHAR(40) NOT NULL, 
	email VARCHAR(191), 
	description TEXT, 
	operating_hours VARCHAR(191) NOT NULL, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	is_open BOOLEAN NOT NULL, 
	emergency_available BOOLEAN NOT NULL, 
	verified_badge BOOLEAN NOT NULL, 
	google_place_id VARCHAR(191), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_hospitals PRIMARY KEY (id), 
	CONSTRAINT fk_hospitals_admin_user_id_users FOREIGN KEY(admin_user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_hospitals_area ON hospitals (area);
CREATE INDEX IF NOT EXISTS ix_hospitals_city ON hospitals (city);
CREATE INDEX IF NOT EXISTS ix_hospitals_emergency_available ON hospitals (emergency_available);
CREATE INDEX IF NOT EXISTS ix_hospitals_is_open ON hospitals (is_open);
CREATE INDEX IF NOT EXISTS ix_hospitals_location_gist ON hospitals USING gist (location);
CREATE INDEX IF NOT EXISTS ix_hospitals_name ON hospitals (name);
CREATE INDEX IF NOT EXISTS ix_hospitals_pin_code ON hospitals (pin_code);


CREATE TABLE IF NOT EXISTS notification_preferences (
	user_id VARCHAR(64) NOT NULL, 
	sound_enabled BOOLEAN NOT NULL, 
	tone VARCHAR(40) NOT NULL, 
	vibration_enabled BOOLEAN NOT NULL, 
	vibration_pattern VARCHAR(40) NOT NULL, 
	snooze_minutes INTEGER NOT NULL, 
	missed_dose_alerts BOOLEAN NOT NULL, 
	appointment_reminders BOOLEAN NOT NULL, 
	emergency_alerts BOOLEAN NOT NULL, 
	quiet_hours_start VARCHAR(16), 
	quiet_hours_end VARCHAR(16), 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_notification_preferences PRIMARY KEY (user_id), 
	CONSTRAINT fk_notification_preferences_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS password_reset_tokens (
	id VARCHAR(64) NOT NULL, 
	user_id VARCHAR(64) NOT NULL, 
	token_hash VARCHAR(128) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	used_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_password_reset_tokens PRIMARY KEY (id), 
	CONSTRAINT fk_password_reset_tokens_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_password_reset_tokens_token_hash ON password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_user_id ON password_reset_tokens (user_id);


CREATE TABLE IF NOT EXISTS patients (
	id VARCHAR(64) NOT NULL, 
	user_id VARCHAR(64), 
	full_name VARCHAR(150) NOT NULL, 
	date_of_birth VARCHAR(24), 
	gender VARCHAR(32), 
	phone VARCHAR(40), 
	email VARCHAR(191), 
	photo_uri TEXT, 
	blood_group VARCHAR(16), 
	height_cm VARCHAR(16), 
	weight_kg VARCHAR(16), 
	address TEXT, 
	emergency_contact_name VARCHAR(150), 
	emergency_contact_relation VARCHAR(64), 
	emergency_contact_phone VARCHAR(40), 
	allergies TEXT, 
	conditions TEXT, 
	emergency_instructions TEXT, 
	qr_consent_granted BOOLEAN NOT NULL, 
	qr_include_allergies BOOLEAN NOT NULL, 
	qr_include_emergency_contact BOOLEAN NOT NULL, 
	qr_include_instructions BOOLEAN NOT NULL, 
	qr_access_token VARCHAR(120), 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_patients PRIMARY KEY (id), 
	CONSTRAINT uq_patients_user_id UNIQUE (user_id), 
	CONSTRAINT fk_patients_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL
);


CREATE TABLE IF NOT EXISTS revoked_tokens (
	jti VARCHAR(64) NOT NULL, 
	user_id VARCHAR(64), 
	expires_at TIMESTAMP WITH TIME ZONE, 
	revoked_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_revoked_tokens PRIMARY KEY (jti), 
	CONSTRAINT fk_revoked_tokens_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_revoked_tokens_user_id ON revoked_tokens (user_id);


CREATE TABLE IF NOT EXISTS ambulances (
	id VARCHAR(64) NOT NULL, 
	staff_user_id VARCHAR(64), 
	hospital_id VARCHAR(64), 
	vehicle_number VARCHAR(64) NOT NULL, 
	driver_name VARCHAR(150) NOT NULL, 
	driver_phone VARCHAR(40) NOT NULL, 
	category VARCHAR(64) NOT NULL, 
	availability_status VARCHAR(32) NOT NULL, 
	current_latitude FLOAT, 
	current_longitude FLOAT, 
	current_location geography(POINT,4326), 
	last_location_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_ambulances PRIMARY KEY (id), 
	CONSTRAINT ck_ambulances_amb_valid_avail_status CHECK (availability_status IN ('Available', 'Dispatched', 'On Trip', 'Offline')), 
	CONSTRAINT fk_ambulances_staff_user_id_users FOREIGN KEY(staff_user_id) REFERENCES users (id) ON DELETE SET NULL, 
	CONSTRAINT fk_ambulances_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL, 
	CONSTRAINT uq_ambulances_vehicle_number UNIQUE (vehicle_number)
);
CREATE INDEX IF NOT EXISTS ix_ambulances_availability_status ON ambulances (availability_status);
CREATE INDEX IF NOT EXISTS ix_ambulances_hospital_id ON ambulances (hospital_id);
CREATE INDEX IF NOT EXISTS ix_ambulances_location_gist ON ambulances USING gist (current_location);


CREATE TABLE IF NOT EXISTS appointments (
	id VARCHAR(64) NOT NULL, 
	booking_code VARCHAR(40) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	patient_name VARCHAR(150) NOT NULL, 
	doctor_id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64), 
	appointment_date VARCHAR(20) NOT NULL, 
	appointment_time VARCHAR(20) NOT NULL, 
	consultation_type VARCHAR(32) NOT NULL, 
	reason TEXT, 
	status VARCHAR(32) NOT NULL, 
	fee FLOAT NOT NULL, 
	payment_status VARCHAR(32) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_appointments PRIMARY KEY (id), 
	CONSTRAINT ck_appointments_appt_valid_status CHECK (status IN ('Upcoming', 'Completed', 'Cancelled')), 
	CONSTRAINT ck_appointments_appt_valid_mode CHECK (consultation_type IN ('In-Person', 'Video')), 
	CONSTRAINT fk_appointments_doctor_id_doctors FOREIGN KEY(doctor_id) REFERENCES doctors (id) ON DELETE CASCADE, 
	CONSTRAINT fk_appointments_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_appointments_appointment_date ON appointments (appointment_date);
CREATE UNIQUE INDEX IF NOT EXISTS ix_appointments_booking_code ON appointments (booking_code);
CREATE INDEX IF NOT EXISTS ix_appointments_doc_date_time ON appointments (doctor_id, appointment_date, appointment_time);
CREATE INDEX IF NOT EXISTS ix_appointments_doctor_id ON appointments (doctor_id);
CREATE INDEX IF NOT EXISTS ix_appointments_hospital_id ON appointments (hospital_id);
CREATE INDEX IF NOT EXISTS ix_appointments_patient_id ON appointments (patient_id);
CREATE INDEX IF NOT EXISTS ix_appointments_status ON appointments (status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_active_doctor_slot ON appointments (doctor_id, appointment_date, appointment_time) WHERE status != 'Cancelled';


CREATE TABLE IF NOT EXISTS doctor_availability (
	id VARCHAR(64) NOT NULL, 
	doctor_id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64), 
	consultation_types JSON NOT NULL, 
	slot_template JSON NOT NULL, 
	video_slot_template JSON NOT NULL, 
	unavailable_dates JSON NOT NULL, 
	current_status VARCHAR(32) NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_doctor_availability PRIMARY KEY (id), 
	CONSTRAINT ck_doctor_availability_doc_valid_status CHECK (current_status IN ('Available', 'In Surgery', 'Emergency Duty', 'Off Duty')), 
	CONSTRAINT fk_doctor_availability_doctor_id_doctors FOREIGN KEY(doctor_id) REFERENCES doctors (id) ON DELETE CASCADE, 
	CONSTRAINT fk_doctor_availability_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_doctor_availability_doctor_id ON doctor_availability (doctor_id);


CREATE TABLE IF NOT EXISTS doctor_hospital_assignments (
	id VARCHAR(64) NOT NULL, 
	doctor_id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64) NOT NULL, 
	is_primary BOOLEAN NOT NULL, 
	consultation_timings VARCHAR(191), 
	working_days JSON NOT NULL, 
	emergency_on_call BOOLEAN NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_doctor_hospital_assignments PRIMARY KEY (id), 
	CONSTRAINT uq_doc_hospital UNIQUE (doctor_id, hospital_id), 
	CONSTRAINT fk_doctor_hospital_assignments_doctor_id_doctors FOREIGN KEY(doctor_id) REFERENCES doctors (id) ON DELETE CASCADE, 
	CONSTRAINT fk_doctor_hospital_assignments_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_doctor_hospital_assignments_doctor_id ON doctor_hospital_assignments (doctor_id);
CREATE INDEX IF NOT EXISTS ix_doctor_hospital_assignments_hospital_id ON doctor_hospital_assignments (hospital_id);


CREATE TABLE IF NOT EXISTS family_access_permissions (
	id VARCHAR(64) NOT NULL, 
	family_group_id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	caregiver_user_id VARCHAR(64), 
	member_name VARCHAR(150) NOT NULL, 
	relationship VARCHAR(64) NOT NULL, 
	phone VARCHAR(40), 
	email VARCHAR(191), 
	date_of_birth VARCHAR(24), 
	blood_group VARCHAR(16), 
	emergency_contact VARCHAR(191), 
	role_label VARCHAR(32) NOT NULL, 
	invitation_status VARCHAR(24) NOT NULL, 
	can_view_profile BOOLEAN NOT NULL, 
	can_view_medicines BOOLEAN NOT NULL, 
	can_manage_medicines BOOLEAN NOT NULL, 
	can_view_records BOOLEAN NOT NULL, 
	can_manage_appointments BOOLEAN NOT NULL, 
	can_receive_missed_dose_alerts BOOLEAN NOT NULL, 
	granted_by_user_id VARCHAR(64), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_family_access_permissions PRIMARY KEY (id), 
	CONSTRAINT ck_family_access_permissions_family_valid_status CHECK (invitation_status IN ('Pending', 'Active', 'Revoked')), 
	CONSTRAINT fk_family_access_permissions_patient_id_patients FOREIGN KEY(patient_id) REFERENCES patients (id) ON DELETE CASCADE, 
	CONSTRAINT fk_family_access_permissions_caregiver_user_id_users FOREIGN KEY(caregiver_user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_family_access_permissions_caregiver_user_id ON family_access_permissions (caregiver_user_id);
CREATE INDEX IF NOT EXISTS ix_family_access_permissions_email ON family_access_permissions (email);
CREATE INDEX IF NOT EXISTS ix_family_access_permissions_family_group_id ON family_access_permissions (family_group_id);
CREATE INDEX IF NOT EXISTS ix_family_access_permissions_patient_id ON family_access_permissions (patient_id);


CREATE TABLE IF NOT EXISTS hospital_beds (
	id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64) NOT NULL, 
	category VARCHAR(32) NOT NULL, 
	total_beds INTEGER NOT NULL, 
	occupied_beds INTEGER NOT NULL, 
	available_beds INTEGER NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_hospital_beds PRIMARY KEY (id), 
	CONSTRAINT uq_hospital_bed_category UNIQUE (hospital_id, category), 
	CONSTRAINT ck_hospital_beds_bed_valid_category CHECK (category IN ('ICU', 'General', 'Emergency')), 
	CONSTRAINT ck_hospital_beds_bed_total_nonneg CHECK (total_beds >= 0), 
	CONSTRAINT ck_hospital_beds_bed_occupied_bounds CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds), 
	CONSTRAINT ck_hospital_beds_bed_available_bounds CHECK (available_beds >= 0 AND available_beds <= total_beds), 
	CONSTRAINT fk_hospital_beds_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_hospital_beds_hospital_id ON hospital_beds (hospital_id);


CREATE TABLE IF NOT EXISTS hospital_equipment (
	id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64) NOT NULL, 
	name VARCHAR(150) NOT NULL, 
	category VARCHAR(80) NOT NULL, 
	total_quantity INTEGER NOT NULL, 
	available_quantity INTEGER NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_hospital_equipment PRIMARY KEY (id), 
	CONSTRAINT ck_hospital_equipment_equip_total_nonneg CHECK (total_quantity >= 0), 
	CONSTRAINT ck_hospital_equipment_equip_avail_bounds CHECK (available_quantity >= 0 AND available_quantity <= total_quantity), 
	CONSTRAINT ck_hospital_equipment_equip_valid_status CHECK (status IN ('Operational', 'Maintenance', 'Unavailable')), 
	CONSTRAINT fk_hospital_equipment_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_hospital_equipment_hospital_id ON hospital_equipment (hospital_id);


CREATE TABLE IF NOT EXISTS hospital_facilities (
	id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64) NOT NULL, 
	facility_code VARCHAR(64) NOT NULL, 
	label VARCHAR(120) NOT NULL, 
	available BOOLEAN NOT NULL, 
	details TEXT, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_hospital_facilities PRIMARY KEY (id), 
	CONSTRAINT uq_hospital_facility_code UNIQUE (hospital_id, facility_code), 
	CONSTRAINT fk_hospital_facilities_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_hospital_facilities_hospital_id ON hospital_facilities (hospital_id);


CREATE TABLE IF NOT EXISTS hospital_photos (
	id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64) NOT NULL, 
	photo_uri TEXT NOT NULL, 
	caption VARCHAR(191), 
	sort_order INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_hospital_photos PRIMARY KEY (id), 
	CONSTRAINT fk_hospital_photos_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_hospital_photos_hospital_id ON hospital_photos (hospital_id);


CREATE TABLE IF NOT EXISTS medicines (
	id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	name VARCHAR(191) NOT NULL, 
	category VARCHAR(80) NOT NULL, 
	dosage VARCHAR(80) NOT NULL, 
	medicine_type VARCHAR(40) NOT NULL, 
	frequency VARCHAR(64) NOT NULL, 
	scheduled_timings JSON NOT NULL, 
	start_date VARCHAR(24), 
	end_date VARCHAR(24), 
	food_instruction VARCHAR(40) NOT NULL, 
	notes TEXT, 
	prescription_document_id VARCHAR(64), 
	prescription_attachment JSON, 
	photo_uri TEXT, 
	status VARCHAR(24) NOT NULL, 
	discontinued_at TIMESTAMP WITH TIME ZONE, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_medicines PRIMARY KEY (id), 
	CONSTRAINT ck_medicines_medicine_valid_status CHECK (status IN ('Active', 'Discontinued')), 
	CONSTRAINT fk_medicines_patient_id_patients FOREIGN KEY(patient_id) REFERENCES patients (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_medicines_name ON medicines (name);
CREATE INDEX IF NOT EXISTS ix_medicines_patient_id ON medicines (patient_id);
CREATE INDEX IF NOT EXISTS ix_medicines_status ON medicines (status);


CREATE TABLE IF NOT EXISTS emergency_requests (
	id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	patient_name VARCHAR(150) NOT NULL, 
	patient_location_text TEXT, 
	latitude FLOAT NOT NULL, 
	longitude FLOAT NOT NULL, 
	location geography(POINT,4326), 
	emergency_type VARCHAR(120), 
	consent_authorized_medical_enc TEXT, 
	emergency_qr_token VARCHAR(120), 
	emergency_qr_expires_at TIMESTAMP WITH TIME ZONE, 
	assigned_hospital_id VARCHAR(64), 
	assigned_ambulance_id VARCHAR(64), 
	status VARCHAR(32) NOT NULL, 
	hospital_readiness_notes TEXT, 
	rejection_reason TEXT, 
	escalation_count INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_emergency_requests PRIMARY KEY (id), 
	CONSTRAINT ck_emergency_requests_sos_valid_status CHECK (status IN ('SOS_TRIGGERED', 'HOSPITAL_NOTIFIED', 'HOSPITAL_ACCEPTED', 'HOSPITAL_REJECTED', 'AMBULANCE_ASSIGNED', 'AMBULANCE_EN_ROUTE', 'PATIENT_ARRIVED', 'ESCALATED', 'CANCELLED')), 
	CONSTRAINT fk_emergency_requests_assigned_hospital_id_hospitals FOREIGN KEY(assigned_hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL, 
	CONSTRAINT fk_emergency_requests_assigned_ambulance_id_ambulances FOREIGN KEY(assigned_ambulance_id) REFERENCES ambulances (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_assigned_ambulance_id ON emergency_requests (assigned_ambulance_id);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_assigned_hospital_id ON emergency_requests (assigned_hospital_id);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_location_gist ON emergency_requests USING gist (location);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_patient_id ON emergency_requests (patient_id);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_status ON emergency_requests (status);


CREATE TABLE IF NOT EXISTS medical_documents (
	id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	appointment_id VARCHAR(64), 
	hospital_id VARCHAR(64), 
	uploaded_by_user_id VARCHAR(64), 
	title VARCHAR(191) NOT NULL, 
	category VARCHAR(64) NOT NULL, 
	document_date VARCHAR(24), 
	hospital_or_doctor VARCHAR(191), 
	notes TEXT, 
	file_name VARCHAR(255) NOT NULL, 
	mime_type VARCHAR(120) NOT NULL, 
	size_bytes INTEGER NOT NULL, 
	storage_key VARCHAR(255), 
	file_uri TEXT, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_medical_documents PRIMARY KEY (id), 
	CONSTRAINT fk_medical_documents_patient_id_patients FOREIGN KEY(patient_id) REFERENCES patients (id) ON DELETE CASCADE, 
	CONSTRAINT fk_medical_documents_appointment_id_appointments FOREIGN KEY(appointment_id) REFERENCES appointments (id) ON DELETE SET NULL, 
	CONSTRAINT fk_medical_documents_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL, 
	CONSTRAINT fk_medical_documents_uploaded_by_user_id_users FOREIGN KEY(uploaded_by_user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_medical_documents_category ON medical_documents (category);
CREATE INDEX IF NOT EXISTS ix_medical_documents_patient_id ON medical_documents (patient_id);


CREATE TABLE IF NOT EXISTS medicine_dose_logs (
	id VARCHAR(64) NOT NULL, 
	medicine_id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	scheduled_date VARCHAR(20) NOT NULL, 
	scheduled_time VARCHAR(20) NOT NULL, 
	status VARCHAR(24) NOT NULL, 
	acted_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	snooze_until TIMESTAMP WITH TIME ZONE, 
	notes TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_medicine_dose_logs PRIMARY KEY (id), 
	CONSTRAINT ck_medicine_dose_logs_dose_valid_status CHECK (status IN ('Upcoming', 'Pending', 'Taken', 'Skipped', 'Snoozed', 'Missed')), 
	CONSTRAINT uq_dose_log_slot UNIQUE (medicine_id, scheduled_date, scheduled_time), 
	CONSTRAINT fk_medicine_dose_logs_medicine_id_medicines FOREIGN KEY(medicine_id) REFERENCES medicines (id) ON DELETE CASCADE, 
	CONSTRAINT fk_medicine_dose_logs_patient_id_patients FOREIGN KEY(patient_id) REFERENCES patients (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_medicine_dose_logs_medicine_id ON medicine_dose_logs (medicine_id);
CREATE INDEX IF NOT EXISTS ix_medicine_dose_logs_patient_id ON medicine_dose_logs (patient_id);
CREATE INDEX IF NOT EXISTS ix_medicine_dose_logs_scheduled_date ON medicine_dose_logs (scheduled_date);
CREATE INDEX IF NOT EXISTS ix_medicine_dose_logs_status ON medicine_dose_logs (status);


CREATE TABLE IF NOT EXISTS video_consultation_sessions (
	id VARCHAR(64) NOT NULL, 
	appointment_id VARCHAR(64) NOT NULL, 
	doctor_id VARCHAR(64) NOT NULL, 
	patient_id VARCHAR(64) NOT NULL, 
	provider VARCHAR(64) NOT NULL, 
	room_reference VARCHAR(120) NOT NULL, 
	provider_configured BOOLEAN NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	started_at TIMESTAMP WITH TIME ZONE, 
	ended_at TIMESTAMP WITH TIME ZONE, 
	notes TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_video_consultation_sessions PRIMARY KEY (id), 
	CONSTRAINT ck_video_consultation_sessions_video_valid_status CHECK (status IN ('Scheduled', 'Ready', 'Active', 'Ended', 'ProviderUnconfigured')), 
	CONSTRAINT fk_video_consultation_sessions_appointment_id_appointments FOREIGN KEY(appointment_id) REFERENCES appointments (id) ON DELETE CASCADE, 
	CONSTRAINT fk_video_consultation_sessions_doctor_id_doctors FOREIGN KEY(doctor_id) REFERENCES doctors (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_video_consultation_sessions_appointment_id ON video_consultation_sessions (appointment_id);
CREATE INDEX IF NOT EXISTS ix_video_consultation_sessions_doctor_id ON video_consultation_sessions (doctor_id);
CREATE INDEX IF NOT EXISTS ix_video_consultation_sessions_patient_id ON video_consultation_sessions (patient_id);


CREATE TABLE IF NOT EXISTS ambulance_assignments (
	id VARCHAR(64) NOT NULL, 
	emergency_request_id VARCHAR(64) NOT NULL, 
	ambulance_id VARCHAR(64) NOT NULL, 
	hospital_id VARCHAR(64), 
	staff_user_id VARCHAR(64), 
	status VARCHAR(32) NOT NULL, 
	rejection_reason TEXT, 
	eta_minutes INTEGER, 
	started_at TIMESTAMP WITH TIME ZONE, 
	picked_up_at TIMESTAMP WITH TIME ZONE, 
	arrived_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_ambulance_assignments PRIMARY KEY (id), 
	CONSTRAINT ck_ambulance_assignments_amb_assign_valid_status CHECK (status IN ('Assigned', 'Accepted', 'Rejected', 'En Route', 'Picked Up', 'Arrived', 'Cancelled')), 
	CONSTRAINT fk_ambulance_assignments_emergency_request_id_emergency_b332 FOREIGN KEY(emergency_request_id) REFERENCES emergency_requests (id) ON DELETE CASCADE, 
	CONSTRAINT fk_ambulance_assignments_ambulance_id_ambulances FOREIGN KEY(ambulance_id) REFERENCES ambulances (id) ON DELETE CASCADE, 
	CONSTRAINT fk_ambulance_assignments_hospital_id_hospitals FOREIGN KEY(hospital_id) REFERENCES hospitals (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_ambulance_assignments_ambulance_id ON ambulance_assignments (ambulance_id);
CREATE INDEX IF NOT EXISTS ix_ambulance_assignments_emergency_request_id ON ambulance_assignments (emergency_request_id);
CREATE INDEX IF NOT EXISTS ix_ambulance_assignments_status ON ambulance_assignments (status);


CREATE TABLE IF NOT EXISTS emergency_notifications (
	id VARCHAR(64) NOT NULL, 
	emergency_request_id VARCHAR(64) NOT NULL, 
	target_role VARCHAR(32) NOT NULL, 
	target_entity_id VARCHAR(64) NOT NULL, 
	recipient_user_id VARCHAR(64), 
	title VARCHAR(191) NOT NULL, 
	body TEXT NOT NULL, 
	delivery_status VARCHAR(32) NOT NULL, 
	read_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_emergency_notifications PRIMARY KEY (id), 
	CONSTRAINT fk_emergency_notifications_emergency_request_id_emergen_f119 FOREIGN KEY(emergency_request_id) REFERENCES emergency_requests (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_emergency_notifications_emergency_request_id ON emergency_notifications (emergency_request_id);
CREATE INDEX IF NOT EXISTS ix_emergency_notifications_target_entity_id ON emergency_notifications (target_entity_id);


CREATE TABLE IF NOT EXISTS ambulance_locations (
	id VARCHAR(64) NOT NULL, 
	assignment_id VARCHAR(64), 
	ambulance_id VARCHAR(64) NOT NULL, 
	latitude FLOAT NOT NULL, 
	longitude FLOAT NOT NULL, 
	location geography(POINT,4326), 
	speed_kmh FLOAT, 
	heading FLOAT, 
	recorded_by_user_id VARCHAR(64), 
	recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_ambulance_locations PRIMARY KEY (id), 
	CONSTRAINT fk_ambulance_locations_assignment_id_ambulance_assignments FOREIGN KEY(assignment_id) REFERENCES ambulance_assignments (id) ON DELETE SET NULL, 
	CONSTRAINT fk_ambulance_locations_ambulance_id_ambulances FOREIGN KEY(ambulance_id) REFERENCES ambulances (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_amb_locations_amb_time ON ambulance_locations (ambulance_id, recorded_at);
CREATE INDEX IF NOT EXISTS ix_ambulance_locations_ambulance_id ON ambulance_locations (ambulance_id);
CREATE INDEX IF NOT EXISTS ix_ambulance_locations_assignment_id ON ambulance_locations (assignment_id);
CREATE INDEX IF NOT EXISTS ix_ambulance_locations_gist ON ambulance_locations USING gist (location);

CREATE TABLE IF NOT EXISTS alembic_version (
    version_num VARCHAR(64) NOT NULL,
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);
INSERT INTO alembic_version (version_num)
SELECT '0002_patient_family_auth_concurrency'
WHERE NOT EXISTS (SELECT 1 FROM alembic_version);
