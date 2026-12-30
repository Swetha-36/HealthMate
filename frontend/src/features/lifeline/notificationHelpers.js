/**
 * Pure, RN-free helpers for Emergency Lifeline notification allowlisting & deduplication.
 * Safe to import directly from Node unit tests.
 */

const ALLOWED_LIFELINE_SCREENS = new Set(['Lifeline']);

/**
 * Strictly allowlist Lifeline notification payloads.
 * Returns { route: 'Lifeline' } only for explicit Lifeline payloads, or null for
 * medicine reminders, appointment reminders, or unknown/malformed payloads.
 */
export function resolveLifelineNotification(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.type === 'MEDICINE_REMINDER' || data.type === 'APPOINTMENT_REMINDER') {
    return null;
  }
  const screen = typeof data.screen === 'string' ? data.screen.trim() : '';
  if (!ALLOWED_LIFELINE_SCREENS.has(screen)) {
    return null;
  }
  return { route: 'Lifeline' };
}

/**
 * Deduplicate rapid push + poll triggers for the same logical key within windowMs.
 */
export function createAlertDeduper(windowMs = 15000) {
  const seen = new Map();
  return {
    shouldProcess(key, nowMs = Date.now()) {
      if (!key) return false;
      const last = seen.get(key);
      if (typeof last === 'number' && nowMs - last < windowMs) {
        return false;
      }
      seen.set(key, nowMs);
      // Bounded cleanup so map never grows unbounded across long sessions
      if (seen.size > 100) {
        for (const [k, ts] of seen.entries()) {
          if (nowMs - ts >= windowMs) seen.delete(k);
        }
      }
      return true;
    },
    reset() {
      seen.clear();
    },
  };
}

/**
 * Resolve Expo projectId from app config safely without throwing or fabricating IDs.
 */
export function readExpoProjectId(expoConstants) {
  const fromExtra = expoConstants?.expoConfig?.extra?.eas?.projectId;
  const fromEas = expoConstants?.easConfig?.projectId;
  const candidate = typeof fromExtra === 'string' ? fromExtra.trim() : typeof fromEas === 'string' ? fromEas.trim() : '';
  return candidate || null;
}
