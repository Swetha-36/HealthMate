/**
 * Pure Medicine Refill / Low-Stock utility helpers.
 */

export function normalizeStockCount(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.floor(num));
}

export function normalizeThreshold(value, fallback = 5) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.floor(num);
}

export function getRefillStatus(medicine) {
  if (!medicine) {
    return { tracked: false, level: 'NONE', label: null };
  }
  const remaining = normalizeStockCount(medicine.pillsRemaining);
  if (remaining === null) {
    return { tracked: false, level: 'NONE', label: null };
  }
  const threshold = normalizeThreshold(medicine.refillThreshold, 5);
  const perDay = Math.max(1, Array.isArray(medicine.timings) ? medicine.timings.length : 1);
  const daysLeft = Math.floor(remaining / perDay);

  if (remaining <= 0) {
    return {
      tracked: true,
      level: 'OUT',
      remaining: 0,
      threshold,
      daysLeft: 0,
      label: 'Out of stock — Refill now',
    };
  }
  if (remaining <= threshold) {
    return {
      tracked: true,
      level: 'LOW',
      remaining,
      threshold,
      daysLeft,
      label: `Refill soon • ${remaining} left`,
    };
  }
  return {
    tracked: true,
    level: 'OK',
    remaining,
    threshold,
    daysLeft,
    label: `${remaining} left`,
  };
}
