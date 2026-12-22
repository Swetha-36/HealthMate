/**
 * Centralized single source of truth for HealthMate Healthcare Services
 * navigation, sidebar search, destination screens, and backend availability.
 *
 * Pure ES module so it can be imported directly by both React Native and
 * Node regression tests (`node --test tests/*.test.mjs`).
 */

export const SERVICE_AVAILABILITY = {
  AVAILABLE: 'available',
  COMING_SOON: 'coming_soon',
};

export const SERVICE_ROUTE_NAMES = {
  MEDICAL_CARE: 'MedicalCare',
  HOME_HEALTHCARE: 'HomeHealthcare',
  PHARMACY: 'Pharmacy',
  DIAGNOSTICS: 'Diagnostics',
  FAMILY_CARE: 'FamilyCare',
  EMERGENCY_SERVICES: 'EmergencyServices',
};

/**
 * Primary sidebar categories (direct navigation only — no nested accordions).
 */
export const SERVICE_CATEGORIES = [
  {
    id: 'medical-care',
    title: 'Medical Care',
    subtitle: 'Doctors, hospitals & visits',
    icon: 'Stethoscope',
    route: SERVICE_ROUTE_NAMES.MEDICAL_CARE,
    keywords: [
      'doctor',
      'doctors',
      'hospital',
      'hospitals',
      'nearby hospital',
      'video',
      'video consultation',
      'consultation',
      'appointment',
      'appointments',
      'book',
      'clinic',
      'prescription',
      'specialist',
      'follow-up',
      'follow up',
    ],
    enabled: true,
    category: 'standard',
    group: 'primary',
    directShortcuts: [
      {
        terms: ['hospital', 'hospitals', 'nearby hospital', 'nearby hospitals'],
        targetType: 'stack',
        route: 'NearbyHospitals',
      },
      {
        terms: ['video consultation', 'video call', 'telehealth'],
        targetType: 'tab',
        route: 'Appointments',
        params: { initialSection: 'discover' },
      },
    ],
  },
  {
    id: 'home-healthcare',
    title: 'Home Healthcare',
    subtitle: 'Nurses, physio & equipment',
    icon: 'HousePlus',
    route: SERVICE_ROUTE_NAMES.HOME_HEALTHCARE,
    keywords: [
      'nurse',
      'nurses',
      'caretaker',
      'caretakers',
      'caregiver',
      'physiotherapy',
      'physio',
      'physiotherapist',
      'wheelchair',
      'equipment',
      'medical equipment',
      'home visit',
      'elderly',
      'post-surgery',
      'recovery',
      'companion',
      'home care',
    ],
    enabled: true,
    category: 'standard',
    group: 'primary',
  },
  {
    id: 'pharmacy',
    title: 'Pharmacy',
    subtitle: 'Delivery & refills',
    icon: 'Pill',
    route: SERVICE_ROUTE_NAMES.PHARMACY,
    keywords: [
      'medicine',
      'medicines',
      'pharmacy',
      'refill',
      'refills',
      'delivery',
      'order',
      'orders',
      'track order',
      'prescription',
      'tablet',
      'capsule',
    ],
    enabled: true,
    category: 'standard',
    group: 'primary',
  },
  {
    id: 'diagnostics',
    title: 'Diagnostics',
    subtitle: 'Lab tests, scans & reports',
    icon: 'Microscope',
    route: SERVICE_ROUTE_NAMES.DIAGNOSTICS,
    keywords: [
      'blood test',
      'blood tests',
      'lab',
      'lab test',
      'lab tests',
      'scan',
      'scans',
      'mri',
      'ct',
      'x-ray',
      'report',
      'reports',
      'diagnostic',
      'diagnostics',
      'sample collection',
      'health package',
      'pathology',
    ],
    enabled: true,
    category: 'standard',
    group: 'primary',
    directShortcuts: [
      {
        terms: ['my reports', 'reports'],
        targetType: 'tab',
        route: 'HealthRecords',
      },
    ],
  },
  {
    id: 'family-care',
    title: 'Family Care',
    subtitle: 'Eldercare & monitoring',
    icon: 'Users',
    route: SERVICE_ROUTE_NAMES.FAMILY_CARE,
    keywords: [
      'family',
      'parents',
      'parent',
      'elder',
      'eldercare',
      'elderly',
      'caregiver',
      'monitoring',
      'dependent',
      'relative',
      'members',
      'shared records',
    ],
    enabled: true,
    category: 'standard',
    group: 'primary',
  },
  {
    id: 'emergency',
    title: 'Emergency',
    subtitle: 'Ambulance & Medical ID',
    icon: 'ShieldAlert',
    route: SERVICE_ROUTE_NAMES.EMERGENCY_SERVICES,
    keywords: [
      'emergency',
      'ambulance',
      'sos',
      'medical id',
      'emergency card',
      'emergency contact',
      'urgent',
      'er',
      'casualty',
      'help',
    ],
    enabled: true,
    category: 'emergency',
    group: 'priority',
    directShortcuts: [
      {
        terms: ['medical id', 'emergency card'],
        targetType: 'stack',
        route: 'EmergencyCard',
      },
    ],
  },
  {
    id: 'medmini-ai',
    title: 'Medmini AI',
    subtitle: 'Voice & care assistance',
    icon: 'MedminiAvatar',
    action: 'OPEN_MEDMINI',
    route: null,
    keywords: [
      'ai',
      'medmini',
      'assistant',
      'voice',
      'chat',
      'chatbot',
      'help',
      'guide',
      'ask',
    ],
    enabled: true,
    category: 'assistant',
    group: 'priority',
  },
];

