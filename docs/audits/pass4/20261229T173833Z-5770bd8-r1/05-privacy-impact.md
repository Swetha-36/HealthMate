# 05 · Data Protection Impact Assessment (DPIA) Draft

> **Status:** DRAFT — Pending legal counsel, Data Protection Officer (DPO), and Clinical Safety Officer sign-off. Not an approved regulatory DPIA.

## 1. Scope & High-Consequence Processing Summary

HealthMate processes high-sensitivity health and identity data across adults, pregnant individuals, newborns/children, volunteer blood donors, family caregivers, doctors, hospital staff, ambulance crews, and signed-out emergency callers. Field-level inventory lives in [05-processing-register.csv](05-processing-register.csv).

High-risk processing triggers requiring a DPIA prior to pilot/production:
1. Systematic health, pregnancy, newborn screening (genetic/metabolic risk indicators such as G6PD, SCID, SMA, PKU), and emergency medical data.
2. Precise real-time geolocation of emergency callers, volunteer donors, and ambulance crews.
3. Children's and newborn data (`newborn_profiles`, `childcare_*`, dependent family profiles).
4. Automated screening flags, triage labels, and optional external AI/TTS processing (`MedMini` → Gemini / Sarvam / Fish Audio / `edge-tts`).
5. Physical document images (blood requisition slips, optional donor cards, uploaded prescriptions/lab PDFs).

## 2. Notice, Consent, Purpose Limitation & Withdrawal Gaps

| Pillar | Current Implementation | Observed Gap / Risk |
|---|---|---|
| **Opt-in vs. default consent** | `auth_patients.py:107` sets `qr_consent_granted=False` on registration (good). | `domain.py:80` defaults `qr_consent_granted=True` on ORM/fallback paths (`F-006`). `EmergencyCardScreen.js` defaults local UI fallback object to `consentGranted: true` when unset. |
| **Multilingual & layered notice** | No versioned privacy notice, consent artifact table, or Schedule-language notice (English/Indian regional languages) found in repo. | Required before DPDP Rules 2025 Phase 3 (**May 13, 2027**). |
| **Purpose separation (transport vs. clinical)** | Guest `transport_only=True` skips medical payload & QR token on `EmergencyRequest` (good). | Legacy `SOS` returns `emergencyQrToken` to staff in list/detail responses (`F-001`). |
| **Children & guardianship** | `newborn_profiles` and `family/members` allow adult account holder to log dependent/child data. | Zero verifiable parental consent / age-gate workflow for DPDP Section 9 / Rule 10 (`F-020`). |
| **External AI & TTS notice** | `medmini_kb_service.py` sends `query` + `contextSummary` to Gemini; `medmini_tts_service.py` sends text to Sarvam / Fish / `edge-tts`. | Zero explicit disclosure, opt-in toggle, or PII scrubbing before third-party outbound transfer (`F-007`). |
| **Withdrawal propagation** | Staff revocation, QR rotation, and family status updates take effect on subsequent API reads. | Logout does **not** clear donor push tokens (`F-008`); deleting a family permission leaves orphan dependent rows (`F-017`); unchecking `medicineIds` alone doesn't clear active SOS QR tokens (`F-016`); active WebSocket streams aren't severed upon revocation (`F-002`). |
| **Data rights (Access / Correction / Erasure / Nomination)** | Patient can edit profile & soft-delete medicines/docs/vitals. | No self-service data export (summary of personal data), full account erasure cascade, grievance-officer contact, or nominee registration workflow (`F-021`). |

## 3. Re-Identification & Indirect Disclosure Risks (Conceptual)

