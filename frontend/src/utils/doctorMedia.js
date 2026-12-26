/**
 * Centralized local 3D doctor avatar registry & resolution helpers.

 * Ensures the same doctor displays the same local PNG 3D avatar across
 * Doctors, Doctor Profile, Appointments, Home, Booking, and Telehealth views.
 */

const FEMALE_DOCTOR_3D = require('../../assets/images/doctors/female-doctor-3d.png');
const MALE_DOCTOR_3D = require('../../assets/images/doctors/male-doctor-3d.png');

export const DASHBOARD_HERO_DOCTOR = FEMALE_DOCTOR_3D;

export const DOCTOR_AVATAR_BY_ID = {

  doc_helena_carter: FEMALE_DOCTOR_3D,
  doc_marcus_patel: MALE_DOCTOR_3D,
  doc_elena_rostova: FEMALE_DOCTOR_3D,
  doc_priya_nair: FEMALE_DOCTOR_3D,
  doc_clara_gomez: FEMALE_DOCTOR_3D,
  doc_samuel_okoro: MALE_DOCTOR_3D,
  doc_david_chen: MALE_DOCTOR_3D,
  doc_amara_vance: FEMALE_DOCTOR_3D,
  doc_amara_brooks: FEMALE_DOCTOR_3D,
  doc_ped_aarav_mehta: MALE_DOCTOR_3D,
  doc_ped_nina_alvarez: FEMALE_DOCTOR_3D,
  doc_ped_ethan_ross: MALE_DOCTOR_3D,
  doc_ped_meera_iyer: FEMALE_DOCTOR_3D,
  doc_ped_lucas_meyer: MALE_DOCTOR_3D,
  doc_ped_chloe_park: FEMALE_DOCTOR_3D,
  doc_ped_daniel_osei: MALE_DOCTOR_3D,
  doc_ped_sophia_zhao: FEMALE_DOCTOR_3D,
  doc_ped_hannah_kim: FEMALE_DOCTOR_3D,
  doc_ped_omar_hassan: MALE_DOCTOR_3D,
  doc_ped_olivia_bennett: FEMALE_DOCTOR_3D,
  doc_ped_rachel_kapoor: FEMALE_DOCTOR_3D,
  doc_ped_leo_fernandez: MALE_DOCTOR_3D,
  doc_ped_maya_singh: FEMALE_DOCTOR_3D,
  doc_ped_claire_watson: FEMALE_DOCTOR_3D,
  doc_ped_rohan_verma: MALE_DOCTOR_3D,
  doc_ped_grace_lin: FEMALE_DOCTOR_3D,
  doc_ped_arjun_reddy: MALE_DOCTOR_3D,
  doc_ped_emily_stone: FEMALE_DOCTOR_3D,
  doc_ped_sanjay_kulkarni: MALE_DOCTOR_3D,
  doc_ped_tessa_muller: FEMALE_DOCTOR_3D,
  doc_ped_tariq_mansoor: MALE_DOCTOR_3D,
  doc_ped_elaine_cho: FEMALE_DOCTOR_3D,
  doc_ped_victor_hale: MALE_DOCTOR_3D,
  doc_ped_nadia_hassan: FEMALE_DOCTOR_3D,
  doc_ped_benjamin_cole: MALE_DOCTOR_3D,
  doc_ped_keisha_brooks: FEMALE_DOCTOR_3D,
  doc_ped_martin_weiss: MALE_DOCTOR_3D,
  doc_ped_anita_desai: FEMALE_DOCTOR_3D,
  doc_ped_julian_foster: MALE_DOCTOR_3D,
  doc_ped_laura_chen: FEMALE_DOCTOR_3D,
  doc_ped_denise_hart: FEMALE_DOCTOR_3D,
  doc_ped_carlos_mendez: MALE_DOCTOR_3D,
  doc_ped_peter_adams: MALE_DOCTOR_3D,
  doc_ped_farah_siddiqui: FEMALE_DOCTOR_3D,
  doc_ped_steven_wright: MALE_DOCTOR_3D,
  doc_ped_zoe_patterson: FEMALE_DOCTOR_3D,
  doc_ped_vikram_bose: MALE_DOCTOR_3D,
  doc_ped_isabelle_roy: FEMALE_DOCTOR_3D,
  doc_ped_kenji_takahashi: MALE_DOCTOR_3D,
};


