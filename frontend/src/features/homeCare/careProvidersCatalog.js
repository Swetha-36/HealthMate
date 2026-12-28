/**
 * Pure verified home care provider catalog & safeguarding metadata.
 * Mirrors backend seeded providers for instant LOCAL/offline parity.
 */

export const NON_CLINICAL_SCOPE_NOTE =
  'Non-clinical daily living & mobility support (does not administer IV/injections or prescribe).';

export const CLINICAL_SCOPE_NOTE = 'Licensed clinical home healthcare professional.';

export const CARE_CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'elderly_caretaker', label: 'Elderly Caretaker' },
  { key: 'hospital_companion', label: 'Hospital Companion' },
  { key: 'home_nurse', label: 'Home Nurse' },
  { key: 'physiotherapist', label: 'Physiotherapist' },
  { key: 'post_surgery_care', label: 'Post-Surgery' },
];

export const CARE_LANGUAGES = ['Any', 'Telugu', 'Hindi', 'English', 'Tamil'];
export const CARE_GENDERS = [
  { key: 'any', label: 'Any' },
  { key: 'female', label: 'Female' },
  { key: 'male', label: 'Male' },
];

export const BOOKING_MODES = [
  { key: 'hourly', label: 'Hourly' },
  { key: 'shift_12h', label: '12-Hr Shift' },
  { key: 'per_trip', label: 'Per Hospital Trip' },
  { key: 'package_5', label: '5-Session Pkg (10% Off)' },
];

export const CATEGORY_LABELS = {
  elderly_caretaker: 'Elderly Caretaker',
  hospital_companion: 'Hospital Companion',
  home_nurse: 'Home Nurse',
  physiotherapist: 'Physiotherapist',
  post_surgery_care: 'Post-Surgery Care',
};

