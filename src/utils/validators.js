import { parseLocalDate, parseTime24 } from './dateUtils.js';

export function validateEmail(email) {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePhone(phone) {
  if (!phone) return false;
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function validateProfileForm(profile) {
  const errors = {};

  if (!profile.fullName || profile.fullName.trim().length < 2) {
    errors.fullName = 'Full name is required (at least 2 characters).';
  }

  const dob = parseLocalDate(profile.dateOfBirth);
  if (!dob) {
    errors.dateOfBirth = 'Enter a valid date of birth (YYYY-MM-DD).';
  } else if (dob > new Date()) {
    errors.dateOfBirth = 'Date of birth cannot be in the future.';
  }

  if (!profile.gender) {
    errors.gender = 'Please select a gender.';
  }

  if (!validatePhone(profile.phone)) {
    errors.phone = 'Enter a valid phone number.';
  }

  if (profile.email && !validateEmail(profile.email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!profile.bloodGroup) {
    errors.bloodGroup = 'Please select a blood group.';
  }

  if (!profile.emergencyContactName || profile.emergencyContactName.trim().length < 2) {
    errors.emergencyContactName = 'Emergency contact name is required.';
  }

  if (!validatePhone(profile.emergencyContactPhone)) {
    errors.emergencyContactPhone = 'Valid emergency contact phone is required.';
  }

  if (profile.height && (Number.isNaN(Number(profile.height)) || Number(profile.height) <= 0)) {
    errors.height = 'Height must be a positive number (cm).';
  }

  if (profile.weight && (Number.isNaN(Number(profile.weight)) || Number(profile.weight) <= 0)) {
    errors.weight = 'Weight must be a positive number (kg).';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateMedicineForm(medicine) {
  const errors = {};

  if (!medicine.name || medicine.name.trim().length < 2) {
    errors.name = 'Medicine name is required.';
  }

  if (!medicine.dosage || medicine.dosage.trim().length < 1) {
    errors.dosage = 'Dosage is required (e.g. 1 tablet, 5 ml).';
  }

  if (!medicine.type) {
    errors.type = 'Select a medicine type.';
  }

  if (!medicine.timings || medicine.timings.length === 0) {
    errors.timings = 'At least one scheduled time is required.';
  } else {
    const invalidTime = medicine.timings.find((t) => !parseTime24(t));
    if (invalidTime) {
      errors.timings = `Invalid time "${invalidTime}". Use 24-hour HH:mm format.`;
    }
  }

  const start = parseLocalDate(medicine.startDate);
  if (!start) {
    errors.startDate = 'Valid start date is required (YYYY-MM-DD).';
  }

  if (medicine.endDate && medicine.endDate.trim() !== '') {
    const end = parseLocalDate(medicine.endDate);
    if (!end) {
      errors.endDate = 'End date must be YYYY-MM-DD or left blank.';
    } else if (start && end < start) {
      errors.endDate = 'End date cannot be earlier than start date.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateAppointmentForm(appt) {
  const errors = {};

  if (!appt.doctorName || appt.doctorName.trim().length < 2) {
    errors.doctorName = 'Doctor name is required.';
  }

  if (appt.consultationType !== 'Video' && (!appt.hospitalName || appt.hospitalName.trim().length < 2)) {
    errors.hospitalName = 'Hospital or clinic name is required.';
  }

  if (!parseLocalDate(appt.date)) {
    errors.date = 'Valid appointment date is required (YYYY-MM-DD).';
  }

  if (!parseTime24(appt.time)) {
    errors.time = 'Valid appointment time is required (HH:mm).';
  }

  if (!appt.reason || appt.reason.trim().length < 2) {
    errors.reason = 'Please enter the reason for your appointment.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateBookingInput(input) {
  const errors = {};

  if (!input.doctorId) {
    errors.doctorId = 'Please select a doctor.';
  }

  if (!['In-Person', 'Video'].includes(input.consultationType)) {
    errors.consultationType = 'Select In-Person or Video consultation.';
  }

  if (!parseLocalDate(input.date)) {
    errors.date = 'Please select a valid appointment date.';
  }

  if (!parseTime24(input.time)) {
    errors.time = 'Please select an available time slot.';
  }

  if (!input.reason || input.reason.trim().length < 3) {
    errors.reason = 'Please describe your symptoms or reason for visit (min 3 characters).';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateFamilyMemberForm(member) {
  const baseValidation = validateProfileForm(member);
  const errors = { ...baseValidation.errors };

  if (!member.relationship || member.relationship.trim().length < 2) {
    errors.relationship = 'Please select or enter a relationship.';
  }

  if (!member.role || !['Admin', 'Caregiver', 'Member', 'Dependent'].includes(member.role)) {
    errors.role = 'Please select a family role.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
