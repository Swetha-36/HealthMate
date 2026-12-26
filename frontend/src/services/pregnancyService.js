/**
 * Unified Pregnancy Care & Maternity Journey persistence adapter.
 * Supports both LOCAL AsyncStorage mode and REMOTE FastAPI (/api/v1/pregnancy/*) mode
 * with identical camelCase return shapes.
 */
import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { toLocalDateString } from '../utils/dateUtils';
import {
  buildWeekGuidance,
  clampWeek,
  computeLiveWeek,
  evaluatePregnancySymptoms,
  getTrimesterInfo,
  syncPregnancyDates,
} from '../utils/pregnancyEngine';
import { PREGNANCY_CLINICAL_DISCLAIMER } from '../constants/pregnancyClinicalData';

function formatLocalProfile(raw) {
  if (!raw) {
    return {
      id: null,
      patientId: 'patient_primary',
      isActive: false,
      gestationalWeeksAtStart: 12,
      currentWeek: 12,
      trimester: 1,
      trimesterLabel: 'Trimester 1',
      trimesterRange: 'Weeks 1–13',
      daysRemaining: 196,
      pregnancyStartedAt: null,
      lmpDate: null,
      eddDate: null,
      rhStatus: 'Not sure',
      isHighRisk: false,
      updatedAt: null,
      disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
    };
  }
  const { currentWeek, daysRemaining } = computeLiveWeek(
    raw.gestationalWeeksAtStart ?? raw.currentWeek ?? 12,
    raw.pregnancyStartedAt,
    raw.eddDate
  );
  const tri = getTrimesterInfo(currentWeek);
  return {
    ...raw,
    currentWeek,
    daysRemaining,
    trimester: tri.number,
    trimesterLabel: tri.label,
    trimesterRange: tri.range,
    disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
  };
}

