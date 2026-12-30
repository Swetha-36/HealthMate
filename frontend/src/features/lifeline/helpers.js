/**
 * Pure domain & display helpers for Emergency Lifeline.
 * Shared across UI surfaces and Node unit tests (zero React Native imports).
 */

export const STOCK_TABS = ['All', 'In stock', 'Low stock', 'Out of stock'];

export const FLEET_OPTIONS = [
  {
    key: 'BLS',
    title: 'BLS · Basic Life Support',
    detail: 'Non-critical transfer, oxygen and basic monitoring.',
  },
  {
    key: 'ALS',
    title: 'ALS · Advanced Life Support',
    detail: 'Airway, cardiac monitoring and emergency paramedic support.',
  },
  {
    key: 'ICU',
    title: 'ICU · Mobile Critical Care',
    detail: 'Ventilator-capable critical transport when assigned.',
  },
  {
    key: 'NICU/PICU',
    title: 'NICU / PICU',
    detail: 'Neonatal or pediatric specialized transport when assigned.',
  },
];

export function formatAbsolute(value) {
  if (!value) return '—';
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString();
}

export function timeAgo(value, nowMs = Date.now()) {
  if (!value) return 'Unknown';
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms) || !Number.isFinite(nowMs)) return 'Unknown';
  const diffMs = nowMs - ms;
  if (diffMs < -60000) {
    return `Scheduled · ${new Date(ms).toLocaleString()}`;
  }
  if (diffMs < 60000) {
    return 'Just now';
  }
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) {
    return `${mins} min ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  }
  return new Date(ms).toLocaleDateString();
}

export function isValidDistance(distance) {
  return typeof distance === 'number' && Number.isFinite(distance) && distance >= 0;
}

export function formatDistance(distance) {
  if (!isValidDistance(distance)) return null;
  const rounded = Math.round(distance * 10) / 10;
  return `${rounded} km`;
}

export function isFreshTimestamp(value, maxAgeMs = 120000, nowMs = Date.now()) {
  if (!value) return false;
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms) || !Number.isFinite(nowMs)) return false;
  const age = nowMs - ms;
  return age >= -60000 && age < maxAgeMs;
}

export function classifyStockLot(lot) {
  if (!lot) return 'out';
  if (lot.blocked) return 'blocked';
  const rawAvail =
    lot.available !== null && lot.available !== undefined ? lot.available : lot.count ?? 0;
  const avail = Number(rawAvail);
  if (!Number.isFinite(avail) || avail <= 0) return 'out';
  if (avail <= 3) return 'low';
  return 'in';
}

export function matchesStockTab(lot, tab) {
  if (tab === 'All') return true;
  const state = classifyStockLot(lot);
  if (tab === 'In stock') return state === 'in';
  if (tab === 'Low stock') return state === 'low';
  if (tab === 'Out of stock') return state === 'out';
  return true;
}

export function computeStockCounts(items) {
  if (!Array.isArray(items)) return null;
  const counts = {
    All: items.length,
    'In stock': 0,
    'Low stock': 0,
    'Out of stock': 0,
    blocked: 0,
  };
  for (const lot of items) {
    const state = classifyStockLot(lot);
    if (state === 'blocked') counts.blocked += 1;
    else if (state === 'in') counts['In stock'] += 1;
    else if (state === 'low') counts['Low stock'] += 1;
    else counts['Out of stock'] += 1;
  }
  return counts;
}

export function buildShiftConfirmPayload(items, edits = {}) {
  if (!Array.isArray(items)) return [];
  const safeEdits = edits && typeof edits === 'object' ? edits : {};
  return items
    .filter((lot) => lot && !lot.blocked)
    .map((lot) => ({
      id: lot.id,
      version: safeEdits[lot.id]?.version ?? lot.version,
      count: safeEdits[lot.id]?.count ?? lot.count,
    }));
}

export function defaultCooldownDate(product, nowMs = Date.now()) {
  const days = product === 'SDP' ? 14 : 90;
  return new Date(nowMs + days * 86400000).toISOString().slice(0, 10);
}

export function getDonorRestStatus(iso, nowMs = Date.now()) {
  if (!iso || typeof iso !== 'string') {
    return { valid: false, daysAgo: null, blocked: false, warning: false, isFuture: false };
  }
  const trimmed = iso.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { valid: false, daysAgo: null, blocked: false, warning: false, isFuture: false };
  }
  const parsed = Date.parse(`${trimmed}T00:00:00Z`);
  if (!Number.isFinite(parsed)) {
    return { valid: false, daysAgo: null, blocked: false, warning: false, isFuture: false };
  }
  const daysAgo = Math.floor((nowMs - parsed) / 86400000);
  if (daysAgo < 0) {
    return { valid: false, daysAgo, blocked: true, warning: false, isFuture: true };
  }
  if (daysAgo < 14) {
    return { valid: true, daysAgo, blocked: true, warning: true, isFuture: false };
  }
  if (daysAgo < 90) {
    return { valid: true, daysAgo, blocked: false, warning: true, isFuture: false };
  }
  return { valid: true, daysAgo, blocked: false, warning: false, isFuture: false };
}

export function computeDeskMetrics(cases) {
  if (!Array.isArray(cases)) return null;
  let activeSos = 0;
  let pendingReviews = 0;
  let fulfilled = 0;
  for (const c of cases) {
    if (!c || c.external) continue;
    if (c.state === 'VERIFIED') activeSos += 1;
    else if (c.state === 'PENDING') pendingReviews += 1;
    else if (c.state === 'FULFILLED') fulfilled += 1;
  }
  return { activeSos, pendingReviews, fulfilled };
}

export function reconcileHoldConfirmation(pendingHold, holds = []) {
  if (!pendingHold?.id) return null;
  const matched = Array.isArray(holds)
    ? holds.find((h) => h && h.id === pendingHold.id)
    : null;
  return {
    ...pendingHold,
    expires: matched?.expires || pendingHold.expires || null,
    units: matched?.units ?? pendingHold.units,
    reconciled: Boolean(matched),
  };
}