const DOCTOR_AVATAR_BY_NAME = {

  'helena carter': FEMALE_DOCTOR_3D,
  'marcus patel': MALE_DOCTOR_3D,
  'elena rostova': FEMALE_DOCTOR_3D,
  'priya nair': FEMALE_DOCTOR_3D,
  'clara gomez': FEMALE_DOCTOR_3D,
  'samuel okoro': MALE_DOCTOR_3D,
  'david chen': MALE_DOCTOR_3D,
  'amara brooks': FEMALE_DOCTOR_3D,
  'aarav mehta': MALE_DOCTOR_3D,
  'nina alvarez': FEMALE_DOCTOR_3D,
  'ethan ross': MALE_DOCTOR_3D,
  'meera iyer': FEMALE_DOCTOR_3D,
  'lucas meyer': MALE_DOCTOR_3D,
  'chloe park': FEMALE_DOCTOR_3D,
  'daniel osei': MALE_DOCTOR_3D,
  'sophia zhao': FEMALE_DOCTOR_3D,
  'hannah kim': FEMALE_DOCTOR_3D,
  'omar hassan': MALE_DOCTOR_3D,
  'olivia bennett': FEMALE_DOCTOR_3D,
  'rachel kapoor': FEMALE_DOCTOR_3D,
  'leo fernandez': MALE_DOCTOR_3D,
  'maya singh': FEMALE_DOCTOR_3D,
  'claire watson': FEMALE_DOCTOR_3D,
  'rohan verma': MALE_DOCTOR_3D,
  'grace lin': FEMALE_DOCTOR_3D,
  'arjun reddy': MALE_DOCTOR_3D,
  'emily stone': FEMALE_DOCTOR_3D,
  'sanjay kulkarni': MALE_DOCTOR_3D,
  'tessa muller': FEMALE_DOCTOR_3D,
  'tariq mansoor': MALE_DOCTOR_3D,
  'elaine cho': FEMALE_DOCTOR_3D,
  'victor hale': MALE_DOCTOR_3D,
  'nadia hassan': FEMALE_DOCTOR_3D,
  'benjamin cole': MALE_DOCTOR_3D,
  'keisha brooks': FEMALE_DOCTOR_3D,
  'martin weiss': MALE_DOCTOR_3D,
  'anita desai': FEMALE_DOCTOR_3D,
  'julian foster': MALE_DOCTOR_3D,
  'laura chen': FEMALE_DOCTOR_3D,
  'denise hart': FEMALE_DOCTOR_3D,
  'carlos mendez': MALE_DOCTOR_3D,
  'peter adams': MALE_DOCTOR_3D,
  'farah siddiqui': FEMALE_DOCTOR_3D,
  'steven wright': MALE_DOCTOR_3D,
  'zoe patterson': FEMALE_DOCTOR_3D,
  'vikram bose': MALE_DOCTOR_3D,
  'isabelle roy': FEMALE_DOCTOR_3D,
  'kenji takahashi': MALE_DOCTOR_3D,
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

 */
export function resolveDoctorImageSource({ doctorId, doctorName, photoUrl } = {}) {
  if (typeof photoUrl === 'number') {
    return photoUrl;
  }
  if (typeof photoUrl === 'string' && photoUrl.trim().length > 0) {
    return { uri: photoUrl.trim() };
  }

  if (doctorId && DOCTOR_AVATAR_BY_ID[doctorId]) {
    return DOCTOR_AVATAR_BY_ID[doctorId];
  }
  const normalized = normalizeDoctorName(doctorName);
  if (normalized && DOCTOR_AVATAR_BY_NAME[normalized]) {
    return DOCTOR_AVATAR_BY_NAME[normalized];

  }
  return null;
}
