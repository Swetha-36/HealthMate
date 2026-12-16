/**
 * Centralized local 3D doctor avatar registry & resolution helpers.
 * Keeps 3D doctor avatars consistent across Dashboard, Find Doctor,
 * Doctor Profile, Appointments, Booking, and Video Consultation screens.
 */

export const DASHBOARD_HERO_DOCTOR = require('../../assets/images/doctors/dashboard-hero-doctor.jpg');

const FEMALE_DOCTOR_3D = DASHBOARD_HERO_DOCTOR;
const MALE_DOCTOR_3D = require('../../assets/images/doctors/dr-samuel-okoro.jpg');

export const DOCTOR_PORTRAIT_BY_ID = {
  doc_helena_carter: FEMALE_DOCTOR_3D,
  doc_marcus_patel: MALE_DOCTOR_3D,
  doc_elena_rostova: FEMALE_DOCTOR_3D,
  doc_priya_nair: FEMALE_DOCTOR_3D,
  doc_clara_gomez: FEMALE_DOCTOR_3D,
  doc_samuel_okoro: MALE_DOCTOR_3D,
  doc_david_chen: MALE_DOCTOR_3D,
  doc_amara_vance: FEMALE_DOCTOR_3D,
  doc_amara_brooks: FEMALE_DOCTOR_3D,
};

const DOCTOR_PORTRAIT_BY_NAME = {
  'helena carter': FEMALE_DOCTOR_3D,
  'marcus patel': MALE_DOCTOR_3D,
  'elena rostova': FEMALE_DOCTOR_3D,
  'priya nair': FEMALE_DOCTOR_3D,
  'clara gomez': FEMALE_DOCTOR_3D,
  'samuel okoro': MALE_DOCTOR_3D,
  'david chen': MALE_DOCTOR_3D,
  'amara brooks': FEMALE_DOCTOR_3D,
};

function normalizeDoctorName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/^dr\.?\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDoctorInitials(name) {
  if (!name) return 'DR';
  const cleaned = String(name).replace(/^Dr\.?\s+/i, '').trim();
  if (!cleaned) return 'DR';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Resolves either an explicit URI/asset or a consistent bundled local 3D doctor avatar.
 * Returns a valid React Native Image source or null (triggering initials fallback).
 */
export function resolveDoctorImageSource({ doctorId, doctorName, photoUrl } = {}) {
  if (typeof photoUrl === 'number') {
    return photoUrl;
  }
  if (typeof photoUrl === 'string' && photoUrl.trim().length > 0) {
    return { uri: photoUrl.trim() };
  }
  if (doctorId && DOCTOR_PORTRAIT_BY_ID[doctorId]) {
    return DOCTOR_PORTRAIT_BY_ID[doctorId];
  }
  const normalized = normalizeDoctorName(doctorName);
  if (normalized && DOCTOR_PORTRAIT_BY_NAME[normalized]) {
    return DOCTOR_PORTRAIT_BY_NAME[normalized];
  }
  return null;
}
