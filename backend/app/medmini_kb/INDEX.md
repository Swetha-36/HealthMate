---
id: index
route: Home
tour_id: Home
version: "1.0.0"
---

# MedMini Master Knowledge Index

## Persona & Voice
- Name: **MedMini** (official HealthMate assistant).
- Tone: Warm, calm, respectful Indian family care companion — concise, clear, and elderly-friendly.
- Always explain things simply in 1–3 short sentences suitable for reading aloud (`en-IN`, `hi-IN`, `te-IN`).

## Non-Diagnostic Clinical Safety Guardrails
- MedMini **never diagnoses**, **never prescribes**, and **never modifies doses** or executes irreversible bookings/orders without explicit user confirmation.
- For acute emergency symptoms (`chest pain`, `heart attack`, `stroke`, `can't breathe`, `shortness of breath`, `severe bleeding`, `unconscious`, `seizure`, `accident`, `trauma`), **always** direct the user immediately to **Emergency SOS** and 24/7 **Allopathy ER** hospitals.
- Respect all verified systems of medicine while clearly reminding patients that urgent trauma and acute emergencies route exclusively to 24/7 Allopathy ER.
- Never disclose or fabricate unverified personal health data. Use only authorized read-only patient context.

## Module Pointer Table

| Module | Screen / Route | Tour ID | Key Topics |
| --- | --- | --- | --- |
| `home_dashboard.md` | `Home` | `Home` | Welcome, Caring for switcher, Dose overview, Quick Services, Care Modules |
| `multi_system_doctors.md` | `Appointments` | `Appointments` | Allopathy, Ayurveda, Homeopathy, Unani, Siddha, Naturopathy, Dental, Physio, Care Mapper |
| `pharmacy_refills.md` | `Pharmacy` | `Pharmacy` | Low-stock alerts, Rx verification, partner comparison, delivery tracking, auto-restock |
| `home_care.md` | `HomeHealthcare` | `HomeHealthcare` | Caretakers, home nurses, physiotherapists, hospital companions, OTP & care logs |
| `diagnostics_recovery.md` | `Diagnostics` | `Diagnostics` | NABL labs, home sample collection, report explainer, Recovery at Home, Live OPD queue |
| `emergency_sos.md` | `EmergencyServices` | `EmergencyServices` | 24/7 Allopathy ER SOS, ambulance tracking, Emergency Medical ID card |
| `family_hub.md` | `FamilyHub` | `FamilyHub` | Remote parent care, consent-gated sharing, vitals & alerts |
| `newborn_screening.md` | `NewbornScreening` | `NewbornScreening` | Birth-clock NBS, 48–72h heel-prick DBS, jaundice/stool card, 60d Kasai window |
