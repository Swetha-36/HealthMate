# HealthMate REST & WebSocket API Documentation

Base HTTP URL (development): `http://localhost:8000/api/v1`  
Interactive Swagger UI: `http://localhost:8000/docs`  
OpenAPI Specification: `http://localhost:8000/openapi.json`

---

## 1. Authentication & Patient Profile
- `GET /api/v1/health` — Returns backend runtime health, database dialect, and whether `GOOGLE_MAPS_API_KEY` is configured.
- `POST /api/v1/auth/register` — Registers `PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN` (auto-creates linked hospital & initial bed rows), or `AMBULANCE_STAFF` (auto-creates vehicle). Returns `{ token, user }`.
- `POST /api/v1/auth/login` — Authenticates email + bcrypt password. Returns `{ token, user }`.
- `GET /api/v1/auth/me` — Returns current authenticated user claims (Bearer JWT).
- `GET /api/v1/patients/me`, `PUT /api/v1/patients/me` — Patient profile read/update (`PATIENT` role).
- `PUT /api/v1/patients/me/emergency-consent` — Updates consent toggles (`consentGranted`, `includeAllergiesAndConditions`, `includeEmergencyContact`, `includeInstructions`, `rotateToken`).
- `GET /api/v1/notifications`, `PUT /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`

---

## 2. Hospitals & PostGIS Spatial Discovery
- `GET /api/v1/hospitals` — Search/filter verified hospitals (`lat`, `lng`, `q`, `cityOrPin`, `emergencyOnly`, `openOnly`, `maxDistanceKm`, `minBeds`, `facility`, `specialization`).
- `GET /api/v1/hospitals/nearby` — PostGIS `ST_DWithin` / `ST_Distance` nearby discovery (`lat`, `lng`, `radiusKm`).
- `GET /api/v1/hospitals/{hospital_id}` — Detailed hospital profile, photos, facilities, equipment, bed breakdown, and assigned doctors.
- `POST /api/v1/hospitals` (`HOSPITAL_ADMIN`) — Register hospital.
- `PUT /api/v1/hospitals/{hospital_id}` (`HOSPITAL_ADMIN`, own hospital only) — Update profile/hours/coordinates.
- `POST /api/v1/hospitals/{hospital_id}/photos`, `DELETE /api/v1/hospitals/{hospital_id}/photos/{photo_id}`
- `PUT /api/v1/hospitals/{hospital_id}/facilities`
- `POST/PUT/DELETE /api/v1/hospitals/{hospital_id}/equipment` — Enforces `0 <= availableQuantity <= totalQuantity`.
- `PUT /api/v1/hospitals/{hospital_id}/beds` — Updates `ICU`, `General`, and `Emergency` counts; rejects `occupiedBeds > totalBeds` with `422` and computes `availableBeds = totalBeds - occupiedBeds`.
- `POST /api/v1/hospitals/{hospital_id}/doctors`, `PUT /api/v1/hospitals/{hospital_id}/doctors/{doctor_id}` — Reuses unified `doctors` table.

---

## 3. Doctors & Appointments
- `GET /api/v1/doctors` — Filter by `q`, `specialization`, `emergencyOnly`, `lat`, `lng`.
- `GET /api/v1/doctors/{doctor_id}`
- `PUT /api/v1/doctors/{doctor_id}/availability` (`DOCTOR` or `HOSPITAL_ADMIN`)
- `GET /api/v1/doctor-portal/{doctor_id}/emergency-notifications` (`DOCTOR` own ID or `HOSPITAL_ADMIN`)
- `GET /api/v1/doctor-portal/{doctor_id}/appointments`
- `GET /api/v1/appointments` — Role-scoped appointment list.
- `POST /api/v1/appointments` (`PATIENT`) — Enforces double-booking slot conflict check (`409 Conflict` on duplicate `doctorId + date + time`).
- `POST /api/v1/appointments/{appt_id}/reschedule`
- `POST /api/v1/appointments/{appt_id}/cancel`
- `POST /api/v1/appointments/{appt_id}/complete` (`DOCTOR` or `HOSPITAL_ADMIN`)