/**
 * Per-destination service cards. Items connected to working routes use
 * `availability: 'available'`. Future items without backend integration use
 * `availability: 'coming_soon'` and never simulate transactions or live data.
 */
export const SERVICE_PAGE_ITEMS = {
  [SERVICE_ROUTE_NAMES.MEDICAL_CARE]: [
    {
      id: 'find-doctors',
      title: 'Find Doctors',
      subtitle: 'Search specialists & clinics',
      icon: 'Stethoscope',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'discover' },
    },
    {
      id: 'nearby-hospitals',
      title: 'Nearby Hospitals',
      subtitle: 'Browse hospitals & departments',
      icon: 'Building2',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'NearbyHospitals',
    },
    {
      id: 'video-consultations',
      title: 'Video Consultations',
      subtitle: 'Connect with clinicians online',
      icon: 'Video',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'discover' },
    },
    {
      id: 'book-appointment',
      title: 'Book Appointment',
      subtitle: 'Schedule an in-person or video visit',
      icon: 'Calendar',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'discover' },
    },
    {
      id: 'my-appointments',
      title: 'My Appointments',
      subtitle: 'View, reschedule or join visits',
      icon: 'ClipboardList',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'myAppointments' },
    },
    {
      id: 'prescriptions',
      title: 'Prescriptions',
      subtitle: 'Open saved medical documents',
      icon: 'FileText',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'HealthRecords',
    },
    {
      id: 'follow-up-consultations',
      title: 'Follow-up Consultations',
      subtitle: 'Review past & upcoming visits',
      icon: 'RefreshCw',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'myAppointments' },
    },
  ],
  [SERVICE_ROUTE_NAMES.HOME_HEALTHCARE]: [
    {
      id: 'caretakers-nurses',
      title: 'Caretakers & Nurses',
      subtitle: 'Daily support or skilled nursing',
      icon: 'HeartHandshake',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Verified caregiver discovery and home nursing bookings will be enabled once partner scheduling is connected.',
    },
    {
      id: 'physiotherapy',
      title: 'Physiotherapy',
      subtitle: 'Book a home session',
      icon: 'Activity',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Home physiotherapy session booking is not yet connected to a live provider network.',
    },
    {
      id: 'medical-equipment',
      title: 'Medical Equipment',
      subtitle: 'Rent or buy equipment',
      icon: 'Bed',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Rental and purchase of wheelchairs, oxygen devices, and home care equipment awaits catalog integration.',
    },
    {
      id: 'doctor-home-visit',
      title: 'Doctor Home Visit',
      subtitle: 'Consult a doctor at home',
      icon: 'Stethoscope',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'On-site doctor visit booking awaits backend scheduling support. You can book video or clinic visits in Medical Care.',
    },
    {
      id: 'elderly-assistance',
      title: 'Elderly Assistance',
      subtitle: 'Support for your loved ones',
      icon: 'Users',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Dedicated eldercare companion services are planned for a future release.',
    },
    {
      id: 'post-surgery-care',
      title: 'Post-surgery Care',
      subtitle: 'Recovery assistance at home',
      icon: 'Bandage',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Structured post-operative home nursing plans are not yet available for booking.',
    },
    {
      id: 'hospital-companion',
      title: 'Hospital Companion',
      subtitle: 'Assistance during hospital visits',
      icon: 'UserCheck',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Trained hospital visit companion requests will appear here once service partners are onboarded.',
    },
  ],
  [SERVICE_ROUTE_NAMES.PHARMACY]: [
    {
      id: 'search-medicines',
      title: 'Search Medicines',
      subtitle: 'Manage your current medicine list',
      icon: 'Pill',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Medicines',
    },
    {
      id: 'upload-prescription',
      title: 'Upload Prescription',
      subtitle: 'Save a prescription to Health Records',
      icon: 'Upload',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'HealthRecords',
      params: { openUpload: true },
    },
    {
      id: 'prescription-refills',
      title: 'Prescription Refills',
      subtitle: 'Reorder active prescriptions',
      icon: 'RefreshCw',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Refill ordering is separate from adherence tracking and awaits pharmacy partner integration.',
    },
    {
      id: 'medicine-delivery',
      title: 'Medicine Delivery',
      subtitle: 'Doorstep pharmacy fulfillment',
      icon: 'Truck',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Online pharmacy checkout and delivery are not active yet. No orders or inventory changes are simulated.',
    },
    {
      id: 'my-orders',
      title: 'My Orders',
      subtitle: 'View past pharmacy purchases',
      icon: 'ShoppingBag',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Order history will appear here once pharmacy ordering is connected.',
    },
    {
      id: 'track-orders',
      title: 'Track Orders',
      subtitle: 'Check delivery progress',
      icon: 'Package',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Live delivery tracking requires an active pharmacy courier integration.',
    },
    {
      id: 'order-for-family',
      title: 'Order for Family',
      subtitle: 'Authorized family refills',
      icon: 'Users',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Ordering for linked family members requires pharmacy integration and explicit member consent.',
    },
  ],
  [SERVICE_ROUTE_NAMES.DIAGNOSTICS]: [
    {
      id: 'my-reports',
      title: 'My Reports',
      subtitle: 'Open uploaded tests & scans',
      icon: 'FileText',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'HealthRecords',
    },
    {
      id: 'book-lab-tests',
      title: 'Book Lab Tests',
      subtitle: 'Schedule pathology & blood work',
      icon: 'FlaskConical',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Online laboratory booking is not yet connected to live diagnostic labs.',
    },
    {
      id: 'home-sample-collection',
      title: 'Home Sample Collection',
      subtitle: 'Trained phlebotomist visit',
      icon: 'Home',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Home sample pickup slots await diagnostic lab partner integration.',
    },
    {
      id: 'diagnostic-centres',
      title: 'Diagnostic Centres',
      subtitle: 'Locate accredited testing centres',
      icon: 'Building2',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Diagnostic centre listings and slot availability are not live yet.',
    },
    {
      id: 'mri-ct-scans',
      title: 'MRI and CT Scans',
      subtitle: 'Imaging centres & appointments',
      icon: 'ScanLine',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Imaging appointment scheduling awaits radiology partner integration.',
    },
    {
      id: 'blood-tests',
      title: 'Blood Tests',
      subtitle: 'CBC, lipid, glucose & thyroid panels',
      icon: 'TestTube',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Blood test booking is planned for a future release.',
    },
    {
      id: 'health-packages',
      title: 'Health Packages',
      subtitle: 'Preventive checkup bundles',
      icon: 'Package',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Preventive checkup packages will be listed once pricing and labs are verified.',
    },
    {
      id: 'upcoming-tests',
      title: 'Upcoming Tests',
      subtitle: 'Confirmed lab & scan schedule',
      icon: 'Clock',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'No laboratory bookings are simulated. Confirmed tests will appear here once connected.',
    },
  ],
  [SERVICE_ROUTE_NAMES.FAMILY_CARE]: [
    {
      id: 'family-members',
      title: 'Family Members',
      subtitle: 'View authorized linked profiles',
      icon: 'Users',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'FamilyHub',
    },
    {
      id: 'elderly-care',
      title: 'Elderly Care',
      subtitle: 'Check consent-gated care overview',
      icon: 'HeartHandshake',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'FamilyHub',
    },
    {
      id: 'family-medicine-monitoring',
      title: 'Family Medicine Monitoring',
      subtitle: 'Review permitted dose alerts',
      icon: 'Pill',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'FamilyHub',
    },
    {
      id: 'family-appointments',
      title: 'Family Appointments',
      subtitle: 'Manage scheduled consultations',
      icon: 'Calendar',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'tab',
      route: 'Appointments',
      params: { initialSection: 'myAppointments' },
    },
    {
      id: 'shared-health-records',
      title: 'Shared Health Records',
      subtitle: 'Respect member access permissions',
      icon: 'Lock',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'FamilyHub',
    },
    {
      id: 'caregiver-management',
      title: 'Caregiver Management',
      subtitle: 'Manage family roles & consent',
      icon: 'UserCheck',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'FamilyHub',
    },
    {
      id: 'family-emergency-contacts',
      title: 'Emergency Contacts',
      subtitle: 'View your emergency card contacts',
      icon: 'PhoneCall',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'EmergencyCard',
    },
  ],
  [SERVICE_ROUTE_NAMES.EMERGENCY_SERVICES]: [
    {
      id: 'ambulance-request',
      title: 'Ambulance Request',
      subtitle: 'Open emergency SOS dispatch flow',
      icon: 'Ambulance',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'EmergencySos',
      tone: 'emergency',
    },
    {
      id: 'live-ambulance-tracking',
      title: 'Live Ambulance Tracking',
      subtitle: 'Real-time dispatch location',
      icon: 'MapPin',
      availability: SERVICE_AVAILABILITY.COMING_SOON,
      detail: 'Live GPS ambulance tracking requires an active emergency dispatch provider. No simulated vehicle location is displayed.',
      tone: 'emergency',
    },
    {
      id: 'emergency-medical-id',
      title: 'Emergency Medical ID',
      subtitle: 'Blood group, allergies & QR card',
      icon: 'ShieldAlert',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'EmergencyCard',
      tone: 'emergency',
    },
    {
      id: 'emergency-contacts',
      title: 'Emergency Contacts',
      subtitle: 'Call your saved emergency contact',
      icon: 'PhoneCall',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'EmergencyCard',
      tone: 'emergency',
    },
    {
      id: 'nearby-emergency-hospitals',
      title: 'Nearby Emergency Hospitals',
      subtitle: 'Find nearby emergency care',
      icon: 'Building2',
      availability: SERVICE_AVAILABILITY.AVAILABLE,
      targetType: 'stack',
      route: 'NearbyHospitals',
      tone: 'emergency',
    },
  ],
};

