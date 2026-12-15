/**
 * Consistent date and time utilities for MediConnect.
 * Uses local calendar dates formatted as YYYY-MM-DD and 24-hour times formatted as HH:mm.
 */

export function pad2(num) {
  return String(num).padStart(2, '0');
}

/**
 * Returns local date string YYYY-MM-DD for a Date object (defaults to today).
 */
export function toLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Parses YYYY-MM-DD into a local Date at midnight without UTC offset drift.
 */
export function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day, 0, 0, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

/**
 * Validates HH:mm (24h) string and returns { hour, minute } or null.
 */
export function parseTime24(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
    normalized: `${pad2(Number(match[1]))}:${pad2(Number(match[2]))}`,
  };
}

/**
 * Formats HH:mm to 12-hour readable string like "08:00 AM".
 */
export function formatTime12h(timeStr) {
  const parsed = parseTime24(timeStr);
  if (!parsed) return timeStr || '';
  const period = parsed.hour >= 12 ? 'PM' : 'AM';
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  return `${pad2(hour12)}:${pad2(parsed.minute)} ${period}`;
}

/**
 * Formats YYYY-MM-DD to readable date like "15 Dec 2026".
 */
export function formatDisplayDate(dateStr) {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || '';
  return d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Formats an ISO timestamp to concise relative or date-time string.
 */
export function formatTimestamp(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const todayStr = toLocalDateString(new Date());
  const dStr = toLocalDateString(d);
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (dStr === todayStr) return `Today, ${timePart}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${timePart}`;
}

/**
 * Returns a date string offset by deltaDays from baseDateStr (or today).
 */
export function addDays(dateStr, deltaDays) {
  const base = dateStr ? parseLocalDate(dateStr) : new Date();
  const d = base ? new Date(base.getTime()) : new Date();
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateString(d);
}

/**
 * Generates an array of YYYY-MM-DD strings from start (inclusive) going back count days.
 */
export function getPastDateRange(daysCount, endDate = new Date()) {
  const endStr = toLocalDateString(endDate);
  const result = [];
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    result.push(addDays(endStr, -i));
  }
  return result;
}

/**
 * Calculates age in completed years from YYYY-MM-DD date of birth.
 */
export function calculateAge(dobStr) {
  const dob = parseLocalDate(dobStr);
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

/**
 * Returns time-of-day greeting.
 */
export function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Combines YYYY-MM-DD and HH:mm into a local Date object.
 */
export function combineDateAndTime(dateStr, timeStr) {
  const d = parseLocalDate(dateStr);
  const t = parseTime24(timeStr);
  if (!d || !t) return null;
  d.setHours(t.hour, t.minute, 0, 0);
  return d;
}

/**
 * Returns default timings array for standard frequency presets.
 */
export function getDefaultTimingsForFrequency(frequency) {
  switch (frequency) {
    case 'Once daily':
      return ['08:00'];
    case 'Twice daily':
      return ['08:00', '20:00'];
    case 'Three times daily':
      return ['08:00', '14:00', '20:00'];
    default:
      return ['09:00'];
  }
}
