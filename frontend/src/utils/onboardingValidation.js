import { parseLocalDate } from './dateUtils';
import { validateEmail, validatePhone } from './validators';

export const PROFILE_REQUIRED_FIELDS = [
  'fullName',
  'dateOfBirth',
  'age',
  'gender',
  'bloodGroup',
  'weight',
  'height',
  'systolic',
  'diastolic',
  'address',
  'ec1Name',
  'ec1Relationship',
  'ec1Phone',
];

export function emptyPatientForm(fullName = '') {
  return {
    fullName,
    dateOfBirth: '',
    age: '',
    gender: '',
    bloodGroup: '',
    weight: '',
    height: '',
    systolic: '',
    diastolic: '',
    address: '',
    ec1Name: '',
    ec1Relationship: '',
    ec1Phone: '',
    ec2Name: '',
    ec2Relationship: '',
    ec2Phone: '',
  };
}

export function ageFromDateOfBirth(dateStr) {
  const dob = parseLocalDate(dateStr);
  if (!dob) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDelta = today.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? String(age) : '';
}

export function profileCompletion(form) {
  const filled = PROFILE_REQUIRED_FIELDS.filter(
    (key) => String(form[key] ?? '').trim() !== ''
  ).length;
  return Math.round((filled / PROFILE_REQUIRED_FIELDS.length) * 100);
}

function readDecimal(value) {
  const trimmed = String(value ?? '').trim().replace(/\.$/, '');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

function readInt(value) {
  const trimmed = String(value ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!String(email ?? '').trim()) {
    errors.email = 'Email address is required.';
  } else if (!validateEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!String(password ?? '').trim()) {
    errors.password = 'Password is required.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateSignUp({ fullName, email, password, confirmPassword, acceptedTerms }) {
  const errors = {};
  if (!String(fullName ?? '').trim() || String(fullName).trim().length < 2) {
    errors.fullName = 'Full name is required (at least 2 characters).';
  }
  if (!String(email ?? '').trim()) {
    errors.email = 'Email address is required.';
  } else if (!validateEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!String(password ?? '').trim()) {
    errors.password = 'Password is required.';
  }
  if (!String(confirmPassword ?? '').trim()) {
    errors.confirmPassword = 'Confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (!acceptedTerms) {
    errors.acceptedTerms = 'Please accept the Terms and Conditions.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateForgotPassword(email) {
  const errors = {};
  if (!String(email ?? '').trim()) {
    errors.email = 'Email address is required.';
  } else if (!validateEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

function validateContact(prefix, form, errors, required) {
  const name = String(form[`${prefix}Name`] ?? '').trim();
  const relationship = String(form[`${prefix}Relationship`] ?? '').trim();
  const phone = String(form[`${prefix}Phone`] ?? '').trim();
  const started = Boolean(name || relationship || phone);

  if (!required && !started) return;

  if (name.length < 2) {
    errors[`${prefix}Name`] = 'Enter the contact’s full name.';
  }
  if (!relationship) {
    errors[`${prefix}Relationship`] = 'Select a relationship.';
  }
  if (!validatePhone(phone)) {
    errors[`${prefix}Phone`] = 'Enter a valid phone number.';
  }
}

export function validatePatientDetails(form) {
  const errors = {};

  if (!String(form.fullName ?? '').trim() || String(form.fullName).trim().length < 2) {
    errors.fullName = 'Full name is required (at least 2 characters).';
  }

  const dob = parseLocalDate(form.dateOfBirth);
  if (!dob) {
    errors.dateOfBirth = 'Select your date of birth.';
  } else if (dob > new Date()) {
    errors.dateOfBirth = 'Date of birth cannot be in the future.';
  }

  const age = readInt(form.age);
  if (age === null) {
    errors.age = 'Enter your age as a whole number.';
  } else if (age < 0 || age > 120) {
    errors.age = 'Enter an age between 0 and 120.';
  }

  if (!form.gender) {
    errors.gender = 'Select a gender.';
  }
  if (!form.bloodGroup) {
    errors.bloodGroup = 'Select a blood group.';
  }

  const weight = readDecimal(form.weight);
  if (weight === null || weight <= 0) {
    errors.weight = 'Enter your weight in kilograms.';
  } else if (weight < 2 || weight > 400) {
    errors.weight = 'Enter a weight between 2 and 400 kg.';
  }

  const height = readDecimal(form.height);
  if (height === null || height <= 0) {
    errors.height = 'Enter your height in centimeters.';
  } else if (height < 40 || height > 250) {
    errors.height = 'Enter a height between 40 and 250 cm.';
  }

  const systolic = readInt(form.systolic);
  const diastolic = readInt(form.diastolic);
  if (systolic === null) {
    errors.systolic = 'Enter systolic pressure.';
  } else if (systolic < 60 || systolic > 260) {
    errors.systolic = 'Enter a systolic value between 60 and 260.';
  }
  if (diastolic === null) {
    errors.diastolic = 'Enter diastolic pressure.';
  } else if (diastolic < 30 || diastolic > 160) {
    errors.diastolic = 'Enter a diastolic value between 30 and 160.';
  }
  if (
    systolic !== null &&
    diastolic !== null &&
    !errors.systolic &&
    !errors.diastolic &&
    systolic <= diastolic
  ) {
    errors.systolic = 'Systolic pressure should be higher than diastolic.';
  }

  if (!String(form.address ?? '').trim() || String(form.address).trim().length < 5) {
    errors.address = 'Enter your address (at least 5 characters).';
  }

  validateContact('ec1', form, errors, true);
  validateContact('ec2', form, errors, false);

  return { isValid: Object.keys(errors).length === 0, errors };
}
