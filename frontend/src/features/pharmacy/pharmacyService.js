import {
  API_ENDPOINTS,
  apiRequest,
  buildMutationHeaders,
  isRemoteEnabled,
} from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  buildRefillSuggestionsLocal,
  buildTimelineSteps,
  computeCartTotals,
  estimateMedicinePricing,
  PARTNER_PHARMACIES,
  PHARMACY_STATUS_SEQUENCE,
} from './pharmacyCatalog.js';

export function isLocalPharmacySimulationAllowed() {
  return !isRemoteEnabled();
}

export function isActiveOrder(order) {
  return Boolean(
    order &&
      order.status !== 'delivered' &&
      order.status !== 'cancelled' &&
      order.status !== 'rejected'
  );
}

export const pharmacyService = {
  async getRefillSuggestions(medicines = [], familySnapshot = null) {
    if (isRemoteEnabled()) {
      // Never silently substitute local data when REMOTE mode is active.
      return apiRequest(API_ENDPOINTS.PHARMACY_REFILL_SUGGESTIONS);
    }
    return buildRefillSuggestionsLocal(medicines, familySnapshot);
  },

  async getPartnerPharmacies({ city = '', query = '', itemNames = [] } = {}) {
    if (isRemoteEnabled()) {
      const qs = new URLSearchParams();
      if (city) qs.set('city', city);
      if (query) qs.set('query', query);
      if (itemNames.length > 0) qs.set('items', itemNames.join(','));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.PHARMACY_PARTNERS}${suffix}`);
      return Array.isArray(res?.partners) ? res.partners : [];
    }
    const term = String(query || '').trim().toLowerCase();
    const list = PARTNER_PHARMACIES.filter((p) => {
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.area.toLowerCase().includes(term) ||
        p.licenseNumber.toLowerCase().includes(term)
      );
    }).map((p) => {
      const itemPrices = {};
      for (const name of itemNames) {
        itemPrices[name] = estimateMedicinePricing(name, p.id);
      }
      return { ...p, itemPrices };
    });
    return list.sort((a, b) => a.distanceKm - b.distanceKm);
  },

  async getOrders(statusFilter = 'all') {
    if (isRemoteEnabled()) {
      const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.PHARMACY_ORDERS}${qs}`);
      return Array.isArray(res?.orders) ? res.orders : [];
    }
    const stored = await storageService.getItem(STORAGE_KEYS.PHARMACY_ORDERS, []);
    const list = Array.isArray(stored) ? stored : [];
    const filtered = statusFilter === 'active' ? list.filter(isActiveOrder) : list;
    return filtered
      .map((o) => ({ ...o, timelineSteps: buildTimelineSteps(o) }))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  },

  async getOrderDetail(orderId) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PHARMACY_ORDER_DETAIL(orderId));
    }
    const stored = await storageService.getItem(STORAGE_KEYS.PHARMACY_ORDERS, []);
    const found = (Array.isArray(stored) ? stored : []).find((o) => o.id === orderId);
    if (!found) throw new Error('Pharmacy order not found.');
    return { ...found, timelineSteps: buildTimelineSteps(found) };
  },

  async createOrder(payload) {
    const items = Array.isArray(payload?.items) ? payload.items : [];
    if (items.length === 0) {
      throw new Error('Add at least one medicine to your refill cart.');
    }
    const requiresRx = items.some((it) => it.rxRequired !== false);
    const hasProof = Boolean(
      payload?.prescriptionRecordId ||
        payload?.prescriptionAttachmentUri ||
        payload?.pharmacistCallbackRequested
    );
    if (requiresRx && !hasProof) {
      throw new Error(
        'Prescription verification required: attach a prescription or request a licensed pharmacist callback.'
      );
    }

    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PHARMACY_ORDERS, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const partner =
      PARTNER_PHARMACIES.find((p) => p.id === payload.pharmacyId) || PARTNER_PHARMACIES[0];
    const totals = computeCartTotals({
      items,
      partner,
      isRecurring: Boolean(payload.isRecurring),
    });
    const nowIso = new Date().toISOString();
    const orderNumber = `HM-RX-${Math.floor(1000 + Math.random() * 9000)}`;
    const normalizedItems = items.map((item) => {
      const est = estimateMedicinePricing(item.medicineName, partner.id);
      const qty = Math.max(1, Number(item.packQuantity || 1));
      const unitPrice = Number(item.unitPriceInr || est.unitPriceInr);
      return {
        id: createEntityId('rxitem'),
        medicineId: item.medicineId || null,
        medicineName: String(item.medicineName).trim(),
        dosage: item.dosage || '',
        rxRequired: item.rxRequired !== false,
        packQuantity: qty,
        unitsPerPack: Number(item.unitsPerPack || est.unitsPerPack || 15),
        unitPriceInr: unitPrice,
        lineTotalInr: Math.round(unitPrice * qty * 100) / 100,
      };
    });

    const order = {
      id: createEntityId('rxord'),
      orderNumber,
      patientScope: payload.patientScope || 'self',
      familyMemberId: payload.familyMemberId || null,
      recipientName: String(payload.recipientName || 'You').trim(),
      deliveryCity: String(payload.deliveryCity || 'Hyderabad').trim(),
      deliveryAddress: String(payload.deliveryAddress || '').trim(),
      recipientPhone: String(payload.recipientPhone || '').trim(),
      pharmacyId: partner.id,
      pharmacyName: partner.name,
      pharmacyLicense: partner.licenseNumber,
      pharmacyPhone: partner.phone,
      prescriptionRecordId: payload.prescriptionRecordId || null,
      prescriptionAttachmentUri: payload.prescriptionAttachmentUri || null,
      pharmacistCallbackRequested: Boolean(payload.pharmacistCallbackRequested),
      status: 'placed',
      version: 1,
      nextOwner: `${partner.name} (LOCAL simulation)`,
      paymentMethod: payload.paymentMethod || 'upi',
      ...totals,
      etaMinutes: partner.etaMinutes,
      courierName: null,
      courierPhone: null,
      stockRestocked: false,
      hasReconciliationIssue: false,
      invoiceAvailable: false,
      invoiceRecordId: null,
      isRecurring: Boolean(payload.isRecurring),
      recurringIntervalDays: payload.isRecurring ? Number(payload.recurringIntervalDays || 30) : null,
      notes: payload.notes || '',
      createdAt: nowIso,
      updatedAt: nowIso,
      deliveredAt: null,
      items: normalizedItems,
    };
    order.timelineSteps = buildTimelineSteps(order);

    const existing = await storageService.getItem(STORAGE_KEYS.PHARMACY_ORDERS, []);
    const next = [order, ...(Array.isArray(existing) ? existing : [])];
    await storageService.setItem(STORAGE_KEYS.PHARMACY_ORDERS, next);
    return order;
  },

  async advanceOrderStatus(orderId) {
    if (isRemoteEnabled()) {
      throw new Error(
        'Patients cannot advance pharmacy order status. Authorized pharmacy staff must fulfill orders.'
      );
    }

    const stored = await storageService.getItem(STORAGE_KEYS.PHARMACY_ORDERS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error('Pharmacy order not found.');

    const current = list[idx];
    if (current.status === 'cancelled') {
      throw new Error('Cancelled orders cannot be advanced.');
    }
    if (current.status === 'delivered') {
      return { ...current, timelineSteps: buildTimelineSteps(current), restockedMedicines: [] };
    }

    const stepIdx = Math.max(0, PHARMACY_STATUS_SEQUENCE.indexOf(current.status));
    const nextStatus = PHARMACY_STATUS_SEQUENCE[Math.min(stepIdx + 1, PHARMACY_STATUS_SEQUENCE.length - 1)];
    const nowIso = new Date().toISOString();
    const etaMap = {
      pharmacist_verified: Math.max(14, Number(current.etaMinutes || 25) - 4),
      packed: Math.max(10, Number(current.etaMinutes || 25) - 8),
      out_for_delivery: Math.max(6, Math.min(18, Number(current.etaMinutes || 25) - 10)),
      delivered: 0,
    };

    const updated = {
      ...current,
      status: nextStatus,
      etaMinutes: etaMap[nextStatus] ?? current.etaMinutes,
      updatedAt: nowIso,
    };

    const restockedMedicines = [];
    if (nextStatus === 'delivered' && !updated.stockRestocked) {
      // Atomic idempotent stock restock inside LOCAL medicines store
      const meds = await storageService.getItem(STORAGE_KEYS.MEDICINES, []);
      if (Array.isArray(meds)) {
        const nextMeds = meds.map((med) => {
          const matchingItems = (updated.items || []).filter((it) => it.medicineId === med.id);
          if (matchingItems.length === 0) return med;
          const addUnits = matchingItems.reduce(
            (sum, it) => sum + Number(it.packQuantity || 1) * Number(it.unitsPerPack || 15),
            0
          );
          const nextRemaining = Math.max(0, Number(med.pillsRemaining || 0)) + addUnits;
          restockedMedicines.push({
            medicineId: med.id,
            medicineName: med.name,
            addedUnits: addUnits,
            pillsRemaining: nextRemaining,
          });
          return { ...med, pillsRemaining: nextRemaining, updatedAt: nowIso };
        });
        if (restockedMedicines.length > 0) {
          await storageService.setItem(STORAGE_KEYS.MEDICINES, nextMeds);
        }
      }

      // Save digital invoice into LOCAL Health Records
      const docs = await storageService.getItem(STORAGE_KEYS.DOCUMENTS, []);
      const invoiceDocId = createEntityId('doc');
      const itemSummary = (updated.items || [])
        .map((it) => `${it.medicineName} x${it.packQuantity} (₹${Number(it.lineTotalInr).toFixed(2)})`)
        .join('; ');
      const invoiceDoc = {
        id: invoiceDocId,
        title: `Pharmacy Invoice ${updated.orderNumber}`,
        category: 'Billing & Invoice',
        notes: `Order ${updated.orderNumber} delivered to ${updated.recipientName}. Items: ${itemSummary}. Total: ₹${Number(updated.totalInr).toFixed(2)} (${String(updated.paymentMethod || 'upi').toUpperCase()}).`,
        doctorName: updated.pharmacyName,
        hospitalName: `Lic: ${updated.pharmacyLicense || 'Verified'}`,
        fileName: `${updated.orderNumber}_invoice.txt`,
        mimeType: 'text/plain',
        fileSize: itemSummary.length + 128,
        localUri: null,
        isSample: false,
        syncStatus: 'LOCAL_ONLY',
        uploadedAt: nowIso,
      };
      await storageService.setItem(STORAGE_KEYS.DOCUMENTS, [
        invoiceDoc,
        ...(Array.isArray(docs) ? docs : []),
      ]);

      updated.stockRestocked = true;
      updated.deliveredAt = nowIso;
      updated.invoiceRecordId = invoiceDocId;
    }

    updated.timelineSteps = buildTimelineSteps(updated);
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.PHARMACY_ORDERS, list);
    return { ...updated, restockedMedicines };
  },

  async cancelOrder(orderId) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PHARMACY_ORDER_CANCEL(orderId), {
        method: 'POST',
      });
    }

    const stored = await storageService.getItem(STORAGE_KEYS.PHARMACY_ORDERS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error('Pharmacy order not found.');

    const current = list[idx];
    if (current.status !== 'placed' && current.status !== 'pharmacist_verified') {
      throw new Error(`Order cannot be cancelled once it is ${current.status.replace(/_/g, ' ')}.`);
    }
    const updated = {
      ...current,
      status: 'cancelled',
      etaMinutes: 0,
      updatedAt: new Date().toISOString(),
    };
    updated.timelineSteps = buildTimelineSteps(updated);
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.PHARMACY_ORDERS, list);
    return updated;
  },

  async confirmReceipt(orderId, { lineId, receivedUnits, note = '' }, { idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_CONFIRM_RECEIPT(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ idempotencyKey }),
      body: JSON.stringify({ lineId, receivedUnits, note }),
    });
  },

  async getStaffQueue(statusFilter = 'all') {
    const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
    return apiRequest(`${API_ENDPOINTS.PHARMACY_STAFF_QUEUE}${qs}`);
  },

  async getStaffOrderDetail(orderId) {
    return apiRequest(API_ENDPOINTS.PHARMACY_STAFF_DETAIL(orderId));
  },

  async staffSetInventory(payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_STAFF_INVENTORY, {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffVerifyOrder(orderId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_VERIFY(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffRejectOrder(orderId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_REJECT(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffPackOrder(orderId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_PACK(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffDispatchOrder(orderId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_DISPATCH(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffDeliverOrder(orderId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.PHARMACY_DELIVER(orderId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },
};
