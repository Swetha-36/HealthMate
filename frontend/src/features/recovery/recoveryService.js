import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';

export const RECOVERY_DISCLAIMER =
  "Follow your hospital's written discharge summary and clinician instructions.";

export const RECOVERY_TEMPLATE_LIST = [
  {
    key: 'post_surgery',
    label: 'Post-Surgery Recovery',
    title: 'Post-Surgery Home Recovery',
    targetDays: 14,
    items: [
      { id: 'rec_1', category: 'medicine', title: 'Order discharge prescriptions', subtitle: 'Ensure pain & antibiotic course stocked for 14 days', dueLabel: 'Day 1', completed: false, deepLinkRoute: 'Pharmacy' },
      { id: 'rec_2', category: 'vitals', title: 'Log morning & evening vitals', subtitle: 'Track temperature, BP, and pulse twice daily', dueLabel: 'Daily', completed: false, deepLinkRoute: 'Vitals' },
      { id: 'rec_3', category: 'home_care', title: 'Arrange home nurse or physiotherapist', subtitle: 'Dressing check and guided mobility exercises', dueLabel: 'Day 2', completed: false, deepLinkRoute: 'HomeHealthcare' },
      { id: 'rec_4', category: 'diagnostics', title: 'Book Day-7 follow-up blood panel', subtitle: 'CBC & recovery markers before review', dueLabel: 'Day 7', completed: false, deepLinkRoute: 'Diagnostics' },
      { id: 'rec_5', category: 'appointment', title: 'Schedule 14-day surgeon follow-up', subtitle: 'Confirm incision healing & suture review', dueLabel: 'Day 14', completed: false, deepLinkRoute: 'Appointments' },
      { id: 'rec_6', category: 'lifestyle', title: 'Daily hydration & short indoor walk', subtitle: 'Follow hospital discharge mobility limits', dueLabel: 'Daily', completed: false, deepLinkRoute: null },
    ],
  },
  {
    key: 'cardiac_bp',
    label: 'Cardiac / BP Discharge Care',
    title: 'Cardiac & BP Discharge Care',
    targetDays: 14,
    items: [
      { id: 'rec_1', category: 'medicine', title: 'Stock cardiac & BP maintenance medicines', subtitle: 'Confirm zero missed doses with refill tracking', dueLabel: 'Day 1', completed: false, deepLinkRoute: 'Pharmacy' },
      { id: 'rec_2', category: 'vitals', title: 'Log seated BP & heart rate morning/night', subtitle: 'Bring 7-day trend to cardiologist review', dueLabel: 'Daily', completed: false, deepLinkRoute: 'Vitals' },
      { id: 'rec_3', category: 'diagnostics', title: 'Schedule Lipid Profile & Electrolytes', subtitle: '8–10 hr overnight fasting (water allowed)', dueLabel: 'Day 7', completed: false, deepLinkRoute: 'Diagnostics' },
      { id: 'rec_4', category: 'home_care', title: 'Arrange companion for follow-up visit', subtitle: 'Verified escort for hospital OPD visit', dueLabel: 'Day 10', completed: false, deepLinkRoute: 'HomeHealthcare' },
      { id: 'rec_5', category: 'appointment', title: 'Book 14-day cardiologist review', subtitle: 'Share Visit Brief & BP log trend', dueLabel: 'Day 14', completed: false, deepLinkRoute: 'Appointments' },
      { id: 'rec_6', category: 'lifestyle', title: 'Low-sodium meals & hydration check', subtitle: 'Follow clinician diet guidance', dueLabel: 'Daily', completed: false, deepLinkRoute: null },
    ],
  },
  {
    key: 'general_discharge',
    label: 'General Hospital Discharge',
    title: 'Hospital Discharge Recovery Plan',
    targetDays: 14,
    items: [
      { id: 'rec_1', category: 'medicine', title: 'Order discharge medicines', subtitle: 'Verify prescription attachment or callback', dueLabel: 'Day 1', completed: false, deepLinkRoute: 'Pharmacy' },
      { id: 'rec_2', category: 'vitals', title: 'Log daily blood pressure & glucose', subtitle: 'Monitor recovery stability from home', dueLabel: 'Daily', completed: false, deepLinkRoute: 'Vitals' },
      { id: 'rec_3', category: 'diagnostics', title: 'Book follow-up lab test', subtitle: 'Home sample collection via NABL lab', dueLabel: 'Day 5', completed: false, deepLinkRoute: 'Diagnostics' },
      { id: 'rec_4', category: 'home_care', title: 'Arrange home caretaker support if needed', subtitle: 'Daily meals, hydration & medicine reminders', dueLabel: 'Day 2', completed: false, deepLinkRoute: 'HomeHealthcare' },
      { id: 'rec_5', category: 'appointment', title: 'Schedule post-discharge doctor review', subtitle: 'Bring synced lab reports & discharge note', dueLabel: 'Day 10', completed: false, deepLinkRoute: 'Appointments' },
    ],
  },
];

