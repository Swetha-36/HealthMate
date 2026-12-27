# HealthMate Frontend — Agent Guide (`frontend/`)

React Native `0.88.2` + Expo `~58.1.3` + React `19.3.0` (**JavaScript `.js`**, NOT TypeScript; `react-native-web` supported) using **React Navigation** (never Expo Router).

## Styling & Accessibility (`DESIGN.md`)

- **ALWAYS** use `createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => ...)` and `useAppTheme()` from `src/constants/theme.js` (light/dark × normal/largeText).
- **NEVER** hardcode hex colors, `rgba(...)` literals, or inline style objects in new or touched components.
- **NEVER** place white text on Soft Mint (`#DFF6F1` / `#EFFAF7`) or `#55E2C8`.
- Preserve `fontVariant: ['tabular-nums']` on prices, counts, vitals, OTPs, and times; honor `useReducedMotion()`; keep interactive touch targets `>= 44×44px`.

## API Layer & Dual-Mode Rules

- **ALWAYS** route HTTP calls through `src/services/apiClient.js` (`apiRequest` / `backendRequest`).
- **NEVER** bypass `DATA_SOURCE_MODE` (`LOCAL` AsyncStorage vs `REMOTE` FastAPI) or fire redundant sequential `GET` calls when a composite endpoint exists (e.g. `/search/care-directory`).
- `apiClient.js` deduplicates identical in-flight `GET` requests and caches **only** the explicit non-PHI public catalog allowlist (`60s` TTL + `If-None-Match` ETag revalidation, max 50 entries).
- **NEVER** cache patient PHI or authenticated user responses in global memory caches. Clear caches on logout via `setAuthToken(null)` / `clearApiClientCache()`.

## Navigation & Naming

- Keep the 5 bottom tabs in `src/navigation/TabNavigator.js` full-width (`>= 11px` labels), with `MedminiLauncher` floating above the right edge.
- Never reintroduce `MediConnect` in visible consumer UI copy (use `HealthMate`), and never use banned assistant names.
- Never read/modify `frontend/ios/` or `frontend/android/` directly; configure Expo via `app.json` / `app.config.js` and SDK `58` docs.

## Verification

```bash
cd frontend && npx expo lint --no-cache
cd frontend && npm test
```
