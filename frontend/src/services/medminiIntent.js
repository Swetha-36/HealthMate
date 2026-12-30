import { medminiDestination } from './medminiNavigation.js';

// Closed vocabulary for navigation. Records come from the current user's scoped
// lists. The recognizer cannot supply a route, role, URL or raw route params.
const dictionary = new Map();
function words(canonical, variants) {
  dictionary.set(canonical, canonical);
  for (const phrase of variants.split('|')) dictionary.set(phrase, canonical);
}
words('home', 'होम|मुख्य पेज|హోమ్|హోం|ముఖ్య పేజీ');
words('dashboard', 'डैशबोर्ड|డాష్ బోర్డ్|డాష్‌బోర్డ్');
words(
  'medicines',
  'medications|meds|दवाइयाँ|दवाइयां|दवाएं|दवा|दवाई|दवाइयों की सूची|మందులు|మందుల జాబితా|మెడిసిన్స్|మందు|mandulu|dawai'
);
words('add medicine', 'नई दवा|दवा जोड़ना|కొత్త మందు');
words('dose history', 'दवा का इतिहास|दवा की हिस्ट्री|మందుల చరిత్ర');
words('reminders', 'रिमाइंडर|दवा की याद|రిమైండర్లు|మందుల రిమైండర్లు');
words(
  'appointment',
  'appointments|visit|अपॉइंटमेंट|अपॉइंटमेंट्स|मुलाकात|అపాయింట్మెంట్|అపాయింట్‌మెంట్|అపాయింట్మెంట్లు|అపాయింట్మెంట్స్'
);
words('doctor', 'doctor profile|डॉक्टर|डॉक्टरों|డాక్టర్|డాక్టర్లు|వైద్యులు');
words('book appointment', 'डॉक्टर ढूंढो|अपॉइंटमेंट बुक करना|డాక్టర్ వెతుకు|అపాయింట్మెంట్ బుక్');
words('report', 'reports|document|documents|रिपोर्ट|रिपोर्ट्स|दस्तावेज़|రిపోర్టు|రిపోర్ట్|రిపోర్ట్స్|నివేదిక|నివేదికలు');
words(
  'health records',
  'health record|स्वास्थ्य रिकॉर्ड|मेडिकल रिकॉर्ड|हेल्थ रिकॉर्ड्स|హెల్త్ రికార్డ్స్|ఆరోగ్య రికార్డులు'
);
words('family', 'family member|परिवार|परिवार के सदस्य|ఫ్యామిలీ|కుటుంబం|కుటుంబ సభ్యులు');
words('profile', 'प्रोफाइल|प्रोफ़ाइल|ప్రొఫైల్');
words('edit profile', 'प्रोफाइल बदलना|ప్రొఫైల్ మార్చు');
words('notifications', 'सूचनाएं|सूचनाएँ|नोटिफिकेशन|నోటిఫికేషన్లు|నోటిఫికేషన్స్');
words('hospital', 'hospitals|अस्पताल|हॉस्पिटल|नज़दीकी अस्पताल|ఆసుపత్రి|ఆసుపత్రులు|హాస్పిటల్|దగ్గరలోని ఆసుపత్రులు');
words('pharmacy', 'फार्मेसी|दवा की दुकान|ఫార్మసీ|మందుల షాపు');
words('order', 'orders|pharmacy order|medicine order|ऑर्डर|ఆర్డర్|ఆర్డర్లు');
words('lab reports', 'lab results|लैब रिपोर्ट|जांच रिपोर्ट|ల్యాబ్ రిపోర్ట్స్|ల్యాబ్ రిపోర్ట్');
words(
  'diagnostics',
  'diagnostic booking|lab test|test booking|जांच|जाँच|लैब टेस्ट|డయాగ్నస్టిక్స్|ల్యాబ్ టెస్ట్|పరీక్షలు'
);
words('home care', 'home healthcare|होम केयर|घरेलू देखभाल|హోమ్ కేర్|ఇంటి సంరక్షణ');
words('recovery', 'recovery plan|रिकवरी प्लान|రికవరీ ప్లాన్');
words('vitals', 'वाइटल्स|वाइटल|వైటల్స్');
words('blood pressure', 'bp|बीपी|ब्लड प्रेशर|రక్తపోటు|బీపీ');
words('blood sugar', 'sugar|glucose|शुगर|ब्लड शुगर|షుగర్|రక్తంలో చక్కెర');
words('heart rate', 'pulse|धड़कन|हार्ट रेट|గుండె వేగం');
words('weight', 'वजन|బరువు');
words('pregnancy', 'गर्भावस्था|प्रेगनेंसी|గర్భధారణ|ప్రెగ్నెన్సీ');
words('baby', 'newborn|newborn screening|नवजात|बच्चे की स्क्रीनिंग|శిశువు|నవజాత శిశువు|న్యూబోర్న్ స్క్రీనింగ్');
words('vaccines', 'टीके|टीकाकरण|టీకాలు');
words('lifeline', 'emergency lifeline|लाइफलाइन|आपातकाल|ఎమర్జెన్సీ|లైఫ్ లైన్');
words('blood request', 'रक्त अनुरोध|खून की जरूरत|ब्लड रिक्वेस्ट|రక్తం కావాలి|బ్లడ్ రిక్వెస్ట్');
words('blood tracker', 'blood case|रक्त की स्थिति|ब्लड ट्रैकर|బ్లడ్ ట్రాకర్');
words('donor', 'blood donor|रक्तदाता|रक्तदान|రక్తదాత|రక్తదానం');
words('ambulance', 'एम्बुलेंस|एंबुलेंस|అంబులెన్స్|ఆంబులెన్స్');
words('medical id', 'emergency card|मेडिकल आईडी|मेडिकल कार्ड|మెడికల్ ఐడి|ఎమర్జెన్సీ కార్డ్');
words('icu pharmacy', 'आईसीयू फार्मेसी|ఐసీయూ ఫార్మసీ');
words('blood desk', 'blood bank|ब्लड बैंक|ब्लड डेस्क|బ్లడ్ బ్యాంక్|బ్లడ్ డెస్క్');
words('stock portal', 'stock|inventory|फार्मेसी स्टॉक|स्टॉक|స్టాక్|ఫార్మసీ స్టాక్');
words('sos', 'emergency requests|incidents|आपात अनुरोध|एसओएस|ఎస్ఓఎస్');
words('beds', 'bed board|bed availability|बेड|बिस्तर|పడకలు|బెడ్స్');
words('equipment', 'उपकरण|పరికరాలు');
words('queue', 'opd|opd queue|patient queue|कतार|ओपीडी|ఓపీడీ|క్యూ');
words('patient', 'मरीज|मरीज़|రోగి|పేషెంట్');
words('history', 'past appointments|इतिहास|हिस्ट्री|చరిత్ర|హిస్టరీ');
words('availability', 'schedule settings|उपलब्धता|అందుబాటు');
words('newborn alerts', 'nbs alerts|नवजात अलर्ट|శిశు అలర్ట్స్');
words('video', 'video consults|वीडियो|వీడియో');
words('assignments', 'trips|trip|assignment|यात्रा|असाइनमेंट|ట్రిప్|అసైన్మెంట్లు');
words('latest', 'most recent|last|newest|आखिरी|नवीनतम|पिछली|पिछला|ताज़ा|తాజా|చివరి');
words('next', 'upcoming|अगली|अगला|తదుపరి|తర్వాతి');
words('mother', 'mom|mum|माँ|मां|అమ్మ');
words('father', 'dad|पिता|నాన్న');