/**
 * Pure local case-insensitive filter over centralized service categories.
 * Returns matching categories plus any unambiguous direct shortcut match.
 * @param {string} rawQuery
 * @returns {Array<object>}
 */
export function filterServiceCategories(rawQuery = '') {
  const query = String(rawQuery || '').trim().toLowerCase();
  const enabled = SERVICE_CATEGORIES.filter((c) => c.enabled);
  if (!query) return enabled;

  return enabled.filter((item) => {
    const titleMatch = item.title.toLowerCase().includes(query);
    const subtitleMatch = item.subtitle.toLowerCase().includes(query);
    const keywordMatch = item.keywords.some((kw) => kw.toLowerCase().includes(query));
    return titleMatch || subtitleMatch || keywordMatch;
  });
}

/**
 * Finds an unambiguous direct shortcut match when a user searches a specific
 * existing feature (e.g. "hospital", "medical id", "video consultation").
 * @param {string} rawQuery
 * @param {object} category
 * @returns {{ targetType: 'stack' | 'tab', route: string, params?: object } | null}
 */
export function findDirectServiceShortcut(rawQuery, category) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query || !category?.directShortcuts) return null;
  for (const shortcut of category.directShortcuts) {
    if (shortcut.terms.some((term) => term === query)) {
      return {
        targetType: shortcut.targetType,
        route: shortcut.route,
        params: shortcut.params,
      };
    }
  }
  return null;
}