*No re-identification testing was performed.* Conceptual exposure risks:
- **Lifeline radar & rare blood groups (`AB-`, `O-`, `B-`):** Even though `board.radar` omits ward, owner, and exact coordinates, combining **rare blood group + verified hospital name + remaining units + approximate distance band + time** inside a small area can indirectly identify an inpatient in a small hospital or ICU.
- **Admin aggregate metrics (`/lifeline/ops/metrics`):** Returns global counts across the entire database with no minimum k-anonymity suppression. At pilot volumes (e.g., `1` active ride or `1` pending case), metrics reveal live operational status for an individual case (`F-022`).
- **Generic push notifications vs. lock screen:** Lifeline push body is generic (`"Open the app to review a new volunteer request."`) — good! However, `MedicineReminderController` / `notificationService.js` place medicine **name and dosage** in OS notification bodies (visible on locked/shared phones unless OS redaction is enabled).
- **Printed/saved Medical ID cards:** UI correctly warns that rotating the QR invalidates scans but cannot erase printed text (`EmergencyCardScreen.js:97`). Users sharing screenshots over messaging apps retain unmanaged third-party copies.
- **Image EXIF metadata:** Requisition photos and donor proof uploads are base64-encoded client-side without stripping camera EXIF/GPS/timestamp metadata (`F-023`).

## 4. Retention, Backups & Disposal Reconciliation

`docs/lifeline/DEPLOY_AND_ROLLBACK.md` proposes retention periods (`30–90 days` proofs, `7–30 days` bridge metadata, `24h` guest access), **but none are enforced by automated purge jobs in the repo** (`F-024`):
- `lifeline_cases.proof`, `lifeline_donors.proof`, `lifeline_rides`, `lifeline_bridge_requests`, `audit_logs`, `revoked_tokens`, `password_reset_tokens`, and `.cache/medmini_tts/*.mp3` have **zero scheduled deletion / TTL cleanup jobs** implemented.
- **CERT-In note:** ICT logs require **180-day** rolling retention inside Indian jurisdiction (contradicts shorter ad-hoc purge proposals if applied to audit/access logs).
- **Soft-deleted documents:** `DELETE /medical-documents/{id}` sets `deleted_at` but leaves the encrypted file on disk indefinitely (`F-017`).
- **Backups:** No backup encryption, retention, region-pinning, or restoration-deletion documentation exists yet.

## 5. Third-Party Processors & Cross-Border Assessment

| Vendor / Service | Purpose | Configured? | DPA / Privacy Terms | Hosting Region / Transfer | Exit / Deletion SLA | Approval |
|---|---|---|---|---|---|---|
| **Expo Push (650 Industries)** | Native push token relay | Adapter ready (`LIFELINE_PUSH=0`) | **Not evidenced** | US (typical — verify contract) | **Not evidenced** | **BLOCKED** |
| **Apple APNs / Google FCM** | OS push transport | Missing keys / `projectId` | **Not evidenced** | Global / regional | **Not evidenced** | **BLOCKED** |
| **Masked Calling Gateway** | Call bridging without revealing numbers | Unselected / unconfigured | **Not evidenced** | Unknown (vendor TBD) | **Not evidenced** | **BLOCKED** |
| **Google Gemini API** | MedMini grounded chat | Optional env var | **Not evidenced** | US / global API | **Not evidenced** | **BLOCKED** |
| **Sarvam AI / Fish Audio** | MedMini TTS audio | Optional env vars | **Not evidenced** | Sarvam (India — verify); Fish (global/US — verify) | **Not evidenced** | **BLOCKED** |
| **`edge-tts` (Microsoft Edge endpoint)** | Unofficial free TTS fallback | **Installed in `requirements.txt`** | **None (unofficial client)** | Unknown / global | None | **BLOCKED (`F-014`)** |
| **Google Maps Platform** | Places, routes, geocode, photos | Optional env var | **Not evidenced** | Global | **Not evidenced** | **BLOCKED** |
| **WebRTC SFU / SMTP** | Video consults / password reset | Unconfigured / unwired | **Not evidenced** | Unknown | **Not evidenced** | **BLOCKED** |

## 6. Residual Privacy Impact & Required Approvals

- **Residual impact:** **HIGH** until `F-001`, `F-002`, `F-006`, `F-007`, `F-008`, `F-016`, `F-017`, `F-020`, `F-021`, `F-023`, and `F-024` are resolved and approved processor agreements + legal basis documentation are signed.
- **Required signatories:** DPO / Privacy Lead, Legal Counsel (India), Product Owner, and Hospital Partner Data Protection Representative.