words('add family member', 'परिवार में जोड़ें|కుటుంబ సభ్యుడిని జోడించు');
words('medical care', 'चिकित्सा सेवाएं|వైద్య సేవలు');
words('family care', 'परिवार की देखभाल|కుటుంబ సంరక్షణ');
words('child medicines', 'बच्चों की दवाएं|పిల్లల మందులు');
words('emergency services', 'आपातकालीन सेवाएं|అత్యవసర సేవలు');
words('visit summary', 'विजिट सारांश|విజిట్ సారాంశం');
words('oxygen', 'ऑक्सीजन|ఆక్సిజన్');
words('settings', 'सेटिंग्स|సెట్టింగ్స్');
words('order history', 'पुराने ऑर्डर|పాత ఆర్డర్లు');
words('live care log', 'केयर लॉग|కేర్ లాగ్');
words('upcoming', 'आने वाली|రాబోయే');
words('appointment', 'अपॉइंटमेंट्स|अपॉइंटमेंट्स को|అపాయింట్మెంట్స్|అపాయింట్ మెంట్|అపాయింట్మెంట్ లు');
words('next', 'अगले|తరువాతి|నెక్స్ట్|नेक्स्ट');
words('latest', 'लेटेस्ट|सबसे नई|లేటెస్ట్');
words('medicine history', 'दवा का रिकॉर्ड|మందుల హిస్టరీ');
words('notifications', 'नोटिफिकेशंस|నోటిఫికేషన్లు');
words('doctor', 'डॉक्टर साहब|డాక్టరు|వైద్యుడు|doctors');
words('hospital', 'ఆస్పత్రి|హాస్పిటల్స్');
words('medicines', 'दवाइयां|दवाइयाँ|दवाइयों|దవాయిలు|మెడిసిన్లు|మందుల వివరాలు');
words('report', 'రిపోర్టులు|రిపోర్ట్ లు|रिपोर्टें');
words('stock portal', 'stock management|स्टॉक पोर्टल|స్టాక్ పోర్టల్');
words('order', 'pharmacy orders|medicine orders|दवा का ऑर्डर|మందుల ఆర్డర్');
words('doctor orders', 'डॉक्टर के ऑर्डर|డాక్టర్ ఆర్డర్లు');
words('appointment', 'my visits|visits');
words('staff portal', 'team portal|स्टाफ पोर्टल|స్టాఫ్ పోర్టల్');
words('appointments', 'मेरी बुकिंग|నా బుకింగ్స్');
words('video consultation', 'वीडियो कॉल|వీడియో కాల్');
words('doctor chat', 'डॉक्टर चैट|డాక్టర్ చాట్');
words('newborn alerts', 'నవజాత అలర్ట్స్|नवजात अलर्ट');
words('patient', 'patients|రోగులు|मरीज़ों');
words('next', 'अगली|తదుపరి');
words('next', 'next scheduled|अगली वाली|తర్వాత వచ్చే');
words('report', 'medical report|medical document|test report|పరీక్ష రిపోర్టు|मेडिकल रिपोर्ट');
words('family', 'family profile|కుటుంబ సభ్యుడు|परिवार का सदस्य');
words('appointment', 'doctor visit|डॉक्टर की अपॉइंटमेंट|డాక్టర్ అపాయింట్మెంట్');
words('appointment history', 'past visits|पिछली मुलाकातें|గత అపాయింట్మెంట్లు');
words('availability', 'available slots|समय स्लॉट|సమయాలు');
const norm = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(
      /\b(ab|a|b|o)\s*([+-])(?=\s|$)/g,
      (_, group, sign) => group + (sign === '+' ? ' positive' : ' negative')
    )
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
const aliases = [...dictionary]
  .map(([key, value]) => [norm(key), value])
  .sort((a, b) => b[0].length - a[0].length);
