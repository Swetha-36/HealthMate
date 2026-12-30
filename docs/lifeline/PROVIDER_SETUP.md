# Emergency Lifeline — Provider Setup & Connectivity Matrix

External integrations default **OFF** and fail closed on missing or partial configuration. Never place server secrets inside `EXPO_PUBLIC_*` variables.

## 8-Provider Connectivity Matrix

| # | Capability | Current Adapter / Boundary | Current Verification Status | Blocker / Next Action |
|---|---|---|---|---|
| 1 | **Expo Push Service** | `backend/app/services/lifeline_push.py` + `frontend/src/features/lifeline/notifications.js` | Local `MockTransport` **PASS**; Live sandbox **BLOCKED** | `frontend/app.json` has no `extra.eas.projectId` and no signed EAS build linked. |
| 2 | **APNs / FCM Delivery** | Delegated via Expo Push (`lifeline-alerts` Android channel; separate from `mediconnect-reminders`) | **BLOCKED** | Requires Apple Developer `ios.bundleIdentifier` + APNs key, Firebase `google-services.json` / FCM V1 key, and physical devices. |
| 3 | **Masked Calling Bridge** | `backend/app/services/lifeline_bridge.py` (`HttpBridgeProvider` + HMAC webhook) | Local `MockTransport` + webhook tests **PASS**; Live provider **BLOCKED** | No approved telephony vendor contract, `LIFELINE_BRIDGE_URL`, `LIFELINE_BRIDGE_ALLOWED_HOSTS`, `LIFELINE_BRIDGE_KEY`, or `LIFELINE_BRIDGE_WEBHOOK_SECRET`. |
| 4 | **Map Rendering** | Existing HealthMate map / `react-native-svg` ring + `app.config.js` map key lookup | Web shell **PASS**; Native tile verification **BLOCKED** | Requires platform Google Maps API keys for signed iOS/Android staging builds. |
| 5 | **Ambulance Crew Location** | `POST /api/v1/ambulances/{id}/location` + WebSocket broadcast | Local unit/API checks **PASS**; Field GPS **BLOCKED** | Requires physical crew device testing with foreground/background GPS permissions and network handoff. |
| 6 | **Hospital Bed Source** | `hospital_beds` table (`Emergency` category) + `POST /api/v1/lifeline/beds/{incident}` | Local SQLite tests **PASS**; Live hospital sync **NOT RUN** | Pilot hospital EHR/bed-feed integration or confirmed manual desk SLA required. |
| 7 | **Blood Bank Desk** | `POST /api/v1/lifeline/cases` + `/cases/{id}` (`verify`, `scan`, `donated`, `defer`) | Local real-auth SQLite E2E **PASS**; Live bank ops **NOT RUN** | Requires verified facility accounts provisioned via `scripts.lifeline_access` and SOP sign-off. |
| 8 | **Pharmacy Inventory** | `GET /api/v1/lifeline/stock`, `POST /stock/count`, `POST /holds` (15-min freshness gate) | Local real-auth SQLite E2E **PASS**; Partner sync **NOT RUN** | Requires active `pharmacy_partners` rows with verified lat/lon coordinates and shift stock-count SOP. |

## Existing App Identity Blocker (Do Not Silently Change)

Inspected `frontend/app.json` (unchanged in Pass 3):
- `name`: `MediConnect`
- `slug`: `mediconnect`
- `android.package`: `com.mediconnect.patient`
- `ios.bundleIdentifier`: **missing**
- `extra.eas.projectId`: **missing**

Owner decision is required before linking an EAS project, configuring APNs/FCM credentials, or renaming bundle/package IDs.

## Expo Push Setup (Staging Sandbox Only)

1. Confirm app identity and owner account with product owner, then run (placeholders only):
   ```bash
   cd frontend
   npx eas-cli@latest login
   npx eas-cli@latest init --id <OWNER_APPROVED_EAS_PROJECT_ID>
   npx eas-cli@latest credentials
   ```
2. Set on **worker** environment only (keep API independent):
   ```env
   LIFELINE_PUSH=1
   LIFELINE_PUSH_URL=https://exp.host/--/api/v2/push/send
   LIFELINE_PUSH_RECEIPTS_URL=https://exp.host/--/api/v2/push/getReceipts
   LIFELINE_PUSH_BATCH_SIZE=50
   LIFELINE_PUSH_MAX_ATTEMPTS=5
   ```
3. Verify `scripts.lifeline_preflight --pretty` reports `"pushMode": "enabled"` (partial configuration reports `"invalid_partial"` and exits `2`).

## Masked Calling Bridge Contract

### Outbound Call Request (`POST <LIFELINE_BRIDGE_URL>`)
- Requires **HTTPS** and exact hostname match in `LIFELINE_BRIDGE_ALLOWED_HOSTS` (when configured).
- `follow_redirects=False` — `3xx` responses fail closed with `RedirectBlocked`.
- Timeout: `5.0s`, no automatic redial on ambiguous errors.
- Headers:
  - `Authorization: Bearer <LIFELINE_BRIDGE_KEY>`
  - `Idempotency-Key: brg_<sha256_40>` (30-second bucket per `(kind, record, caller)`)
- Body: `{"kind": "donor|requester|pharmacy|ambulance", "record": "...", "caller": "...", "expires": "<ISO8601>"}`
- A `2xx` response records **`ACCEPTED_BY_GATEWAY`** (never `CONNECTED`). When unconfigured or failing, endpoints return `503` with no raw phone-number fallback.

### Inbound Status Webhook (`POST /api/v1/lifeline/bridge/webhook`)
- Rate limit: `60/minute`.
- Fails closed with `503` unless `LIFELINE_BRIDGE_WEBHOOK_SECRET` is configured.
- Required headers:
  - `X-Lifeline-Timestamp`: Unix epoch seconds (must be within `±300s` replay window).
  - `X-Lifeline-Signature`: `sha256=<hex>` HMAC-SHA256 over `"<timestamp>." + raw_request_body`.
- Status progression is strictly monotonic: `REQUESTED` → `ACCEPTED_BY_GATEWAY` → `CONNECTED` → `FAILED | ENDED`. Late lower-rank callbacks return `{ok: true, ignored: true}`.
