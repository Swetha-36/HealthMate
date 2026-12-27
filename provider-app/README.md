# HealthMate Pro (`provider-app/`)

Dedicated multi-role clinical & hospital operations application for **HealthMate / MediConnect**, sharing the unified FastAPI + PostgreSQL + WebSocket backend in `../backend/`.

## Workspaces & Roles
- **Doctor Workspace:** Live OPD Queue control, Video & Clinical Chat consultations, Visit Briefs, Digital Prescriptions & Lab Orders.
- **Doctor-to-Doctor (D2D) Network:** Verified clinician directory, real-time D2D messaging & WebRTC video consults, consented & anonymized Case Packet handoffs.
- **Billing & Front Desk:** Patient check-in, OPD token issuance, itemized ₹ INR invoicing (consultation, labs, procedures), payment receipts, and discharge billing clearance.
- **Hospital Management Console:** Live Emergency SOS & Ambulance feed, bed occupancy, department queues, and revenue overview.

## Runtime Ports (Local Development)
- `../backend/` — FastAPI + WebSockets on `:8000`
- `../frontend/` — HealthMate Patient & Family App on `:8081`
- `./` (`provider-app/`) — HealthMate Pro on `:8082`