export function phrase(input) {
  const raw = norm(input)
    .replace(/[०-९]/g, (v) => String(v.charCodeAt(0) - 2406))
    .replace(/[౦-౯]/g, (v) => String(v.charCodeAt(0) - 3174));
  if (
    /(?:^| )(?:do not|don t|dont|never|not|cancel|delete|send|pay|call|remove|stop|should|why|what|how|can i|is it|side effects|क्या|क्यों|ఎందుకు|ఏమిటి|pain|overdose|and|or|और|మరియు|मत|नहीं|हटाओ|తెరవకు|చూపించకు|వద్దు|వద్ద|కాదు|తొలగించు)(?: |$)/u.test(
      raw
    )
  )
    return '';
  let text = raw
    .replace(/^(?:(?:hey|hi) )?(?:med ?mini|మెడ్ మిని|मेडमिनी) /, '')
    .replace(
      /^(?:(?:please|can you|could you|would you|i would like to|i want to|i d like to|i need to|let me|please just|help me|i need|मुझे|कृपया|प्लीज|zara|na|naa|meri|mera|मेरी वाली|దయచేసి|నాకు) )+/,
      ''
    )
    .replace(
      /^(?:open up|open|find|see|view|check|pull up|let s go to|jump to|take me straight to|go to|take me to|navigate to|show me|show|bring up|switch to|where is|where are|look up|track) /,
      ''
    )
    .replace(/^(?:(?:the|my|मेरी|मेरा|मेरे|నా) )+/, '')
    .replace(
      /(?: (?:for me|please|screen|page|section|को खोलो|दिखा दो|दिखा दीजिए|खोल दीजिए|ओपन करो|खोल दो|खोलिए|खोलें|खोलो|दिखाइए|दिखाएं|दिखाओ|पर ले चलो|देखना है|తెరచు|తెరవు|కి వెళ్ళు|కి వెళ్లు|చూపిస్తావా|చూపించండి|చూపించాలి|చూపించు ప్లీజ్|ఓపెన్ చేయండి|చూపించు|చూపించవా|చూపు|ఓపెన్ చేయి|ఓపెన్ చెయ్యి|తెరవండి|తెరువు|కి తీసుకెళ్ళు|chupinchu|dikhao|kholo))+$/,
      ''
    );
  const output = [];
  while (text) {
    const pair = aliases.find(([name]) => text === name || text.startsWith(name + ' '));
    const token = pair?.[0] || text.split(' ')[0];
    output.push(pair?.[1] || token);
    text = text.slice(token.length).trim();
  }
  return output
    .join(' ')
    .replace(/^upcoming appointment$/, 'next appointment')
    .replace(/^doctor appointment$/, 'appointment')
    .replace(/^profile (mother|father)$/, 'family $1')
    .replace(/^(mother|father) (?:की |का )?profile$/, 'family $1')
    .replace(
      /^(?:video consultation|doctor chat|chat|video call) (?:with )?(.+)$/,
      'appointment $1'
    )
    .replace(/^appointment (?:with )?(?:doctor|dr) /, 'appointment ')
    .replace(/^order$/, 'orders');
}