export const CARE_PROVIDERS_CATALOG = [
  {
    id: 'cp_lakshmi_ct',
    fullName: 'Lakshmi Devi M.',
    category: 'elderly_caretaker',
    clinicalTier: 'non_clinical',
    scopeNotice: NON_CLINICAL_SCOPE_NOTE,
    qualification: 'Certified Geriatric Attendant • 6 yrs Eldercare',
    agencyName: 'SevaCare Verified Home Health',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 6,
    languages: ['Telugu', 'Hindi', 'English'],
    specializations: ['Dementia Support', 'Mobility & Fall Prevention', 'Meal & Medication Reminders'],
    serviceAreas: ['Jubilee Hills', 'Banjara Hills', 'Madhapur', 'Kondapur'],
    hourlyRateInr: 260,
    shiftRateInr: 1150,
    monthlyRateInr: 24500,
    rating: 4.9,
    reviewsCount: 118,
    replacementPolicy: 'Guaranteed replacement within 4 hours',
    gender: 'female',
    isAvailableToday: true,
  },
  {
    id: 'cp_suresh_ct',
    fullName: 'Suresh Babu K.',
    category: 'elderly_caretaker',
    clinicalTier: 'non_clinical',
    scopeNotice: NON_CLINICAL_SCOPE_NOTE,
    qualification: 'Trained Elder Support Attendant • 5 yrs',
    agencyName: 'SevaCare Verified Home Health',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 5,
    languages: ['Telugu', 'Hindi'],
    specializations: ['Male Senior Assistance', 'Transfer & Walking Aid', 'Night Monitoring'],
    serviceAreas: ['Secunderabad', 'Begumpet', 'Ameerpet', 'Banjara Hills'],
    hourlyRateInr: 240,
    shiftRateInr: 1050,
    monthlyRateInr: 22500,
    rating: 4.7,
    reviewsCount: 86,
    replacementPolicy: 'Guaranteed replacement within 4 hours',
    gender: 'male',
    isAvailableToday: true,
  },
  {
    id: 'cp_anitha_hc',
    fullName: 'Anitha Rao P.',
    category: 'hospital_companion',
    clinicalTier: 'non_clinical',
    scopeNotice: NON_CLINICAL_SCOPE_NOTE,
    qualification: 'Patient Escort & OPD Companion • 4 yrs',
    agencyName: 'Aarogya Companion Network',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 4,
    languages: ['Telugu', 'English', 'Hindi'],
    specializations: ['Wheelchair Escort', 'OPD Queue & Billing Support', 'Lab Report Pickup'],
    serviceAreas: ['Jubilee Hills', 'Banjara Hills', 'Somajiguda', 'Gachibowli'],
    hourlyRateInr: 300,
    shiftRateInr: 950,
    monthlyRateInr: null,
    rating: 4.9,
    reviewsCount: 142,
    replacementPolicy: 'Free backup companion if delayed >20 min',
    gender: 'female',
    isAvailableToday: true,
  },
  {
    id: 'cp_ramesh_hc',
    fullName: 'Ramesh Goud T.',
    category: 'hospital_companion',
    clinicalTier: 'non_clinical',
    scopeNotice: NON_CLINICAL_SCOPE_NOTE,
    qualification: 'Hospital Escort & Discharge Assistant • 5 yrs',
    agencyName: 'Aarogya Companion Network',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 5,
    languages: ['Telugu', 'Hindi', 'Tamil'],
    specializations: ['Senior Hospital Check-in', 'Pharmacy & Lab Pickup', 'Discharge Escort'],
    serviceAreas: ['Secunderabad', 'Madhapur', 'Kondapur', 'Hitech City'],
    hourlyRateInr: 280,
    shiftRateInr: 890,
    monthlyRateInr: null,
    rating: 4.8,
    reviewsCount: 94,
    replacementPolicy: 'Free backup companion if delayed >20 min',
    gender: 'male',
    isAvailableToday: true,
  },
  {
    id: 'cp_kavitha_rn',
    fullName: 'Kavitha Nair, GNM',
    category: 'home_nurse',
    clinicalTier: 'clinical',
    scopeNotice: CLINICAL_SCOPE_NOTE,
    qualification: 'GNM Registered Nurse • 7 yrs ICU/Home Care',
    agencyName: 'Praana Nursing & Clinical Care',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 7,
    languages: ['English', 'Hindi', 'Telugu'],
    specializations: ['IV & Injections', 'Vitals & Catheter Care', 'Chronic Wound Dressing'],
    serviceAreas: ['Jubilee Hills', 'Banjara Hills', 'Gachibowli', 'Madhapur'],
    hourlyRateInr: 480,
    shiftRateInr: 2200,
    monthlyRateInr: 48000,
    rating: 4.9,
    reviewsCount: 164,
    replacementPolicy: 'Licensed RN replacement within 4 hours',
    gender: 'female',
    isAvailableToday: true,
  },
  {
    id: 'cp_deepak_pt',
    fullName: 'Dr. Deepak Reddy, MPT',
    category: 'physiotherapist',
    clinicalTier: 'clinical',
    scopeNotice: CLINICAL_SCOPE_NOTE,
    qualification: 'MPT Neuro & Ortho Rehab • 8 yrs',
    agencyName: 'MotionWell Home Rehab',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 8,
    languages: ['Telugu', 'English', 'Hindi'],
    specializations: ['Post-Knee Replacement', 'Stroke Gait Rehab', 'Back & Neck Pain'],
    serviceAreas: ['Banjara Hills', 'Jubilee Hills', 'Kondapur', 'Gachibowli'],
    hourlyRateInr: 750,
    shiftRateInr: 3400,
    monthlyRateInr: null,
    rating: 4.9,
    reviewsCount: 131,
    replacementPolicy: 'Reschedule free or assign peer MPT',
    gender: 'male',
    isAvailableToday: true,
  },
  {
    id: 'cp_swapna_ps',
    fullName: 'Swapna Kulkarni, B.Sc N',
    category: 'post_surgery_care',
    clinicalTier: 'clinical',
    scopeNotice: CLINICAL_SCOPE_NOTE,
    qualification: 'B.Sc Nursing • 6 yrs Post-Op Recovery',
    agencyName: 'Praana Nursing & Clinical Care',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 6,
    languages: ['Hindi', 'English', 'Telugu'],
    specializations: ['Cardiac Post-Op', 'Suture & Dressing Care', 'Pain & Vitals Tracking'],
    serviceAreas: ['Jubilee Hills', 'Madhapur', 'Hitech City', 'Somajiguda'],
    hourlyRateInr: 520,
    shiftRateInr: 2450,
    monthlyRateInr: 52000,
    rating: 4.8,
    reviewsCount: 79,
    replacementPolicy: 'Guaranteed RN replacement within 4 hours',
    gender: 'female',
    isAvailableToday: true,
  },
  {
    id: 'cp_meena_pt',
    fullName: 'Dr. Meenakshi S., BPT',
    category: 'physiotherapist',
    clinicalTier: 'clinical',
    scopeNotice: CLINICAL_SCOPE_NOTE,
    qualification: 'BPT Geriatric Mobility Specialist • 5 yrs',
    agencyName: 'MotionWell Home Rehab',
    govIdVerified: true,
    backgroundCheckStatus: 'verified',
    experienceYears: 5,
    languages: ['Tamil', 'English', 'Telugu'],
    specializations: ['Balance & Fall Prevention', 'Frozen Shoulder', 'Postnatal Rehab'],
    serviceAreas: ['Secunderabad', 'Begumpet', 'Gachibowli', 'Kondapur'],
    hourlyRateInr: 650,
    shiftRateInr: 2950,
    monthlyRateInr: null,
    rating: 4.8,
    reviewsCount: 72,
    replacementPolicy: 'Reschedule free or assign peer BPT',
    gender: 'female',
    isAvailableToday: true,
  },
];

