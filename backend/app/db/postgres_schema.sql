-- HealthMate PostgreSQL 16 + PostGIS 3.4 Schema Reference
-- Managed in production via Alembic (`alembic upgrade head`).

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF')),
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(40),
  linked_patient_id VARCHAR(64),
  linked_doctor_id VARCHAR(64),
  linked_hospital_id VARCHAR(64),
  linked_ambulance_id VARCHAR(64),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) UNIQUE REFERENCES users(id) ON DELETE SET NULL,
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
  qr_consent_granted BOOLEAN NOT NULL DEFAULT TRUE,
  qr_include_allergies BOOLEAN NOT NULL DEFAULT TRUE,
  qr_include_emergency_contact BOOLEAN NOT NULL DEFAULT TRUE,
  qr_include_instructions BOOLEAN NOT NULL DEFAULT TRUE,
  qr_access_token VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospitals (
  id VARCHAR(64) PRIMARY KEY,
  admin_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(191) NOT NULL,
  logo_uri TEXT,
  address TEXT NOT NULL,
  city VARCHAR(120) NOT NULL,
  area VARCHAR(120),
  pin_code VARCHAR(24),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(191),
  description TEXT,
  operating_hours VARCHAR(191) NOT NULL DEFAULT 'Open 24 Hours',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  emergency_available BOOLEAN NOT NULL DEFAULT TRUE,
  verified_badge BOOLEAN NOT NULL DEFAULT TRUE,
  google_place_id VARCHAR(191),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_hospitals_location ON hospitals USING GIST (location);

CREATE TABLE IF NOT EXISTS hospital_photos (
  id VARCHAR(64) PRIMARY KEY,
  hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  photo_uri TEXT NOT NULL,
  caption VARCHAR(191),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospital_facilities (
  id VARCHAR(64) PRIMARY KEY,
  hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  facility_code VARCHAR(64) NOT NULL,
  label VARCHAR(120) NOT NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  details TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, facility_code)
);

CREATE TABLE IF NOT EXISTS hospital_equipment (
  id VARCHAR(64) PRIMARY KEY,
  hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL,
  total_quantity INTEGER NOT NULL CHECK (total_quantity >= 0),
  available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0 AND available_quantity <= total_quantity),
  status VARCHAR(32) NOT NULL CHECK (status IN ('Operational', 'Maintenance', 'Unavailable')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospital_beds (
  id VARCHAR(64) PRIMARY KEY,
  hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  category VARCHAR(32) NOT NULL CHECK (category IN ('ICU', 'General', 'Emergency')),
  total_beds INTEGER NOT NULL DEFAULT 0 CHECK (total_beds >= 0),
  occupied_beds INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds),
  available_beds INTEGER NOT NULL DEFAULT 0 CHECK (available_beds >= 0 AND available_beds <= total_beds),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, category)
);

