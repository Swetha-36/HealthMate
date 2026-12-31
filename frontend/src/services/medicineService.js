import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { notificationService } from './notificationService';
import { medicineReminderService } from './medicineReminderService';
import {
  getPastDateRange,
  pad2,
  parseTime24,
  toLocalDateString,
} from '../utils/dateUtils';
import { validateMedicineForm } from '../utils/validators';
import { normalizeStockCount, normalizeThreshold } from '../utils/refillUtils';

const GRACE_WINDOW_MINUTES = 90;

function normalizeTimings(timings) {
  const unique = new Set();
  (timings || []).forEach((t) => {
    const parsed = parseTime24(t);
    if (parsed) unique.add(parsed.normalized);
  });
  return Array.from(unique).sort();
}

function makeDoseKey(medicineId, date, scheduledTime) {
  return `${medicineId}__${date}__${scheduledTime}`;
}

function getCurrentMinutesOfDay(now = new Date()) {
  return now.getHours() * 60 + now.getMinutes();
}

function timeToMinutes(timeStr) {
  const parsed = parseTime24(timeStr);
  if (!parsed) return 0;
  return parsed.hour * 60 + parsed.minute;
}

export const medicineService = {
  async getAllMedicines() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.MEDICINES);
      return Array.isArray(res) ? res : res?.medicines || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.MEDICINES, []);
    if (!Array.isArray(list)) return [];
    return list.map((m) => ({
      ...m,
      patientId: m.patientId || 'patient_primary',
    }));
  },

  async getMedicines({ patientId = 'patient_primary' } = {}) {
    if (isRemoteEnabled()) {
      if (!getAuthToken()) return [];
      const query = patientId && !['ALL', 'patient_primary'].includes(patientId)
        ? '?patientId=' + encodeURIComponent(patientId) : '';
      const result = await apiRequest(API_ENDPOINTS.MEDICINES + query);
      return Array.isArray(result) ? result : result.medicines || [];
    }
    const all = await this.getAllMedicines();
    if (!patientId || patientId === 'ALL') return all;
    return all.filter((m) => (m.patientId || 'patient_primary') === patientId);
  },

  async getMedicineById(id) {
    const list = await this.getAllMedicines();
    return list.find((m) => m.id === id) || null;
  },

  async addMedicine(input) {
    const validation = validateMedicineForm(input);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    const targetPatientId = input.patientId || 'patient_primary';
    const existingAll = await this.getAllMedicines();
    const normalizedName = input.name.trim().toLowerCase();
    const normalizedDosage = input.dosage.trim().toLowerCase();

    const duplicate = existingAll.find(
      (m) =>
        (m.patientId || 'patient_primary') === targetPatientId &&
        m.status === 'Active' &&
        m.name.trim().toLowerCase() === normalizedName &&
        m.dosage.trim().toLowerCase() === normalizedDosage
    );

    if (duplicate) {
      const err = new Error(
        `An active medicine "${duplicate.name}" (${duplicate.dosage}) already exists for this patient.`
      );
      err.validationErrors = {
        name: `Active medicine "${duplicate.name}" with dosage "${duplicate.dosage}" already exists.`,
      };
      throw err;
    }

    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.MEDICINES, {
        method: 'POST',
        body: JSON.stringify({
          patientId: input.patientId && input.patientId !== 'patient_primary' ? input.patientId : undefined,
          name: input.name.trim(),
          category: input.category || 'Other',
          dosage: input.dosage.trim(),
          type: input.type,
          frequency: input.frequency || 'Once daily',
          timings: normalizeTimings(input.timings),
          startDate: input.startDate.trim(),
          endDate: input.endDate ? input.endDate.trim() : '',
          foodInstruction: input.foodInstruction || 'No instruction',
          instructions: (input.instructions || '').trim(),
          prescriptionAttachment: input.prescriptionAttachment || null,
          pillsRemaining: normalizeStockCount(input.pillsRemaining),
          refillThreshold: normalizeThreshold(input.refillThreshold, 5),
        }),
      });
      const created = res?.medicine || res;
      const scheduling = await notificationService.scheduleMedicineRemindersDetailed(created);
      return { ...created, _schedulingResult: scheduling };
    }

    const now = new Date().toISOString();
    const medicine = {
      id: createEntityId('med'),
      patientId: targetPatientId,
      name: input.name.trim(),
      category: input.category || 'Other',
      dosage: input.dosage.trim(),
      type: input.type,
      frequency: input.frequency || 'Once daily',
      timings: normalizeTimings(input.timings),
      startDate: input.startDate.trim(),
      endDate: input.endDate ? input.endDate.trim() : '',
      foodInstruction: input.foodInstruction || 'No instruction',
      instructions: (input.instructions || '').trim(),
      prescriptionAttachment: input.prescriptionAttachment || null,
      pillsRemaining: normalizeStockCount(input.pillsRemaining),
      refillThreshold: normalizeThreshold(input.refillThreshold, 5),
      status: 'Active',
      notificationIds: [],
      createdAt: now,
      updatedAt: now,
    };

    const scheduling = await notificationService.scheduleMedicineRemindersDetailed(medicine);
    medicine.notificationIds = scheduling.notificationIds;

    const updated = [medicine, ...existingAll];
    await storageService.setItem(STORAGE_KEYS.MEDICINES, updated);

    return { ...medicine, _schedulingResult: scheduling };
  },

  async updateMedicine(id, input) {
    const validation = validateMedicineForm(input);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    const existingAll = await this.getAllMedicines();
    const current = existingAll.find((m) => m.id === id);
    if (!current) throw new Error('Medicine not found');

    if (isRemoteEnabled() && getAuthToken()) {
      await notificationService.cancelMedicineNotifications(id, current.notificationIds);
      const res = await apiRequest(API_ENDPOINTS.MEDICINE_DETAIL(id), {
        method: 'PUT',
        body: JSON.stringify({
          name: input.name.trim(),
          category: input.category || current.category,
          dosage: input.dosage.trim(),
          type: input.type,
          frequency: input.frequency || current.frequency,
          timings: normalizeTimings(input.timings),
          startDate: input.startDate.trim(),
          endDate: input.endDate ? input.endDate.trim() : '',
          foodInstruction: input.foodInstruction || 'No instruction',
          instructions: (input.instructions || '').trim(),
          prescriptionAttachment:
            input.prescriptionAttachment !== undefined
              ? input.prescriptionAttachment
              : current.prescriptionAttachment,
          ...(input.pillsRemaining !== undefined
            ? { pillsRemaining: normalizeStockCount(input.pillsRemaining) }
            : {}),
          ...(input.refillThreshold !== undefined
            ? { refillThreshold: normalizeThreshold(input.refillThreshold, 5) }
            : {}),
        }),
      });
      const updatedRemote = res?.medicine || res;
      const scheduling =
        updatedRemote.status === 'Active'
          ? await notificationService.scheduleMedicineRemindersDetailed(updatedRemote)
          : { notificationIds: [], scheduledCount: 0, permissionGranted: true, reason: 'Discontinued' };
      return { ...updatedRemote, _schedulingResult: scheduling };
    }

    const targetPatientId = input.patientId || current.patientId || 'patient_primary';
    const normalizedName = input.name.trim().toLowerCase();
    const normalizedDosage = input.dosage.trim().toLowerCase();

    const duplicate = existingAll.find(
      (m) =>
        m.id !== id &&
        (m.patientId || 'patient_primary') === targetPatientId &&
        m.status === 'Active' &&
        m.name.trim().toLowerCase() === normalizedName &&
        m.dosage.trim().toLowerCase() === normalizedDosage
    );

    if (duplicate) {
      const err = new Error('Duplicate active medicine');
      err.validationErrors = {
        name: `Another active record for "${duplicate.name}" (${duplicate.dosage}) already exists.`,
      };
      throw err;
    }

    // Cancel all old notifications for this medicine before rescheduling
    await notificationService.cancelMedicineNotifications(id, current.notificationIds);

    const updatedMed = {
      ...current,
      patientId: targetPatientId,
      name: input.name.trim(),
      category: input.category || current.category,
      dosage: input.dosage.trim(),
      type: input.type,
      frequency: input.frequency || current.frequency,
      timings: normalizeTimings(input.timings),
      startDate: input.startDate.trim(),
      endDate: input.endDate ? input.endDate.trim() : '',
      foodInstruction: input.foodInstruction || 'No instruction',
      instructions: (input.instructions || '').trim(),
      prescriptionAttachment:
        input.prescriptionAttachment !== undefined
          ? input.prescriptionAttachment
          : current.prescriptionAttachment,
      pillsRemaining:
        input.pillsRemaining !== undefined
          ? normalizeStockCount(input.pillsRemaining)
          : current.pillsRemaining ?? null,
      refillThreshold:
        input.refillThreshold !== undefined
          ? normalizeThreshold(input.refillThreshold, 5)
          : current.refillThreshold ?? 5,
      updatedAt: new Date().toISOString(),
      notificationIds: [],
    };

    let scheduling = {
      notificationIds: [],
      scheduledCount: 0,
      permissionGranted: true,
      reason: 'Medicine is discontinued.',
    };

    if (updatedMed.status === 'Active') {
      scheduling = await notificationService.scheduleMedicineRemindersDetailed(updatedMed);
      updatedMed.notificationIds = scheduling.notificationIds;
    }

    const nextList = existingAll.map((m) => (m.id === id ? updatedMed : m));
    await storageService.setItem(STORAGE_KEYS.MEDICINES, nextList);
    await medicineReminderService.syncMedicineRemindersOnUpdate(updatedMed);
    return { ...updatedMed, _schedulingResult: scheduling };
  },

  async discontinueMedicine(id) {
    if (isRemoteEnabled() && getAuthToken()) {
      await notificationService.cancelMedicineNotifications(id);
      await medicineReminderService.removePendingRemindersForMedicine(id);
      const res = await apiRequest(API_ENDPOINTS.MEDICINE_DISCONTINUE(id), { method: 'POST' });
      return res?.medicine || res;
    }
    const existing = await this.getAllMedicines();
    const current = existing.find((m) => m.id === id);
    if (!current) throw new Error('Medicine not found');

    await notificationService.cancelMedicineNotifications(id, current.notificationIds);
    await medicineReminderService.removePendingRemindersForMedicine(id);

    const nextList = existing.map((m) =>
      m.id === id
        ? {
            ...m,
            status: 'Discontinued',
            discontinuedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            notificationIds: [],
          }
        : m
    );
    await storageService.setItem(STORAGE_KEYS.MEDICINES, nextList);
    return nextList.find((m) => m.id === id);
  },

  async reactivateMedicine(id) {
    const existing = await this.getAllMedicines();
    const current = existing.find((m) => m.id === id);
    if (!current) throw new Error('Medicine not found');

    const reactivated = {
      ...current,
      status: 'Active',
      discontinuedAt: null,
      updatedAt: new Date().toISOString(),
      notificationIds: [],
    };
    const scheduling = await notificationService.scheduleMedicineRemindersDetailed(reactivated);
    reactivated.notificationIds = scheduling.notificationIds;

    const nextList = existing.map((m) => (m.id === id ? reactivated : m));
    await storageService.setItem(STORAGE_KEYS.MEDICINES, nextList);
    return { ...reactivated, _schedulingResult: scheduling };
  },

  async deleteMedicine(id) {
    if (isRemoteEnabled() && getAuthToken()) {
      await notificationService.cancelMedicineNotifications(id);
      await medicineReminderService.removePendingRemindersForMedicine(id);
      await apiRequest(API_ENDPOINTS.MEDICINE_DETAIL(id), { method: 'DELETE' });
      return this.getAllMedicines();
    }
    const existing = await this.getAllMedicines();
    const current = existing.find((m) => m.id === id);
    if (!current) throw new Error('Medicine not found');

    await notificationService.cancelMedicineNotifications(id, current.notificationIds);
    await medicineReminderService.removePendingRemindersForMedicine(id);

    const updated = existing.filter((m) => m.id !== id);
    await storageService.setItem(STORAGE_KEYS.MEDICINES, updated);
    return updated;
  },

  // --- Intake History & Scheduling ---

  async getIntakeRecords({ patientId = null } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      const qs = patientId && patientId !== 'patient_primary' && patientId !== 'ALL' ? `?patientId=${encodeURIComponent(patientId)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.MEDICINE_ADHERENCE}${qs}`);
      return Array.isArray(res) ? res : res?.logs || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.INTAKES, []);
    const normalized = Array.isArray(list)
      ? list.map((r) => ({ ...r, patientId: r.patientId || 'patient_primary' }))
      : [];
    if (!patientId || patientId === 'ALL') return normalized;
    return normalized.filter((r) => r.patientId === patientId);
  },

  /**
   * Computes all scheduled doses for a given calendar date (YYYY-MM-DD),
   * merging active/historically-applicable medicines with saved intake records.
   * Never marks an unanswered dose as Taken.
   */
  async getScheduleForDate(
    dateStr = toLocalDateString(new Date()),
    { patientId = 'patient_primary', includeDiscontinuedForPast = true } = {}
  ) {
    const [medicines, intakes] = await Promise.all([
      this.getMedicines({ patientId }),
      this.getIntakeRecords({ patientId }),
    ]);

    const todayStr = toLocalDateString(new Date());
    const nowMinutes = getCurrentMinutesOfDay(new Date());

    const intakeMap = new Map();
    intakes.forEach((record) => {
      intakeMap.set(makeDoseKey(record.medicineId, record.date, record.scheduledTime), record);
    });

    const doses = [];

    medicines.forEach((med) => {
      if (med.startDate && dateStr < med.startDate) return;
      if (med.endDate && dateStr > med.endDate) return;

      if (med.status !== 'Active') {
        if (!includeDiscontinuedForPast || dateStr >= todayStr) return;
        if (med.discontinuedAt && toLocalDateString(new Date(med.discontinuedAt)) <= dateStr) {
          return;
        }
      }

      (med.timings || []).forEach((timeStr) => {
        const key = makeDoseKey(med.id, dateStr, timeStr);
        const saved = intakeMap.get(key);
        const slotMinutes = timeToMinutes(timeStr);

        let computedStatus = 'Scheduled';
        if (saved && saved.status) {
          computedStatus =
            saved.status === 'Unconfirmed' && saved.snoozedUntil ? 'Snoozed' : saved.status;
        } else if (dateStr < todayStr) {
          computedStatus = 'Missed';
        } else if (dateStr === todayStr) {
          if (nowMinutes < slotMinutes) {
            computedStatus = 'Scheduled';
          } else if (nowMinutes <= slotMinutes + GRACE_WINDOW_MINUTES) {
            computedStatus = 'Pending';
          } else {
            computedStatus = 'Unconfirmed';
          }
        }

        doses.push({
          doseKey: key,
          patientId: med.patientId || 'patient_primary',
          medicineId: med.id,
          medicineName: med.name,
          category: med.category,
          dosage: med.dosage,
          type: med.type,
          foodInstruction: med.foodInstruction,
          instructions: med.instructions,
          date: dateStr,
          scheduledTime: timeStr,
          status: computedStatus,
          actionAt: saved?.actionAt || null,
          snoozedUntil: saved?.snoozedUntil || null,
          note: saved?.note || '',
        });
      });
    });

    return doses.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
  },

  async recordDoseStatus({
    patientId = null,
    medicineId,
    medicineName,
    dosage,
    date,
    scheduledTime,
    status,
    note = '',
  }) {
    const validStatuses = ['Scheduled', 'Taken', 'Skipped', 'Missed', 'Unconfirmed'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid intake status: ${status}`);
    }

    if (isRemoteEnabled() && getAuthToken()) {
      const apiStatus = status === 'Scheduled' ? 'Upcoming' : status === 'Unconfirmed' ? 'Pending' : status;
      const res = await apiRequest(API_ENDPOINTS.MEDICINE_DOSES(medicineId), {
        method: 'POST',
        body: JSON.stringify({
          date,
          scheduledTime,
          status: apiStatus,
          notes: note,
        }),
      });
      return res?.dose || res;
    }

    const med = patientId ? null : await this.getMedicineById(medicineId);
    const resolvedPatientId = patientId || med?.patientId || 'patient_primary';

    const intakes = await this.getIntakeRecords();
    const key = makeDoseKey(medicineId, date, scheduledTime);
    const nowIso = new Date().toISOString();

    const existingIndex = intakes.findIndex(
      (r) => makeDoseKey(r.medicineId, r.date, r.scheduledTime) === key
    );

    const prevStatus = existingIndex >= 0 ? intakes[existingIndex].status : null;
    const record = {
      id: existingIndex >= 0 ? intakes[existingIndex].id : createEntityId('intake'),
      patientId: resolvedPatientId,
      medicineId,
      medicineName,
      dosage,
      date,
      scheduledTime,
      status,
      note,
      actionAt: nowIso,
      snoozedUntil: null,
    };

    const next = [...intakes];
    if (existingIndex >= 0) {
      next[existingIndex] = record;
    } else {
      next.unshift(record);
    }

    await storageService.setItem(STORAGE_KEYS.INTAKES, next);

    // Auto-decrement tracked stock once when a dose transitions into Taken.
    if (status === 'Taken' && prevStatus !== 'Taken') {
      const allMeds = await this.getAllMedicines();
      const targetIdx = allMeds.findIndex((m) => m.id === medicineId);
      if (targetIdx >= 0) {
        const targetMed = allMeds[targetIdx];
        const currentStock = normalizeStockCount(targetMed.pillsRemaining);
        if (currentStock !== null && currentStock > 0) {
          const nextStock = Math.max(0, currentStock - 1);
          const threshold = normalizeThreshold(targetMed.refillThreshold, 5);
          allMeds[targetIdx] = {
            ...targetMed,
            pillsRemaining: nextStock,
            updatedAt: nowIso,
          };
          await storageService.setItem(STORAGE_KEYS.MEDICINES, allMeds);
          if (nextStock <= threshold) {
            await notificationService
              .addNotification({
                type: 'REFILL_ALERT',
                title: nextStock === 0 ? `Out of stock: ${targetMed.name}` : `Low stock: ${targetMed.name}`,
                body:
                  nextStock === 0
                    ? '0 doses remaining. Restock to stay on schedule.'
                    : `${nextStock} dose${nextStock === 1 ? '' : 's'} left. Consider refilling soon.`,
                relatedId: targetMed.id,
                dedupeKey: `refill_${targetMed.id}_${nextStock}`,
              })
              .catch(() => {});
          }
        }
      }
    }

    return record;
  },

  async restockMedicine(id, { addCount = 30, setCount = null } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      const body =
        setCount !== null && setCount !== undefined
          ? { setCount: normalizeStockCount(setCount) ?? 0 }
          : { addCount: Math.max(1, Math.floor(Number(addCount) || 30)) };
      const res = await apiRequest(API_ENDPOINTS.MEDICINE_REFILL(id), {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return res?.medicine || res;
    }

    const allMeds = await this.getAllMedicines();
    const idx = allMeds.findIndex((m) => m.id === id);
    if (idx < 0) throw new Error('Medicine not found');
    const current = allMeds[idx];
    const base = normalizeStockCount(current.pillsRemaining) ?? 0;
    const nextStock =
      setCount !== null && setCount !== undefined
        ? normalizeStockCount(setCount) ?? 0
        : base + Math.max(1, Math.floor(Number(addCount) || 30));
    const updated = {
      ...current,
      pillsRemaining: nextStock,
      updatedAt: new Date().toISOString(),
    };
    allMeds[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.MEDICINES, allMeds);
    return updated;
  },

  async snoozeDose(dose, delayMinutes = 15) {
    const mins = Math.max(
      0,
      Number.isFinite(Number(delayMinutes)) ? Math.round(Number(delayMinutes)) : 15
    );
    const key = makeDoseKey(dose.medicineId, dose.date, dose.scheduledTime);
    const snoozeTarget = new Date(Date.now() + (mins === 0 ? 1500 : mins * 60 * 1000));
    const snoozedUntilText = `${pad2(snoozeTarget.getHours())}:${pad2(snoozeTarget.getMinutes())}`;
    const noteText = mins === 0 ? 'Snoozed — remind immediately' : `Snoozed for ${mins} min`;

    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.MEDICINE_DOSES(dose.medicineId), {
        method: 'POST',
        body: JSON.stringify({
          date: dose.date,
          scheduledTime: dose.scheduledTime,
          status: 'Snoozed',
          snoozeMinutes: mins,
          notes: noteText,
        }),
      });
      const reminderResult = await notificationService.scheduleSnoozeReminder(dose, mins);
      return { record: res?.dose || res, reminderResult };
    }

    const intakes = await this.getIntakeRecords();
    const existingIndex = intakes.findIndex(
      (r) => makeDoseKey(r.medicineId, r.date, r.scheduledTime) === key
    );

    // Keep as Snoozed/Unconfirmed — never mark Taken on snooze
    const record = {
      id: existingIndex >= 0 ? intakes[existingIndex].id : createEntityId('intake'),
      patientId: dose.patientId || 'patient_primary',
      medicineId: dose.medicineId,
      medicineName: dose.medicineName,
      dosage: dose.dosage,
      date: dose.date,
      scheduledTime: dose.scheduledTime,
      status: 'Unconfirmed',
      note: noteText,
      actionAt: new Date().toISOString(),
      snoozeMinutes: mins,
      snoozedUntil: snoozedUntilText,
      snoozedUntilAt: snoozeTarget.toISOString(),
    };

    const next = [...intakes];
    if (existingIndex >= 0) {
      next[existingIndex] = record;
    } else {
      next.unshift(record);
    }

    await storageService.setItem(STORAGE_KEYS.INTAKES, next);
    const reminderResult = await notificationService.scheduleSnoozeReminder(dose, mins);

    return { record, reminderResult };
  },

  /**
   * Reconciles overdue doses so Notification Center surfaces Missed / Unconfirmed alerts
   * without falsely marking anything as Taken.
   */
  async reconcileMissedAndUnconfirmedAlerts() {
    const todayStr = toLocalDateString(new Date());
    const yesterdayStr = getPastDateRange(2)[0];

    const [todayDoses, yesterdayDoses] = await Promise.all([
      this.getScheduleForDate(todayStr),
      this.getScheduleForDate(yesterdayStr),
    ]);

    for (const dose of todayDoses) {
      if (dose.status === 'Unconfirmed') {
        await notificationService.addNotification({
          type: 'MEDICINE_REMINDER',
          title: `Unconfirmed Dose: ${dose.medicineName}`,
          body: `Scheduled at ${dose.scheduledTime} (${dose.dosage}). Please confirm if taken or skipped.`,
          relatedId: dose.medicineId,
          dedupeKey: `unconfirmed_${dose.doseKey}`,
          meta: { date: dose.date, scheduledTime: dose.scheduledTime },
        });
      }
    }

    for (const dose of yesterdayDoses) {
      if (dose.status === 'Missed') {
        await notificationService.addNotification({
          type: 'MISSED_DOSE',
          title: `Missed Medicine Alert: ${dose.medicineName}`,
          body: `Dose scheduled yesterday at ${dose.scheduledTime} (${dose.dosage}) was not confirmed.`,
          relatedId: dose.medicineId,
          dedupeKey: `missed_${dose.doseKey}`,
          meta: { date: dose.date, scheduledTime: dose.scheduledTime },
        });
      }
    }
  },

  /**
   * Calculates adherence statistics and per-day chart data from real stored schedules & intakes.
   * period: 'daily' (1 day) | 'weekly' (7 days) | 'monthly' (30 days)
   */
  async getAdherenceReport(period = 'weekly', { patientId = 'patient_primary' } = {}) {
    const daysCount = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
    const dates = getPastDateRange(daysCount);
    const dailyBreakdown = [];

    let taken = 0;
    let skipped = 0;
    let missed = 0;
    let unconfirmed = 0;
    let scheduledFuture = 0;
    const allLogs = [];

    for (const d of dates) {
      const dayDoses = await this.getScheduleForDate(d, { patientId });
      let dayTaken = 0;
      let daySkipped = 0;
      let dayMissed = 0;
      let dayUnconfirmed = 0;
      let dayActionable = 0;

      dayDoses.forEach((dose) => {
        if (dose.status === 'Taken') {
          taken += 1;
          dayTaken += 1;
          dayActionable += 1;
        } else if (dose.status === 'Skipped') {
          skipped += 1;
          daySkipped += 1;
          dayActionable += 1;
        } else if (dose.status === 'Missed') {
          missed += 1;
          dayMissed += 1;
          dayActionable += 1;
        } else if (dose.status === 'Unconfirmed' || dose.status === 'Snoozed') {
          unconfirmed += 1;
          dayUnconfirmed += 1;
          dayActionable += 1;
        } else {
          scheduledFuture += 1;
        }
        allLogs.push(dose);
      });

      dailyBreakdown.push({
        date: d,
        taken: dayTaken,
        skipped: daySkipped,
        missed: dayMissed,
        unconfirmed: dayUnconfirmed,
        totalDue: dayActionable,
        adherencePct: dayActionable > 0 ? Math.round((dayTaken / dayActionable) * 100) : null,
      });
    }

    const totalDue = taken + skipped + missed + unconfirmed;
    const adherencePercentage = totalDue > 0 ? Math.round((taken / totalDue) * 100) : 0;

    return {
      period,
      dates,
      summary: {
        taken,
        skipped,
        missed,
        unconfirmed,
        scheduledFuture,
        totalDue,
        adherencePercentage,
      },
      dailyBreakdown,
      logs: allLogs.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.scheduledTime.localeCompare(a.scheduledTime);
      }),
    };
  },

  /**
   * Computes adherence statistics and dose history for a single medicine over recent days.
   */
  async getMedicineHistoryStats(medicineId, daysCount = 14) {
    const med = await this.getMedicineById(medicineId);
    const patientId = med?.patientId || 'patient_primary';
    const dates = getPastDateRange(daysCount);
    let taken = 0;
    let skipped = 0;
    let missed = 0;
    let unconfirmed = 0;
    const logs = [];

    for (const d of dates) {
      const dayDoses = await this.getScheduleForDate(d, { patientId });
      dayDoses
        .filter((dose) => dose.medicineId === medicineId)
        .forEach((dose) => {
          if (dose.status === 'Taken') taken += 1;
          else if (dose.status === 'Skipped') skipped += 1;
          else if (dose.status === 'Missed') missed += 1;
          else if (dose.status === 'Unconfirmed' || dose.status === 'Snoozed') unconfirmed += 1;
          logs.push(dose);
        });
    }

    const totalDue = taken + skipped + missed + unconfirmed;
    const adherencePercentage = totalDue > 0 ? Math.round((taken / totalDue) * 100) : 0;

    return {
      summary: { taken, skipped, missed, unconfirmed, totalDue, adherencePercentage },
      logs: logs.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.scheduledTime.localeCompare(a.scheduledTime);
      }),
    };
  },
};