export function computeHomeCareEstimate(provider, bookingMode = 'shift_12h', hoursCount = 2) {
  if (!provider) return { totalInr: 0, durationLabel: '' };
  if (bookingMode === 'hourly') {
    const hrs = Math.max(1, Math.min(12, Number(hoursCount || 2)));
    return {
      totalInr: Math.round(Number(provider.hourlyRateInr || 300) * hrs),
      durationLabel: `${hrs} Hour${hrs > 1 ? 's' : ''}`,
    };
  }
  if (bookingMode === 'per_trip') {
    return {
      totalInr: Math.round(Number(provider.shiftRateInr || 950)),
      durationLabel: 'Full Hospital Visit (up to 6h)',
    };
  }
  if (bookingMode === 'package_5') {
    return {
      totalInr: Math.round(Number(provider.hourlyRateInr || 500) * 5 * 0.9),
      durationLabel: '5-Session Care Package',
    };
  }
  return {
    totalInr: Math.round(Number(provider.shiftRateInr || 1150)),
    durationLabel: '12-Hour Shift',
  };
}

export function formatCareInr(val) {
  const n = Number(val || 0);
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function getNextCareSimulationStep(booking) {
  const existingTypes = new Set((booking?.careLogs || []).map((l) => l.eventType));
  if (booking?.category === 'hospital_companion') {
    if (booking.status === 'confirmed') {
      return {
        transitionStatus: 'en_route',
        eventType: 'note',
        title: `${booking.providerName} is en route to ${booking.hospitalName || 'pickup location'}`,
        detail: 'Arriving in approximately 15 minutes with verified agency ID.',
        statusBadge: 'info',
      };
    }
    if (booking.status === 'en_route') {
      return {
        transitionStatus: 'in_progress',
        arrivalOtp: booking.arrivalOtp,
        eventType: 'arrived',
        title: `Met ${booking.patientName} at ${booking.hospitalName || 'Gate 2'} (OTP Verified)`,
        detail: `Arrival Safety OTP ${booking.arrivalOtp} confirmed.`,
        statusBadge: 'completed',
      };
    }
    if (!existingTypes.has('hospital_checkin')) {
      return {
        eventType: 'hospital_checkin',
        title: 'OPD registration & wheelchair ready',
        detail: 'Checked in at reception desk and seated comfortably near consultation room.',
        statusBadge: 'completed',
      };
    }
    if (!existingTypes.has('report_collected')) {
      return {
        eventType: 'report_collected',
        title: 'Lab reports & prescription summary collected',
        detail: 'Copies ready to share with family in Health Records.',
        statusBadge: 'completed',
      };
    }
    return {
      transitionStatus: 'completed',
      eventType: 'departed',
      title: `Safely back home — Companion visit completed`,
      detail: `${booking.patientName} escorted home and settled comfortably.`,
      statusBadge: 'completed',
    };
  }

  // Standard caretaker / nursing / physio shift flow
  if (booking?.status === 'confirmed') {
    return {
      transitionStatus: 'en_route',
      eventType: 'note',
      title: `${booking.providerName} is en route`,
      detail: 'Expected arrival in ~15 minutes. Keep 4-digit OTP ready.',
      statusBadge: 'info',
    };
  }
  if (booking?.status === 'en_route') {
    return {
      transitionStatus: 'in_progress',
      arrivalOtp: booking.arrivalOtp,
      eventType: 'arrived',
      title: 'Arrived on time (Arrival OTP verified)',
      detail: `Safety OTP ${booking.arrivalOtp} verified with family.`,
      statusBadge: 'completed',
    };
  }
  if (!existingTypes.has('meal')) {
    return {
      eventType: 'meal',
      title: 'Morning meal & medicine reminder completed',
      detail: 'Warm breakfast served, hydration offered, scheduled morning medicines reminded.',
      statusBadge: 'completed',
    };
  }
  if (!existingTypes.has('mobility')) {
    return {
      eventType: 'mobility',
      title: 'Assisted walk & hydration check completed',
      detail: '15-minute indoor mobility walk completed safely; patient comfortable.',
      statusBadge: 'completed',
    };
  }
  return {
    transitionStatus: 'completed',
    eventType: 'departed',
    title: 'Shift completed — Handover summary shared',
    detail: 'All scheduled care tasks logged for family review.',
    statusBadge: 'completed',
  };
}
