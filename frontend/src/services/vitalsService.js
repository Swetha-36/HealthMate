/**
 * Unified Vitals & Biomarker persistence adapter (LOCAL AsyncStorage + REMOTE FastAPI).
 * Guarantees identical camelCase response shapes in both modes.
 */
import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import {
  VITAL_METRIC_MAP,
  VITALS_CLINICAL_DISCLAIMER,
  classifyVital,
  computeVitalsSummary,
  validateVitalInput,
} from '../utils/vitalsEngine';

function daysAgoIso(daysAgo, hour = 8, minute = 15) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function buildDemoVitalReadings() {
  const specs = [
    { metricType: 'BP', valuePrimary: 118, valueSecondary: 76, context: 'Resting', notes: 'Morning reading after medication', daysAgo: 1, hour: 8, min: 10 },
    { metricType: 'GLUCOSE', valuePrimary: 104, context: 'Fasting', notes: 'Improving fasting trend', daysAgo: 1, hour: 7, min: 30 },
    { metricType: 'HEART_RATE', valuePrimary: 72, context: 'Resting', notes: 'Calm resting pulse', daysAgo: 1, hour: 8, min: 12 },
    { metricType: 'SPO2', valuePrimary: 98, context: 'Resting', notes: 'Room air saturation', daysAgo: 1, hour: 8, min: 14 },
    { metricType: 'WEIGHT', valuePrimary: 65.9, context: '', notes: 'Morning weigh-in', daysAgo: 2, hour: 7, min: 20 },
    { metricType: 'BP', valuePrimary: 120, valueSecondary: 76, context: 'Resting', notes: 'Before breakfast', daysAgo: 4, hour: 8, min: 0 },
    { metricType: 'GLUCOSE', valuePrimary: 108, context: 'Fasting', notes: 'Light evening meal prior night', daysAgo: 5, hour: 7, min: 35 },
    { metricType: 'HEART_RATE', valuePrimary: 76, context: 'Resting', notes: 'After 15m rest', daysAgo: 6, hour: 9, min: 0 },
    { metricType: 'SPO2', valuePrimary: 98, context: 'Resting', notes: 'Routine check', daysAgo: 7, hour: 8, min: 20 },
    { metricType: 'BP', valuePrimary: 122, valueSecondary: 78, context: 'Resting', notes: 'Mid-week check', daysAgo: 8, hour: 8, min: 5 },
    { metricType: 'GLUCOSE', valuePrimary: 112, context: 'Fasting', notes: 'Baseline demo reading', daysAgo: 11, hour: 7, min: 40 },
    { metricType: 'BP', valuePrimary: 124, valueSecondary: 78, context: 'Resting', notes: 'Initial baseline reading', daysAgo: 12, hour: 8, min: 25 },
    { metricType: 'WEIGHT', valuePrimary: 66.4, context: '', notes: 'Baseline weight', daysAgo: 13, hour: 7, min: 25 },
  ];

  return specs.map((item, idx) => {
    const cls = classifyVital({
      metricType: item.metricType,
      valuePrimary: item.valuePrimary,
      valueSecondary: item.valueSecondary,
      context: item.context,
    });
    const ts = daysAgoIso(item.daysAgo, item.hour, item.min);
    return {
      id: `vit_seed_${idx + 1}`,
      patientId: 'patient_primary',
      metricType: item.metricType,
      valuePrimary: item.valuePrimary,
      valueSecondary: item.metricType === 'BP' ? item.valueSecondary : null,
      unit: VITAL_METRIC_MAP[item.metricType].unit,
      context: item.context,
      statusLevel: cls.statusLevel,
      statusLabel: cls.statusLabel,
      alertMessage: cls.alertMessage,
      pregnancyWarning: cls.pregnancyWarning,
      notes: item.notes,
      recordedAt: ts,
      createdAt: ts,
    };
  });
}

async function readLocalReadings() {
  const existing = await storageService.getItem(STORAGE_KEYS.VITALS, null);
  if (Array.isArray(existing)) return existing;
  const seeded = buildDemoVitalReadings();
  await storageService.setItem(STORAGE_KEYS.VITALS, seeded);
  return seeded;
}

export const vitalsService = {
  async getVitals({ metricType = null, days = 30 } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      const qs = new URLSearchParams();
      if (metricType) qs.set('metricType', metricType);
      if (days) qs.set('days', String(days));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiRequest(`${API_ENDPOINTS.VITALS}${suffix}`);
    }
    const all = await readLocalReadings();
    const sorted = [...all].sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );
    const agg = computeVitalsSummary(sorted);
    const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;
    const filtered = sorted.filter((r) => {
      if (metricType && r.metricType !== metricType) return false;
      if (cutoff && new Date(r.recordedAt).getTime() < cutoff) return false;
      return true;
    });
    return {
      readings: filtered,
      latestByMetric: agg.latestByMetric,
      summary: agg.summary,
    };
  },

  async logVital({
    metricType,
    valuePrimary,
    valueSecondary = null,
    context = '',
    notes = '',
    recordedAt = null,
    isPregnant = false,
  }) {
    const errMsg = validateVitalInput({ metricType, valuePrimary, valueSecondary });
    if (errMsg) {
      throw new Error(errMsg);
    }

    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.VITALS, {
        method: 'POST',
        body: JSON.stringify({
          metricType,
          valuePrimary: Number(valuePrimary),
          valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
          context: (context || '').trim() || null,
          notes: (notes || '').trim() || null,
          recordedAt: recordedAt || new Date().toISOString(),
        }),
      });
    }

    const cls = classifyVital({
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
      context,
      isPregnant,
    });
    const ts = recordedAt || new Date().toISOString();
    const record = {
      id: createEntityId('vit'),
      patientId: 'patient_primary',
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
      unit: VITAL_METRIC_MAP[metricType].unit,
      context: (context || '').trim(),
      statusLevel: cls.statusLevel,
      statusLabel: cls.statusLabel,
      alertMessage: cls.alertMessage,
      pregnancyWarning: cls.pregnancyWarning,
      notes: (notes || '').trim(),
      recordedAt: ts,
      createdAt: ts,
    };
    const current = await readLocalReadings();
    await storageService.setItem(STORAGE_KEYS.VITALS, [record, ...current]);
    return {
      reading: record,
      alert: {
        statusLevel: cls.statusLevel,
        statusLabel: cls.statusLabel,
        alertMessage: cls.alertMessage,
        pregnancyWarning: cls.pregnancyWarning,
        disclaimer: VITALS_CLINICAL_DISCLAIMER,
      },
    };
  },

  async deleteVital(readingId) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.VITAL_DETAIL(readingId), { method: 'DELETE' });
    }
    const current = await readLocalReadings();
    const next = current.filter((item) => item.id !== readingId);
    await storageService.setItem(STORAGE_KEYS.VITALS, next);
    return { deleted: true, id: readingId };
  },
};
