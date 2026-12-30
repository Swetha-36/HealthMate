// Only constant destinations. Record-specific requests land on an authorized picker.
const commands = new Map();
function add(route, names, params) {
  for (const name of names.split('|')) commands.set(name, { route, params });
}

add('Home', 'home|main menu|dashboard|home screen|homepage|home page|హోమ్|होम');
add('Medicines', 'medicines|medicine|meds|medications|pills|medication list|medicine list|medicine schedule|doses|prescriptions|మందులు|दवाइयां|दवाइयाँ');
add('AddMedicine', 'add my medicine|add medicines|add medicine|add a medicine|add medication|new medicine');
add('MedicineHistory', 'medicine history|medication history|dose history|dose log');
add('MedicineReminderSettings', 'reminders|medicine reminders|reminder settings|medicine reminder settings');
add('HealthRecords', 'records|health records|medical records|documents|reports|health reports|medical reports|హెల్త్ రికార్డ్స్|रिपोर्ट');
add('Appointments', 'appointments|appointment|visits|upcoming appointments|opd queue|consultations|video consultation|doctor chat|visit summary|అపాయింట్మెంట్స్|अपॉइंटमेंट', {initialSection:'myAppointments'});
add('Appointments', 'doctors|doctor|find doctors|find a doctor|book appointment|book an appointment|book a doctor|specialists|doctor search|డాక్టర్|डॉक्टर', {initialSection:'discover'});
add('Profile', 'profile|settings|account|language settings');
add('EditProfile', 'edit profile|emergency contact|profile details');
add('Notifications', 'notifications|alerts');
add('FamilyHub', 'family|family hub|family members|dependents');
add('AddFamilyMember', 'add family member|add a family member');
add('MedicalCare', 'medical care|medical services');
add('FamilyCare', 'family care|child care|childcare');
add('ChildcareMeds', 'child medicines|childcare medicines|kids medicines');
add('ChildcareVaccines', 'vaccines|vaccinations|vaccination schedule|child vaccinations');
add('NewbornScreening', 'newborn screening dashboard|newborn|newborn screening|new born screening|baby screening|newborn care');
add('PregnancyCareHub', 'pregnancy|pregnancy care|pregnancy care hub|maternity|pregnancy tracker');
add('Vitals', 'vitals|vital signs|blood pressure|bp|blood sugar|glucose|weight|heart rate|వైటల్స్|ब्लड प्रेशर');
add('RecoveryAtHome', 'recovery|recovery plan|recovery at home');
add('HomeHealthcare', 'home care|home healthcare|home health care|home nurse|caretaker|caregivers', {initialTab:'find'});
add('HomeHealthcare', 'live care log|active home care', {initialTab:'live'});
add('Pharmacy', 'pharmacy|refills|medicine refills|medical store|ఫార్మసీ|फार्मेसी', {initialTab:'refills'});
add('Pharmacy', 'orders|active orders|track order|track my order|track my orders|pharmacy orders|medicine orders', {initialTab:'active'});
add('Pharmacy', 'order history|past orders', {initialTab:'history'});
add('Diagnostics', 'diagnostics|diagnostic tests|labs|lab tests|blood tests|book a lab test|scans', {initialTab:'book'});
add('Diagnostics', 'lab reports|test results|diagnostic reports|lab results|track tests', {initialTab:'track'});
add('Diagnostics', 'doctor orders', {initialTab:'orders'});
add('NearbyHospitals', 'hospitals|hospitals near me|nearby hospitals|nearest hospital|hospital|ఆసుపత్రులు|अस्पताल');
add('EmergencyServices', 'emergency services');
add('EmergencySos', 'sos|s o s|sos tracking|existing sos|emergency sos');
add('Lifeline', 'lifeline|life line|emergency|emergency lifeline|emergency life line|blood tracker|blood requests|donor qr|check in qr');
add('BloodRequest', 'blood|blood request form|request for blood|blood request|request blood|request blood form|blood donation request|blood sos|sdp|platelets|రక్తం|खून');
add('LifeDonor', 'donor|donor profile|blood donor|donate blood|blood donation|donor registration');
add('LifeTransport', 'an ambulance|ambulance|ambulance dispatch|ambulance tracking|emergency transport|అంబులెన్స్|एम्बुलेंस|एंबुलेंस');
add('LifeStock', 'icu pharmacy|icu stock|icu medicine stock|emergency pharmacy|pharmacy stock|medicine stock');
add('EmergencyCard', 'emergency card|emergency medical id|medical id|medical i d|emergency qr|emergency id|medical card');

export const navigationScreens = new Set(['StaffPortalAuth','MedicineDetails','DoctorProfile','HospitalDetails','BookAppointment','FamilyMemberDetail','BloodTracker','VisitSummary', ...Array.from(commands.values(),x=>x.route)]);

export function medminiDestination(text) {
  const phrase = String(text || '').toLowerCase().replace(/[.,!?।-]+/gu,' ').trim().replace(/\s+/g,' ');
  // Whole-phrase matching keeps negations, symptoms and mixed instructions in chat.
  const name = phrase.replace(/^(?:(?:hey |hi )?med ?mini )?/, '')
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/, '')
    .replace(/^(?:open up|open|go to|take me to|navigate to|show me|show|bring up|switch to|i want to open|i want to go to|i want to see|i need|where is|where are) /, '')
    .replace(/^(?:the |my )/, '')
    .replace(/ (?:please|screen|page|section|खोलो|खोलें|ఓపెన్ చేయి|ఓపెన్ చెయ్యి)$/, '');
  return commands.get(name) || null;
}

export function navigateMedmini(navigation, destination, tabs) {
  const {route, params} = destination;
  if (!navigation?.isReady?.() || !navigationScreens.has(route)) return false;
  if (tabs.includes(route)) navigation.navigate('MainTabs', {screen:route,params});
  else navigation.navigate(route, params);
  return true;
}