export const pregnancyService = {
  async getProfile() {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_PROFILE);
    }
    const raw = await storageService.getItem(STORAGE_KEYS.PREGNANCY_PROFILE, null);
    return formatLocalProfile(raw);
  },

  async saveProfile({
    isActive = true,
    currentWeek = null,
    lmpDate = null,
    eddDate = null,
    rhStatus = 'Not sure',
    isHighRisk = false,
  } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_PROFILE, {
        method: 'POST',
        body: JSON.stringify({ isActive, currentWeek, lmpDate, eddDate, rhStatus, isHighRisk }),
      });
    }
    const existing = await storageService.getItem(STORAGE_KEYS.PREGNANCY_PROFILE, null);
    const nowIso = new Date().toISOString();
    const shouldSyncDates = currentWeek !== null || Boolean(lmpDate) || Boolean(eddDate) || !existing;
    const synced = shouldSyncDates
      ? syncPregnancyDates({
          currentWeek: currentWeek !== null ? currentWeek : existing?.gestationalWeeksAtStart ?? 12,
          lmpDate,
          eddDate,
        })
      : {
          currentWeek: existing.gestationalWeeksAtStart,
          lmpDate: existing.lmpDate,
          eddDate: existing.eddDate,
        };

    const next = {
      id: existing?.id || createEntityId('preg'),
      patientId: existing?.patientId || 'patient_primary',
      isActive: Boolean(isActive),
      gestationalWeeksAtStart: synced.currentWeek,
      pregnancyStartedAt: shouldSyncDates ? nowIso : existing.pregnancyStartedAt || nowIso,
      lmpDate: synced.lmpDate,
      eddDate: synced.eddDate,
      rhStatus: rhStatus || existing?.rhStatus || 'Not sure',
      isHighRisk: Boolean(isHighRisk),
      updatedAt: nowIso,
    };
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_PROFILE, next);
    return formatLocalProfile(next);
  },

  async updateWeek(currentWeek) {
    const safeWeek = clampWeek(currentWeek);
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_WEEK, {
        method: 'PATCH',
        body: JSON.stringify({ currentWeek: safeWeek }),
      });
    }
    const existing = await storageService.getItem(STORAGE_KEYS.PREGNANCY_PROFILE, null);
    const nowIso = new Date().toISOString();
    const synced = syncPregnancyDates({ currentWeek: safeWeek });
    const next = {
      id: existing?.id || createEntityId('preg'),
      patientId: existing?.patientId || 'patient_primary',
      isActive: existing ? Boolean(existing.isActive) : true,
      gestationalWeeksAtStart: synced.currentWeek,
      pregnancyStartedAt: nowIso,
      lmpDate: synced.lmpDate,
      eddDate: synced.eddDate,
      rhStatus: existing?.rhStatus || 'Not sure',
      isHighRisk: Boolean(existing?.isHighRisk),
      updatedAt: nowIso,
    };
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_PROFILE, next);
    return formatLocalProfile(next);
  },

  async getGuidance(week, { rhStatus = 'Not sure', isHighRisk = false } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      const qs = week ? `?week=${encodeURIComponent(clampWeek(week))}` : '';
      return apiRequest(`${API_ENDPOINTS.PREGNANCY_GUIDANCE}${qs}`);
    }
    const profile = await this.getProfile();
    return buildWeekGuidance(week ?? profile.currentWeek ?? 12, {
      rhStatus: rhStatus || profile.rhStatus || 'Not sure',
      isHighRisk: isHighRisk ?? profile.isHighRisk ?? false,
    });
  },

  async getVisits() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.PREGNANCY_VISITS);
      return Array.isArray(res?.visits) ? res.visits : [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.PREGNANCY_VISITS, []);
    return Array.isArray(list) ? list : [];
  },

  async toggleVisit({ visitCode, completed, visitDate = '', notes = '' }) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_VISITS_TOGGLE, {
        method: 'POST',
        body: JSON.stringify({ visitCode, completed: Boolean(completed), visitDate, notes }),
      });
    }
    const list = await this.getVisits();
    const nowIso = new Date().toISOString();
    const idx = list.findIndex((item) => item.visitCode === visitCode);
    let record;
    if (idx >= 0) {
      record = {
        ...list[idx],
        completed: Boolean(completed),
        visitDate: visitDate !== undefined ? visitDate : list[idx].visitDate,
        notes: notes !== undefined ? notes : list[idx].notes,
        updatedAt: nowIso,
      };
      list[idx] = record;
    } else {
      record = {
        id: createEntityId('pvis'),
        visitCode,
        completed: Boolean(completed),
        visitDate: visitDate || '',
        notes: notes || '',
        updatedAt: nowIso,
      };
      list.push(record);
    }
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_VISITS, list);
    return record;
  },

  async getSupplements(dateStr = toLocalDateString(new Date())) {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(`${API_ENDPOINTS.PREGNANCY_SUPPLEMENTS}?date=${encodeURIComponent(dateStr)}`);
      return Array.isArray(res?.supplements) ? res.supplements : [];
    }
    const map = await storageService.getItem(STORAGE_KEYS.PREGNANCY_SUPPLEMENTS, {});
    return Array.isArray(map?.[dateStr]) ? map[dateStr] : [];
  },

  async toggleSupplement({ date = toLocalDateString(new Date()), supplementCode, taken }) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_SUPPLEMENTS_TOGGLE, {
        method: 'POST',
        body: JSON.stringify({ date, supplementCode, taken: Boolean(taken) }),
      });
    }
    const map = (await storageService.getItem(STORAGE_KEYS.PREGNANCY_SUPPLEMENTS, {})) || {};
    const rows = Array.isArray(map[date]) ? [...map[date]] : [];
    const nowIso = new Date().toISOString();
    const idx = rows.findIndex((r) => r.supplementCode === supplementCode);
    let record;
    if (idx >= 0) {
      record = { ...rows[idx], taken: Boolean(taken), updatedAt: nowIso };
      rows[idx] = record;
    } else {
      record = {
        id: createEntityId('psup'),
        date,
        supplementCode,
        taken: Boolean(taken),
        updatedAt: nowIso,
      };
      rows.push(record);
    }
    map[date] = rows;
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_SUPPLEMENTS, map);
    return record;
  },

  async getSymptoms() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.PREGNANCY_SYMPTOMS);
      return Array.isArray(res?.symptoms) ? res.symptoms : [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.PREGNANCY_SYMPTOMS, []);
    return Array.isArray(list) ? list : [];
  },

  async logSymptoms({ gestationalWeek, symptoms = [], severity = 'Mild', notes = '' }) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_SYMPTOMS, {
        method: 'POST',
        body: JSON.stringify({ gestationalWeek, symptoms, severity, notes }),
      });
    }
    const profile = await this.getProfile();
    const week = clampWeek(gestationalWeek ?? profile.currentWeek ?? 12);
    const triage = evaluatePregnancySymptoms(symptoms, severity, week);
    const record = {
      id: createEntityId('psym'),
      gestationalWeek: week,
      symptoms,
      severity,
      triageLevel: triage.triageLevel,
      triageTitle: triage.title,
      triageSummary: triage.summary,
      actionLabel: triage.actionLabel,
      matchedFlags: triage.matchedFlags,
      disclaimer: triage.disclaimer,
      notes: notes || '',
      loggedAt: new Date().toISOString(),
    };
    const list = await this.getSymptoms();
    const next = [record, ...list].slice(0, 50);
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_SYMPTOMS, next);
    return record;
  },

  async getKickSessions() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.PREGNANCY_KICKS);
      return Array.isArray(res?.sessions) ? res.sessions : [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.PREGNANCY_KICKS, []);
    return Array.isArray(list) ? list : [];
  },

  async saveKickSession({
    gestationalWeek,
    kickCount = 0,
    durationSeconds = 0,
    reducedMovementFlag = null,
    startedAt = null,
    completedAt = null,
  }) {
    const nowIso = new Date().toISOString();
    const computedReduced =
      reducedMovementFlag !== null
        ? Boolean(reducedMovementFlag)
        : kickCount < 10 && durationSeconds >= 7200;

    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.PREGNANCY_KICKS, {
        method: 'POST',
        body: JSON.stringify({
          gestationalWeek,
          kickCount,
          durationSeconds,
          reducedMovementFlag: computedReduced,
          startedAt: startedAt || nowIso,
          completedAt: completedAt || nowIso,
        }),
      });
    }
    const profile = await this.getProfile();
    const record = {
      id: createEntityId('pkck'),
      gestationalWeek: clampWeek(gestationalWeek ?? profile.currentWeek ?? 28),
      kickCount: Number(kickCount) || 0,
      durationSeconds: Number(durationSeconds) || 0,
      reducedMovementFlag: computedReduced,
      startedAt: startedAt || nowIso,
      completedAt: completedAt || nowIso,
    };
    const list = await this.getKickSessions();
    const next = [record, ...list].slice(0, 30);
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_KICKS, next);
    return record;
  },
};