CREATE TABLE IF NOT EXISTS doctors (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  full_name VARCHAR(150) NOT NULL,
  specialization VARCHAR(120) NOT NULL,
  qualifications VARCHAR(191),
  experience_years INTEGER NOT NULL DEFAULT 5,
  rating DOUBLE PRECISION NOT NULL DEFAULT 4.8,
  review_count INTEGER NOT NULL DEFAULT 0,
  in_person_fee DOUBLE PRECISION NOT NULL DEFAULT 80.0,
  video_fee DOUBLE PRECISION NOT NULL DEFAULT 65.0,
  currency VARCHAR(12) NOT NULL DEFAULT 'USD',
  phone VARCHAR(40),
  photo_url TEXT,
  about TEXT,
  languages JSONB NOT NULL DEFAULT '["English"]'::jsonb,
  emergency_available BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS doctor_hospital_assignments (
  id VARCHAR(64) PRIMARY KEY,
  doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  consultation_timings VARCHAR(191),
  working_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  emergency_on_call BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(32) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (doctor_id, hospital_id)
);

CREATE TABLE IF NOT EXISTS doctor_availability (
  id VARCHAR(64) PRIMARY KEY,
  doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE SET NULL,
  consultation_types JSONB NOT NULL DEFAULT '["In-Person","Video"]'::jsonb,
  slot_template JSONB NOT NULL DEFAULT '["09:00","10:30","14:00","16:00"]'::jsonb,
  video_slot_template JSONB NOT NULL DEFAULT '["09:30","13:00","17:00"]'::jsonb,
  unavailable_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_status VARCHAR(32) NOT NULL DEFAULT 'Available',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id VARCHAR(64) PRIMARY KEY,
  booking_code VARCHAR(40) NOT NULL UNIQUE,
  patient_id VARCHAR(64) NOT NULL,
  patient_name VARCHAR(150) NOT NULL,
  doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE SET NULL,
  appointment_date VARCHAR(20) NOT NULL,
  appointment_time VARCHAR(20) NOT NULL,
  consultation_type VARCHAR(32) NOT NULL DEFAULT 'In-Person',
  reason TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'Upcoming',
  fee DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  payment_status VARCHAR(32) NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ambulances (
  id VARCHAR(64) PRIMARY KEY,
  staff_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE SET NULL,
  vehicle_number VARCHAR(64) NOT NULL UNIQUE,
  driver_name VARCHAR(150) NOT NULL,
  driver_phone VARCHAR(40) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'Basic Life Support',
  availability_status VARCHAR(32) NOT NULL DEFAULT 'Available',
  current_latitude DOUBLE PRECISION,
  current_longitude DOUBLE PRECISION,
  current_location GEOGRAPHY(POINT, 4326),
  last_location_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_ambulances_current_location ON ambulances USING GIST (current_location);

CREATE TABLE IF NOT EXISTS emergency_requests (
  id VARCHAR(64) PRIMARY KEY,
  patient_id VARCHAR(64) NOT NULL,
  patient_name VARCHAR(150) NOT NULL,
  patient_location_text TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  emergency_type VARCHAR(120),
  consent_authorized_medical_enc TEXT,
  emergency_qr_token VARCHAR(120),
  emergency_qr_expires_at TIMESTAMPTZ,
  assigned_hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE SET NULL,
  assigned_ambulance_id VARCHAR(64) REFERENCES ambulances(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'SOS_TRIGGERED',
  hospital_readiness_notes TEXT,
  rejection_reason TEXT,
  escalation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_emergency_requests_location ON emergency_requests USING GIST (location);

CREATE TABLE IF NOT EXISTS emergency_notifications (
  id VARCHAR(64) PRIMARY KEY,
  emergency_request_id VARCHAR(64) NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
  target_role VARCHAR(32) NOT NULL,
  target_entity_id VARCHAR(64) NOT NULL,
  recipient_user_id VARCHAR(64),
  title VARCHAR(191) NOT NULL,
  body TEXT NOT NULL,
  delivery_status VARCHAR(32) NOT NULL DEFAULT 'DELIVERED',
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ambulance_assignments (
  id VARCHAR(64) PRIMARY KEY,
  emergency_request_id VARCHAR(64) NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
  ambulance_id VARCHAR(64) NOT NULL REFERENCES ambulances(id) ON DELETE CASCADE,
  hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE SET NULL,
  staff_user_id VARCHAR(64),
  status VARCHAR(32) NOT NULL DEFAULT 'Assigned',
  rejection_reason TEXT,
  eta_minutes INTEGER,
  started_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ambulance_locations (
  id VARCHAR(64) PRIMARY KEY,
  assignment_id VARCHAR(64) REFERENCES ambulance_assignments(id) ON DELETE SET NULL,
  ambulance_id VARCHAR(64) NOT NULL REFERENCES ambulances(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  speed_kmh DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  recorded_by_user_id VARCHAR(64),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_ambulance_locations_location ON ambulance_locations USING GIST (location);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  title VARCHAR(191) NOT NULL,
  body TEXT NOT NULL,
  related_id VARCHAR(64),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  actor_user_id VARCHAR(64),
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(80) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