function canUseRemote() {
  return isRemoteEnabled() && Boolean(getAuthToken());
}

function hydratePlan(plan) {
  const list = Array.isArray(plan.checklist) ? plan.checklist : [];
  const totalCount = list.length;
  const completedCount = list.filter((i) => i.completed).length;
  return {
    ...plan,
    checklist: list,
    completedCount,
    totalCount,
    completionPercent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
    status: totalCount > 0 && completedCount === totalCount ? 'completed' : 'active',
    disclaimer: RECOVERY_DISCLAIMER,
  };
}

export const recoveryService = {
  async getPlans() {
    if (canUseRemote()) {
      const res = await apiRequest(API_ENDPOINTS.RECOVERY_PLANS);
      return Array.isArray(res?.plans) ? res.plans : [];
    }
    const stored = await storageService.getItem(STORAGE_KEYS.RECOVERY_PLANS, []);
    return (Array.isArray(stored) ? stored : []).map(hydratePlan);
  },

  async createPlan(payload) {
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.RECOVERY_PLANS, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    const tpl =
      RECOVERY_TEMPLATE_LIST.find((t) => t.key === payload.templateKey) ||
      RECOVERY_TEMPLATE_LIST[2];
    const nowIso = new Date().toISOString();
    const plan = hydratePlan({
      id: createEntityId('rec'),
      familyMemberId: payload.familyMemberId || null,
      patientName: String(payload.patientName || 'Patient').trim(),
      title: String(payload.title || tpl.title).trim(),
      hospitalName: payload.hospitalName || '',
      dischargingDoctor: payload.dischargingDoctor || '',
      dischargeDate: payload.dischargeDate,
      targetDays: Number(payload.targetDays || tpl.targetDays || 14),
      checklist: payload.checklist || tpl.items.map((item) => ({ ...item })),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const existing = await storageService.getItem(STORAGE_KEYS.RECOVERY_PLANS, []);
    await storageService.setItem(STORAGE_KEYS.RECOVERY_PLANS, [
      plan,
      ...(Array.isArray(existing) ? existing : []),
    ]);
    return plan;
  },

  async toggleItem(planId, itemId, completed) {
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.RECOVERY_ITEM_TOGGLE(planId, itemId), {
        method: 'PATCH',
        body: JSON.stringify({ completed: Boolean(completed) }),
      });
    }
    const stored = await storageService.getItem(STORAGE_KEYS.RECOVERY_PLANS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((p) => p.id === planId);
    if (idx === -1) throw new Error('Recovery plan not found.');
    const current = list[idx];
    const nextChecklist = (current.checklist || []).map((item) =>
      item.id === itemId ? { ...item, completed: Boolean(completed) } : item
    );
    const updated = hydratePlan({
      ...current,
      checklist: nextChecklist,
      updatedAt: new Date().toISOString(),
    });
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.RECOVERY_PLANS, list);
    return updated;
  },
};
