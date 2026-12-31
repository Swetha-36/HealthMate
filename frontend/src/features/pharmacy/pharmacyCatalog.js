/**
 * Pure licensed Indian partner pharmacy catalog & INR medicine price map.
 * Used identically for instant price comparison in LOCAL mode and offline fallbacks.
 */

export const FREE_DELIVERY_THRESHOLD_INR = 499;
export const RECURRING_DISCOUNT_RATE = 0.05;

export const PHARMACY_STATUS_SEQUENCE = [
  'placed',
  'pharmacist_verified',
  'packed',
  'out_for_delivery',
  'delivered',
];

export const PHARMACY_TIMELINE_LABELS = {
  placed: 'Order Placed',
  pharmacist_verified: 'Pharmacist Verified',
  packed: 'Packed & Sealed',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  rejected: 'Declined by Pharmacy',
  cancelled: 'Order Cancelled',
};

export const PARTNER_PHARMACIES = [
  {
    id: 'ph_apollo_jubilee',
    name: 'Apollo Pharmacy — Jubilee Hills',
    licenseNumber: 'TG-HYD-20B-48291',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    distanceKm: 1.4,
    etaMinutes: 22,
    rating: 4.8,
    is24x7: true,
    deliveryFeeInr: 25,
    phone: '+91 40 2355 4810',
    stockStatus: 'In Stock',
    verified: true,
  },
  {
    id: 'ph_medplus_banjara',
    name: 'MedPlus Clinical Care — Banjara Hills',
    licenseNumber: 'TG-HYD-20B-51904',
    area: 'Banjara Hills',
    city: 'Hyderabad',
    distanceKm: 2.1,
    etaMinutes: 28,
    rating: 4.7,
    is24x7: true,
    deliveryFeeInr: 20,
    phone: '+91 40 2331 9044',
    stockStatus: 'In Stock',
    verified: true,
  },
  {
    id: 'ph_wellness_madhapur',
    name: 'Wellness Forever 24x7 — Madhapur',
    licenseNumber: 'TG-HYD-20B-60312',
    area: 'Madhapur',
    city: 'Hyderabad',
    distanceKm: 3.0,
    etaMinutes: 34,
    rating: 4.6,
    is24x7: true,
    deliveryFeeInr: 30,
    phone: '+91 40 4852 7711',
    stockStatus: 'In Stock',
    verified: true,
  },
  {
    id: 'ph_srisai_kondapur',
    name: 'Sri Sai Licensed Chemist — Kondapur',
    licenseNumber: 'TG-HYD-20B-39177',
    area: 'Kondapur',
    city: 'Hyderabad',
    distanceKm: 3.8,
    etaMinutes: 38,
    rating: 4.5,
    is24x7: false,
    deliveryFeeInr: 15,
    phone: '+91 40 2300 6621',
    stockStatus: 'Limited Stock',
    verified: true,
  },
  {
    id: 'ph_careline_secbad',
    name: 'CareLine Pharmacy — Secunderabad',
    licenseNumber: 'TG-HYD-20B-71408',
    area: 'Secunderabad',
    city: 'Hyderabad',
    distanceKm: 5.2,
    etaMinutes: 45,
    rating: 4.7,
    is24x7: false,
    deliveryFeeInr: 25,
    phone: '+91 40 2784 1900',
    stockStatus: 'In Stock',
    verified: true,
  },
];

export const QUICK_ADD_MEDICINES = [
  {
    id: 'cat_metformin',
    medicineName: 'Metformin HCl',
    dosage: '500mg Tablet',
    unitPriceInr: 78,
    unitsPerPack: 15,
    rxRequired: true,
    category: 'Diabetes',
  },
  {
    id: 'cat_telmisartan',
    medicineName: 'Telmisartan',
    dosage: '40mg Tablet',
    unitPriceInr: 132,
    unitsPerPack: 15,
    rxRequired: true,
    category: 'Cardiac',
  },
  {
    id: 'cat_atorvastatin',
    medicineName: 'Atorvastatin',
    dosage: '10mg Tablet',
    unitPriceInr: 145,
    unitsPerPack: 15,
    rxRequired: true,
    category: 'Cardiac',
  },
  {
    id: 'cat_amlodipine',
    medicineName: 'Amlodipine',
    dosage: '5mg Tablet',
    unitPriceInr: 62,
    unitsPerPack: 15,
    rxRequired: true,
    category: 'Blood Pressure',
  },
  {
    id: 'cat_dolo650',
    medicineName: 'Dolo 650 (Paracetamol)',
    dosage: '650mg Tablet',
    unitPriceInr: 34,
    unitsPerPack: 15,
    rxRequired: false,
    category: 'OTC Fever & Pain',
  },
  {
    id: 'cat_ors',
    medicineName: 'Electral ORS Sachet',
    dosage: '21.8g Sachet',
    unitPriceInr: 22,
    unitsPerPack: 1,
    rxRequired: false,
    category: 'Hydration (OTC)',
  },
  {
    id: 'cat_folic_acid',
    medicineName: 'Folic Acid',
    dosage: '5mg Tablet',
    unitPriceInr: 42,
    unitsPerPack: 30,
    rxRequired: false,
    category: 'Prenatal / Supplement',
  },
  {
    id: 'cat_pantoprazole',
    medicineName: 'Pantoprazole',
    dosage: '40mg Tablet',
    unitPriceInr: 118,
    unitsPerPack: 15,
    rxRequired: true,
    category: 'Gastro',
  },
  {
    id: 'cat_vitd3',
    medicineName: 'Vitamin D3 (Cholecalciferol)',
    dosage: '60,000 IU Capsule',
    unitPriceInr: 165,
    unitsPerPack: 4,
    rxRequired: false,
    category: 'Supplement',
  },
];

function stableHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function estimateMedicinePricing(medicineName, partnerId = null) {
  const key = String(medicineName || '').trim().toLowerCase();
  const match = QUICK_ADD_MEDICINES.find((item) => {
    const firstWord = item.medicineName.toLowerCase().split(/\s+/)[0];
    return key.includes(firstWord);
  });

  let unitPriceInr = match ? match.unitPriceInr : 55 + (stableHash(key) % 190);
  const unitsPerPack = match ? match.unitsPerPack : 15;
  const rxRequired = match ? match.rxRequired : !/(paracetamol|dolo|ors|folic|vitamin|cetirizine)/.test(key);

  if (partnerId) {
    const variance = ((stableHash(`${partnerId}:${key}`) % 13) - 6) * 1.5;
    unitPriceInr = Math.max(18, Math.round((unitPriceInr + variance) * 100) / 100);
  }

  return { unitPriceInr, unitsPerPack, rxRequired };
}

export function computeCartTotals({ items = [], partner = null, isRecurring = false }) {
  const subtotalInr = Math.round(
    items.reduce((sum, item) => {
      const price = partner
        ? estimateMedicinePricing(item.medicineName, partner.id).unitPriceInr
        : Number(item.unitPriceInr || estimateMedicinePricing(item.medicineName).unitPriceInr);
      return sum + price * Math.max(1, Number(item.packQuantity || 1));
    }, 0) * 100
  ) / 100;

  const baseFee = Number(partner?.deliveryFeeInr ?? 25);
  const deliveryFeeInr =
    items.length === 0 || subtotalInr >= FREE_DELIVERY_THRESHOLD_INR ? 0 : baseFee;
  const discountInr = isRecurring
    ? Math.round(subtotalInr * RECURRING_DISCOUNT_RATE * 100) / 100
    : 0;
  const totalInr = Math.max(0, Math.round((subtotalInr + deliveryFeeInr - discountInr) * 100) / 100);

  return { subtotalInr, deliveryFeeInr, discountInr, totalInr };
}

export function formatInr(amount) {
  const n = Number(amount || 0);
  return `₹${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
}

export function buildTimelineSteps(order) {
  if (!order) return [];
  if (order.status === 'cancelled' || order.status === 'rejected') {
    const isRejected = order.status === 'rejected';
    return [
      {
        key: 'placed',
        label: PHARMACY_TIMELINE_LABELS.placed,
        state: 'completed',
        timestamp: order.createdAt || null,
      },
      {
        key: order.status,
        label: isRejected ? PHARMACY_TIMELINE_LABELS.rejected : PHARMACY_TIMELINE_LABELS.cancelled,
        state: 'cancelled',
        timestamp: order.updatedAt || null,
      },
    ];
  }
  const currentIdx = Math.max(0, PHARMACY_STATUS_SEQUENCE.indexOf(order.status));
  return PHARMACY_STATUS_SEQUENCE.map((key, idx) => {
    let state = 'pending';
    if (idx < currentIdx || (key === 'delivered' && order.status === 'delivered')) {
      state = 'completed';
    } else if (idx === currentIdx) {
      state = 'active';
    }
    return {
      key,
      label: PHARMACY_TIMELINE_LABELS[key],
      state,
      timestamp:
        key === 'placed'
          ? order.createdAt || null
          : key === 'delivered'
            ? order.deliveredAt || null
            : idx === currentIdx
              ? order.updatedAt || null
              : null,
    };
  });
}

export function buildRefillSuggestionsLocal(medicines = [], familySnapshot = null) {
  const allLowStock = [];
  const groups = [];

  const evalList = (meds, meta) => {
    const groupItems = [];
    for (const med of meds || []) {
      if (!med || med.status !== 'Active') continue;
      if (med.pillsRemaining === null || med.pillsRemaining === undefined) continue;
      const remaining = Number(med.pillsRemaining);
      const threshold =
        med.refillThreshold !== null && med.refillThreshold !== undefined
          ? Number(med.refillThreshold)
          : 5;
      if (remaining > threshold) continue;
      const dailyDoses = Math.max(1, (med.timings || []).length || 1);
      const estimatedDaysLeft = Math.floor(Math.max(0, remaining) / dailyDoses);
      const pricing = estimateMedicinePricing(med.name);
      const entry = {
        medicineId: med.id,
        medicineName: med.name,
        dosage: med.dosage || '',
        category: med.category || 'General',
        pillsRemaining: remaining,
        refillThreshold: threshold,
        dailyDoses,
        estimatedDaysLeft,
        lowStock: true,
        critical: remaining <= 0 || estimatedDaysLeft <= 2,
        rxRequired: pricing.rxRequired,
        suggestedUnitPriceInr: pricing.unitPriceInr,
        suggestedUnitsPerPack: pricing.unitsPerPack,
        ...meta,
      };
      groupItems.push(entry);
      allLowStock.push(entry);
    }
    if (groupItems.length > 0) {
      groups.push({ ...meta, suggestions: groupItems });
    }
  };

  evalList(medicines, {
    patientScope: 'self',
    familyMemberId: null,
    recipientName: 'You',
    relationship: 'Self',
  });

  const members = familySnapshot?.members || [];
  for (const member of members) {
    if (!member || member.patientId === 'patient_primary') continue;
    if (!member.accessFlags?.viewMedicines) continue;
    evalList(member.activeMedicines || [], {
      patientScope: 'family_member',
      familyMemberId: member.id,
      recipientName: member.profile?.fullName || member.relationship || 'Family Member',
      relationship: member.relationship || 'Family',
    });
  }

  return {
    totalLowStock: allLowStock.length,
    criticalCount: allLowStock.filter((i) => i.critical).length,
    groups,
    items: allLowStock,
  };
}