---

## 4. Google Maps Server-Side Proxy (`/api/v1/maps`)
Requires authenticated Bearer JWT; `GOOGLE_MAPS_API_KEY` is never returned to clients.
- `GET /api/v1/maps/status`
- `GET` / `POST /api/v1/maps/nearby-places` — Calls Google Places API (New); returns external items tagged `source: "google_places"`, `verifiedHealthMate: false`.
- `GET /api/v1/maps/place-details/{place_id}`
- `POST /api/v1/maps/compute-route` — Calls Google Routes API (`distanceMeters`, `distanceKm`, `durationSeconds`, `etaMinutes`, `encodedPolyline`).
- `POST /api/v1/maps/geocode`

---

## 5. Emergency SOS, Encrypted Consent QR & Audit Logs
Routes support both `/api/v1/emergency/*` and compatibility `/api/v1/emergency-requests/*`:
- `POST /api/v1/emergency` (`PATIENT`, rate-limited) — Validates coordinates, ranks nearest open emergency hospitals with available beds, encrypts consent-scoped medical card JSON (AES-256-GCM), generates 2-hour QR token, notifies hospital & on-call doctors, writes `AuditLog`, and optionally schedules Celery escalation.
- `GET /api/v1/emergency` — Role-scoped emergency requests.
- `GET /api/v1/emergency/{request_id}`
- `POST /api/v1/emergency/{request_id}/accept` (`HOSPITAL_ADMIN`) — Accepts SOS and optionally dispatches an `ambulanceId`.
- `POST /api/v1/emergency/{request_id}/reject` (`HOSPITAL_ADMIN`) — Rejects with mandatory `reason`.
- `POST /api/v1/emergency/{request_id}/escalate` — Re-routes SOS to next eligible hospital cleanly.
- `PUT /api/v1/emergency/{request_id}/readiness` (`HOSPITAL_ADMIN`) — Readiness notes or `confirmArrival: true` (`PATIENT_ARRIVED`).
- `POST /api/v1/emergency/{request_id}/qr-access` (`HOSPITAL_ADMIN` / `AMBULANCE_STAFF`) — Enforces token match & non-expired `emergencyQrExpiresAt`, logs audit event, and returns decrypted scoped emergency summary only.
- `GET /api/v1/emergency/{request_id}/tracking` — Live ambulance telemetry, distance, ETA, and location breadcrumb history.
- `POST /api/v1/emergency/{request_id}/cancel` (`PATIENT`)
- `GET /api/v1/emergency/{request_id}/audit` (`PATIENT` or assigned `HOSPITAL_ADMIN`)

---

## 6. Ambulances & WebSocket Live Tracking
- `GET /api/v1/ambulances` (`HOSPITAL_ADMIN` / `AMBULANCE_STAFF`)
- `POST /api/v1/ambulances`, `PUT /api/v1/ambulances/{ambulance_id}`
- `POST /api/v1/ambulances/{ambulance_id}/location` (`AMBULANCE_STAFF` / `HOSPITAL_ADMIN`) — Persists GPS coordinates, computes live ETA (Google Routes API or Haversine fallback), and broadcasts `ambulance.location` over WebSockets.
- `GET /api/v1/ambulances/assignments`
- `POST /api/v1/ambulances/assignments/{assign_id}/accept|reject|status` (`En Route`, `Picked Up`, `Arrived`)

### Authenticated WebSocket Channels
Connect with `?token=<jwt>` or `Authorization: Bearer <jwt>`:
- `WS /ws/emergency/{emergency_id}` — Sends initial `snapshot` immediately on connect for connection recovery, then streams `emergency.created`, `emergency.updated`, `emergency.escalated`, and `ambulance.location`.
- `WS /ws/ambulances/{ambulance_id}` — Live vehicle telemetry stream for assigned crew, hospital admin, and active SOS patient.
- `WS /ws/hospitals/{hospital_id}` — Real-time SOS intake stream for authorized hospital administrators.