const spec = [
  ['medicines|medicine|medication|pill', 'medicines', 'MedicineDetails', 'medicineId'],
  ['report|health records|record', 'documents', 'HealthRecords', 'previewId'],
  ['appointment|consultation', 'appointments', 'Appointments', 'viewId'],
  ['family|member', 'members', 'FamilyMemberDetail', 'memberId'],
  ['doctor|dr', 'doctors', 'DoctorProfile', 'doctorId'],
  ['hospital', 'hospitals', 'HospitalDetails', 'hospitalId'],
  ['order', 'pharmacyOrders', 'Pharmacy', 'focusId'],
  ['diagnostics|lab reports', 'diagnosticBookings', 'Diagnostics', 'focusId'],
  ['home care', 'homeCareBookings', 'HomeHealthcare', 'focusId'],
  ['recovery', 'recoveryPlans', 'RecoveryAtHome', 'planId'],
  ['baby', 'babies', 'NewbornScreening', 'babyId'],
  ['blood tracker|blood request', 'cases', 'BloodTracker', 'caseId'],
  ['notification|notifications', 'notifications', 'Notifications', 'focusId'],
];
const metrics = new Map(
  Object.entries({
    'blood pressure': 'BP',
    'blood sugar': 'GLUCOSE',
    weight: 'WEIGHT',
    'heart rate': 'HEART_RATE',
    oxygen: 'SPO2',
    spo2: 'SPO2',
  })
);
const defaults = new Map([
  ['report', 'HealthRecords'],
  ['record', 'HealthRecords'],
  ['notification', 'Notifications'],
  ['queue', 'Appointments'],
  ['baby', 'NewbornScreening'],
  ['order', 'Pharmacy'],
  ['visit summary', 'VisitSummary'],
  ['summary', 'VisitSummary'],
  ['upload document', 'HealthRecords'],
  ['upload report', 'HealthRecords'],
  ['appointment', 'Appointments'],
]);
function dateOf(r) {
  return r.date
    ? Date.parse(r.date + 'T' + (r.time || '00:00'))
    : Date.parse(r.uploadedAt || r.createdAt || r.opened || r.scheduledDate);
}
function fields(r) {
  return [
    r.name,
    r.fullName,
    r.patientName,
    r.babyName,
    r.title,
    r.profile?.fullName,
    r.emergencyRequest?.patientName,
    r.doctorName,
    r.recipientName,
    r.emergencyType,
    r.specialty,
    r.store,
    r.testName,
    r.serviceType,
    r.providerMeta?.agencyName,
    r.relationship,
    r.fileName,
    r.specialization,
    r.hospitalName,
    r.labName,
    r.providerName,
    r.bank,
    r.group,
    r.product,
    r.orderNumber,
    r.bookingCode,
    r.batch,
    r.vehicleNumber,
    r.date,
    r.time,
    r.status,
    r.state,
    r.salt,
    r.strength,
    r.dosage,
    ...(Array.isArray(r.items) ? r.items.map((i) => i.medicineName || i.name) : []),
    ...(Array.isArray(r.tests) ? r.tests.map((t) => t.name) : []),
  ].filter(Boolean);
}
export function recordMatches(rows, query) {
  const keys = norm(query)
    .split(' ')
    .filter(
      (x) =>
        x &&
        ![
          'for',
          'with',
          'of',
          'ki',
          'ka',
          'ke',
          'की',
          'का',
          'के',
          'లో',
          'యొక్క',
          'number',
          'dr',
          'doctor',
        ].includes(x)
    );
  return (rows || []).filter((r) => {
    if (!r?.id || (!keys.length && norm(query))) return false;
    if (norm(r.id) === norm(query)) return true;
    const values = norm([r.id, ...fields(r)].join(' ')).split(' ');
    return keys.every(
      (k) =>
        values.includes(k) ||
        values.some((v) => k.length >= 3 && !/[0-9]/.test(k) && v.startsWith(k))
    );
  });
}
export function label(r) {
  return (
    [
      fields(r)[0],
      r.batch || r.orderNumber || r.bookingCode,
      r.date || r.uploadedAt?.slice(0, 10),
      r.time,
      r.dosage,
      r.strength,
      r.status || r.state,
      String(r.id).slice(-5),
    ]
      .filter(Boolean)
      .join(' · ') || 'Record'
  );
}

