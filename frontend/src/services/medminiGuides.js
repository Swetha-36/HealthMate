// Only fixed, patient-facing routes. Never derive a route or record ID from chat text.
export const patientTabs = ['Home', 'Medicines', 'HealthRecords', 'Appointments', 'Profile'];

function tour(route, label, steps, section = '') {
  return { route, label, steps, section };
}

export const guides = {
  Home: tour('Home', 'Home', [
    'Pick a time on the navy card to see that dose. Review dose takes you to its row.',
    'Use History for the full log. Selecting a time leaves your log unchanged.',
  ]),
  AddMedicine: tour('AddMedicine', 'Add medicine', [
    'Check Medicine Name, dosage and type against your prescription. Replace any sample values.',
    'Choose Frequency. Check each scheduled time and the start and end dates.',
    'Review food instructions. Add notes or attach a prescription if you want.',
    'Check the details. Tap Save Medicine only when ready. Finishing this guide saves nothing.',
  ]),
  Medicines: tour('Medicines', 'Medicines', [
    'Use the search box or filters to find a medicine. Tap its card for the schedule and history.',
    'The bell opens reminder settings. Use Add to enter a new medicine.',
  ]),
  MedicineDetails: tour('MedicineDetails', 'Medicine details', [
    'Review today’s schedule here. Scroll down for adherence, dose history and prescription details.',
  ]),
  MedicineHistory: tour('MedicineHistory', 'Dose history', [
    'Choose the time period, then scroll to Dose Log to check individual entries.',
  ]),
  MedicineReminderSettings: tour('MedicineReminderSettings', 'Reminder settings', [
    'Check the sound switch and reminder tone.',
    'Review the vibration pattern. Use Test Sound & Vibration to try it.',
    'Review snooze and display preferences. Preview shows the reminder screen.',
  ]),
  HealthRecords: tour('HealthRecords', 'Health records', [
    'Use Upload at the top to add a file. To find an existing report, use search or a category.',
    'Tap Preview on a record to read it. Close the preview to return here.',
  ]),
  Appointments: tour(
    'Appointments',
    'Visits',
    [
      'Choose Find Doctors and select a consultation type. Search by name or specialty.',
      'Open a doctor’s profile to review availability. Choose a slot yourself before confirming.',
    ],
    'discover',
  ),
  visits: tour(
    'Appointments',
    'My visits',
    ['Use My visits to review appointments. Choose the visit you want to manage.'],
    'myAppointments',
  ),
  DoctorProfile: tour('DoctorProfile', 'Doctor profile', [
    'Check the clinician, consultation options and fees. Use the booking control to choose a date.',
  ]),
  BookAppointment: tour('BookAppointment', 'Booking', [
    'Check the consultation type, choose a date and an available time.',
    'Review the visit reason and appointment summary before confirming. This guide never books for you.',
  ]),
  Profile: tour('Profile', 'Profile', [
    'Use Edit for personal details. Emergency Card and Notifications are below your name.',
    'Open Family Hub to review linked profiles and consent.',
  ]),
  EditProfile: tour('EditProfile', 'Edit profile', [
    'Check your name, birth date and contact details.',
    'Review your clinical details, allergies and emergency instructions.',
    'Check the emergency contact and phone. Use Save Patient Profile when ready.',
  ]),
  EmergencyCard: tour('EmergencyCard', 'Emergency card', [
    'Review the medical details and emergency contact. Opening this screen does not call anyone.',
  ]),
  Notifications: tour('Notifications', 'Notifications', [
    'Use the settings button at the top to review alert preferences. Scroll to check recent alerts.',
  ]),
  FamilyHub: tour('FamilyHub', 'Family Hub', [
    'Choose a linked member to view their profile. Use the add control to set up a family member.',
  ]),
  FamilyMemberDetail: tour('FamilyMemberDetail', 'Member details', [
    'Check the selected member’s name and permissions before reviewing shared information.',
  ]),
  AddFamilyMember: tour('AddFamilyMember', 'Family member', [
    'Enter the member’s identity and relationship, then check their contact details.',
    'Review medical details and access consent with the person before saving.',
  ]),
  MedicalCare: tour('MedicalCare', 'Medical care', [
    'Browse doctors, nearby hospitals, video visits, and your appointments from one place.',
  ]),
  HomeHealthcare: tour('HomeHealthcare', 'Home healthcare', [
    'Browse verified caretakers, home nurses, physiotherapists, and hospital companions with Gov ID, background checks, arrival OTPs, and live family care logs.',
  ]),
  Pharmacy: tour('Pharmacy', 'Pharmacy', [
    'Review low-stock refill alerts, compare licensed pharmacies, attach a prescription or request a callback, and track active deliveries live.',
  ]),
  Diagnostics: tour('Diagnostics', 'Diagnostics', [
    'Book home blood collection or imaging scans at NABL labs, track technician OTPs, review biomarkers in Health Records, and ask Medmini for plain-language explanations.',
  ]),
  FamilyCare: tour('FamilyCare', 'Family care', [
    'Open Family Hub to review linked profiles and consent-gated monitoring.',
  ]),
  EmergencyServices: tour('EmergencyServices', 'Emergency', [
    'Reach Emergency SOS, Medical ID, contacts, or nearby emergency hospitals right away.',
  ]),
  ChildcareMeds: tour('ChildcareMeds', 'Childcare OTC Meds', [
    'Browse no-prescription pediatric relief options, confirm age & weight rules, and tap a pediatric specialist anytime.',
  ]),
  ChildcareVaccines: tour('ChildcareVaccines', '0–3y Vaccination Guide', [
    'Explore newborn through age 3 immunizations, filter by age milestone or disease, and book a pediatric visit.',
  ]),
  NewbornScreening: tour('NewbornScreening', 'Newborn Screening', [
    'Set up your baby’s birth-clock timeline to track 24–72h heel-prick DBS, CCHD oxygen, hearing, eye, and hip screens.',
    'Use the 6-Swatch Daylight Stool Color Card for Day-14 biliary atresia checks, and remember every flag is preliminary until confirmed by your pediatrician.',
  ]),
};