export function patientIntent(input, data, now = Date.now()) {
  const text = phrase(input);
  if (!text) return null;
  if (text === 'stock portal' || text === 'blood desk')
    return { load: 'board', grant: text === 'blood desk' ? 'desk' : 'pharmacy' };
  if (text === 'staff portal') return [{ route: 'StaffPortalAuth' }];
  if (metrics.has(text)) return [{ route: 'Vitals', params: { metricType: metrics.get(text) } }];
  if (text === 'appointment history') return [medminiDestination('appointments')];

  if (text === 'doctor order') return [medminiDestination('doctor orders')];
  if (text === 'mother' || text === 'father') return patientIntent('family ' + text, data, now);
  const direct = medminiDestination(text) || medminiDestination(input);
  if (text === 'appointment summary' || text === 'visit summary' || text === 'summary')
    return [{ route: 'VisitSummary' }];
  if (direct) return [direct];

  if (defaults.has(text))
    return [
      {
        route: defaults.get(text),
        params: text.startsWith('upload') ? { openUpload: true } : undefined,
      },
    ];
  if (
    !/^(?:open|show|go to|navigate|take me|see|pull up|view|find|check|track|please|hey|hi|can you|could you|book|i want|i need) /.test(
      norm(input)
    ) &&
    /(?:^| )(?:is|are|was|how|need|help|dosage|missed|explain|understand|interpret|summarize|remind|when|due|result means|tell me|wrong|cancelled|symptoms|क्या|कब|कैसे|ఎలా|ఎప్పుడు)(?: |$)/.test(
      text
    )
  )
    return null;
  const when = text.match(/(?:^| )(latest|next)(?: |$)/)?.[1];
  const base = text
    .replace(/\b(latest|next)\b/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  const booking = /^book (?:an )?appointment (?:with )?/.test(base);
  const request = base
    .replace(/^reminders? for /, 'medicine ')
    .replace(/^book (?:an )?appointment (?:with )?/, 'doctor ');
  for (const [names, key, route, idKey] of spec) {
    const tag = names
      .split('|')
      .find((n) => request === n || request.startsWith(n + ' ') || request.endsWith(' ' + n));
    if (!tag) continue;
    const q = (
      request.startsWith(tag + ' ') || request === tag
        ? request.slice(tag.length)
        : request.slice(0, -tag.length)
    ).trim();
    if (!q && !when && key === 'cases') return [{ route: 'Lifeline' }];
    if (!data[key] && ['cases', 'babies'].includes(key)) return { load: key };
    let records = recordMatches(data[key], q);
    if (when) {
      const next = when === 'next';
      records = records
        .filter(
          (r) =>
            Number.isFinite(dateOf(r)) && (!next || dateOf(r) >= now) && r.status !== 'Cancelled'
        )
        .sort((a, b) => (dateOf(a) - dateOf(b)) * (next ? 1 : -1));
      records = records.filter((r) => dateOf(r) === dateOf(records[0]));
    }
    return records.map((r) => ({
      route: booking ? 'BookAppointment' : route,
      key,
      id: r.id,
      label: label(r),
      params: {
        [idKey]: r.id,
        ...(key === 'appointments' ? { initialSection: 'myAppointments' } : {}),
      },
    }));
  }
  // A name alone can only select an exact record from the current patient scope.
  const exact = [];
  for (const [, key, route, idKey] of spec) {
    for (const r of data[key] || []) {
      if (
        r.id &&
        [r.name, r.fullName, r.profile?.fullName, r.title, r.orderNumber, r.bookingCode].some(
          (v) => v && norm(v) === text
        )
      ) {
        exact.push({ route, key, id: r.id, label: label(r), params: { [idKey]: r.id } });
      }
    }
  }
  return exact.length ? exact : null;
}

const staffTabs = {
  doctor: {
    dashboard: 'upcoming',
    home: 'upcoming',
    appointment: 'upcoming',
    queue: 'upcoming',
    patient: 'upcoming',
    history: 'history',
    video: 'video',
    availability: 'availability',
    'newborn alerts': 'nbsAlerts',
    baby: 'nbsAlerts',
  },
  hospital_admin: {
    dashboard: 'sos',
    home: 'sos',
    sos: 'sos',
    beds: 'beds',
    equipment: 'equipment',
    doctor: 'doctors',
    profile: 'profile',
  },
  ambulance_staff: {
    dashboard: 'assignments',
    home: 'assignments',
    assignments: 'assignments',
    sos: 'assignments',
  },
};
export function staffIntent(input, role, scope, rows, grants = {}) {
  const facility = scope === 'desk' || scope === 'stock';
  if (!facility && (!Object.hasOwn(staffTabs, role) || scope !== role)) return null;
  if (facility && role !== 'patient' && !Object.hasOwn(staffTabs, role)) return null;
  if (scope === 'desk' && !grants.desk) return null;
  if (scope === 'stock' && !grants.pharmacy) return null;
  const text = phrase(input);
  if (!text) return null;
  if (text === 'back' || text === 'वापस' || text === 'వెనక్కి')
    return facility ? { back: true } : null;
  if (text === 'blood desk' && scope !== 'desk' && role === 'hospital_admin' && grants.desk)
    return { route: 'BloodDesk' };
  if (text === 'stock portal' && scope !== 'stock' && grants.pharmacy)
    return { route: 'StockPortal' };
  if (scope === 'desk' || scope === 'stock') {
    if (text === 'dashboard' || text === 'home') return { back: true };
  } else {
    if (scope !== role) return null;
    if (
      role === 'doctor' &&
      ['next appointment', 'upcoming appointment', 'video consultation'].includes(text)
    ) {
      if (text === 'video consultation') return { tab: 'video' };
      const next = rows
        .filter((r) => r.status === 'Upcoming' && dateOf(r) >= Date.now())
        .sort((a, b) => dateOf(a) - dateOf(b));
      return { matches: next.filter((r) => dateOf(r) === dateOf(next[0])) };
    }
    if (Object.hasOwn(staffTabs[role], text)) return { tab: staffTabs[role][text] };
  }
  const tagged = /^(doctor|equipment|sos|patient|appointment|newborn alerts|baby) /.exec(text)?.[1];
  const tab =
    scope === 'hospital_admin'
      ? new Map([
          ['doctor', 'doctors'],
          ['equipment', 'equipment'],
          ['sos', 'sos'],
          ['patient', 'sos'],
        ]).get(tagged)
      : scope === 'doctor' && ['baby', 'newborn alerts'].includes(tagged)
        ? 'nbsAlerts'
        : null;
  const pool = tab
    ? rows.filter((row) => row.workspaceTab === tab)
    : scope === 'doctor' && ['patient', 'appointment'].includes(tagged)
      ? rows.filter((row) => !row.workspaceTab)
      : rows;
  const query = text
    .replace(
      /^(?:doctor|equipment|baby|newborn alerts|patient|appointment|assignments|sos|case|blood tracker|stock portal|medicines|medicine|lot|batch) /,
      ''
    )
    .replace(/ (?:patient|appointment|assignments|sos|case|lot)$/, '');
  return { matches: recordMatches(pool, query) };
}

export function ordinal(input) {
  const value = phrase(input)
    .replace(/^number /, '')
    .replace(/ one$/, '');
  if (/^[1-9][0-9]*$/.test(value)) return Number(value) - 1;
  return [
    'first|one|पहला|पहली|एक|మొదటి|ఒకటి',
    'second|two|दूसरा|दूसरी|दो|రెండవ|రెండో|రెండు',
    'third|three|तीसरा|तीन|మూడో|మూడు',
    'fourth|four|चार|నాలుగు',
    'fifth|five|पांच|ఐదు',
  ].findIndex((x) => x.split('|').includes(value));
}