/** @type {Array<[RegExp,string]>} */
const intents = [
  [
    /\b(?:add|enter|register|create|new|set up)\b.*\b(?:medicines?|medications?|pills?|meds?|drug|prescription)\b/,
    'AddMedicine',
  ],
  [/\b(?:add|invite|link|register)\b.*\b(?:member|relative|parent|family)\b/, 'AddFamilyMember'],
  [/family|relative|dependent/, 'FamilyHub'],
  [/emergency (?:medical )?(?:card|id)|medical id/, 'EmergencyCard'],
  [/emergency services?|ambulance/, 'EmergencyServices'],
  [/nurse|caretaker|caregiver|physiotherap|home healthcare|home care/, 'HomeHealthcare'],
  [/order medicines?|pharmacy|refills?/, 'Pharmacy'],
  [/blood test|lab test|diagnostics?|mri|ct scan/, 'Diagnostics'],
  [/medical care|nearby hospitals?|show hospitals?/, 'MedicalCare'],
  [/family care/, 'FamilyCare'],
  [/vaccin|immuniz|bcg|mmr|chickenpox|rotavirus|polio/, 'ChildcareVaccines'],
  [
    /newborn screening|heel ?prick|jaundice|pale stool|biliary atresia|g6pd|cchd|hearing test|\boae\b|\brop\b|\bddh\b/,
    'NewbornScreening',
  ],
  [/pediatric|childcare|newborn|diaper rash|teething/, 'ChildcareMeds'],
  [
    /edit.*profile|update.*profile|change.*profile|blood group|allergies|emergency contact|phone number/,
    'EditProfile',
  ],
  [/reminder|snooze settings|vibration|alarm|ringtone/, 'MedicineReminderSettings'],
  [/notification|alerts/, 'Notifications'],
  [/history|adherence|dose log/, 'MedicineHistory'],
  [/report|upload|records?|document|pdf|file/, 'HealthRecords'],
  [/my (?:visits?|appointments?)|reschedule|cancel.*(?:visit|appointment)/, 'visits'],
  [/appointment|doctor|consultation|visit|book a slot/, 'Appointments'],
  [/medicin|medication|pills?|\bmeds?\b|dose/, 'Medicines'],
  [/profile|account/, 'Profile'],
  [/home|dashboard/, 'Home'],
];

export function findGuide(input, screen) {
  const text = input
    .toLowerCase()
    .replace(/[?!.,]/g, '')
    .trim();
  if (/doctor ?(?:portal|dashboard)|sign ?in|log ?in|admin/.test(text)) return null;
  if (/^where are my (health )?(records|reports|documents)$/.test(text)) return null;
  if (
    /^(?:help|guide me|show me around|help me here|how (?:do i use|does) this (?:page|screen|work)(?: work)?|what is this (?:screen|page)|help me with this screen|what can i do here|explain this (?:page|screen)|where am i)$/.test(
      text,
    )
  )
    return screen;
  if (
    !/\b(?:go to|navigate|take me|open|show|where|how (?:do|can|to)|help|guide|add|new|upload|book|edit|find|set up|update|create|change|register|reschedule|need|order)\b/.test(
      text,
    )
  )
    return null;
  if (
    /\b(?:dont|don't|not|never|stop|avoid|should|recommend|symptoms?|pain|sick|overdose)\b/.test(
      text,
    )
  )
    return null;
  return intents.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

// Narrow follow-ups can start at a later step without skipping form validation.
export function guideRequest(input, screen) {
  const text = input.toLowerCase().trim();
  if (/\b(?:not|never|should|recommend|stop|pain|symptom|overdose|avoid|don't)\b/.test(text))
    return null;
  const request = /\b(?:where|how|find|show|jump|take me|open|which|help)\b/.test(text);
  if (request && screen === 'AddMedicine') {
    if (/attach|prescription file|notes|food instruction/.test(text))
      return { id: screen, index: 2 };
    if (/save (?:it|this|medicine)|save button/.test(text)) return { id: screen, index: 3 };
    if (/timing|frequency|schedule time|set (?:a |the )?time|start date|end date/.test(text))
      return { id: screen, index: 1 };
  }
  if (request && /emergency contact/.test(text)) return { id: 'EditProfile', index: 2 };
  if (request && /allergies|blood group/.test(text)) return { id: 'EditProfile', index: 1 };
  if (request && /vibration/.test(text)) return { id: 'MedicineReminderSettings', index: 1 };
  const id = findGuide(text, screen);
  return id && Object.hasOwn(guides, id) ? { id, index: 0 } : null;
}
