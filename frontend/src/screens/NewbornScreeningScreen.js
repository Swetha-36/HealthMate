import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Baby,
  Bell,
  BellOff,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  FilePlus2,
  FlaskConical,
  HeartPulse,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { useOptionalMedmini } from '../contexts/MedminiContext';
import AppHeader from '../components/common/AppHeader';
import CareSurface from '../components/common/CareSurface';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import StatusBadge from '../components/common/StatusBadge';
import {
  EMERGENCY_FLAG_DISCLAIMER,
  JAUNDICE_RED_FLAGS,
  NBS_RISK_FLAGS,
  NBS_STATUS_META,
  NBS_WINDOW_ORDER,
  NEWBORN_SCREENING_GROUPS,
  PRELIMINARY_FLAG_DISCLAIMER,
  STOOL_COLOR_SWATCHES,
} from '../features/newbornScreening/newbornScreeningCatalog';
import { newbornScreeningService } from '../features/newbornScreening/newbornScreeningService';
import {
  buildBirthClockReminders,
  cancelBirthClockReminders,
  computeDischargeChecklistState,
  formatNbsShareSummary,
  getDischargeChecklistOverrides,
  getReminderState,
  saveDischargeChecklistOverrides,
  scheduleBirthClockReminders,
} from '../features/newbornScreening/nbsReminderService';
import { documentService } from '../services/documentService';

const BIRTH_TIME_PRESETS = [
  { label: 'Just Born', hoursAgo: 0 },
  { label: '24h ago', hoursAgo: 24 },
  { label: '48h ago', hoursAgo: 48 },
  { label: 'Day 14', hoursAgo: 14 * 24 },
];

const MODAL_SYMPTOM_CHIPS = [
  { key: 'jaundice_under_24h', label: 'Jaundice <24h' },
  { key: 'yellow_palms_soles', label: 'Yellow Palms/Soles' },
  { key: 'lethargy', label: 'Lethargy' },
  { key: 'poor_suck', label: 'Poor Suck' },
  { key: 'convulsions', label: 'Convulsions' },
  { key: 'sepsis_signs', label: 'Sepsis Signs' },
  { key: 'g6pd_low', label: 'G6PD Low' },
  { key: 'scid_low_trec', label: 'SCID Low TREC' },
];

const TABS = [
  { key: 'timeline', label: 'Timeline' },
  { key: 'guide', label: 'Disease Guide' },
  { key: 'stool', label: 'Jaundice & Stool' },
  { key: 'labs', label: 'NBS Labs & Care' },
];

const DEMO_RESULT_PRESETS = [
  { label: 'Normal', status: 'NORMAL', numericValue: '', analyte: '', symptomFlags: [] },
  {
    label: 'TSH 48 (Priority)',
    status: 'SCREEN_POSITIVE_PRIORITY',
    testCodeOverride: 'dbs_core_ch_cah_g6pd',
    analyte: 'tsh',
    numericValue: '48',
    symptomFlags: [],
  },
  {
    label: 'SpO₂ 86% (ER)',
    status: 'EMERGENCY_RED_FLAG',
    testCodeOverride: 'cchd_pulse_ox',
    analyte: 'spo2',
    numericValue: '86',
    symptomFlags: [],
  },
  {
    label: 'Jaundice <24h (ER)',
    status: 'EMERGENCY_RED_FLAG',
    testCodeOverride: 'tsb_direct_bilirubin',
    analyte: 'tsb',
    numericValue: '9',
    symptomFlags: ['jaundice_under_24h'],
  },
  {
    label: 'G6PD Low Flag',
    status: 'SCREEN_POSITIVE_PRIORITY',
    testCodeOverride: 'dbs_blood_immune',
    analyte: 'g6pd',
    numericValue: '3.2',
    symptomFlags: ['g6pd_low'],
  },
];

function defaultBirthIso() {
  const dt = new Date(Date.now() - 36 * 3600 * 1000);
  return dt.toISOString().slice(0, 16);
}

function formatAgeLabel(birthDatetime) {
  const dt = new Date(birthDatetime);
  if (Number.isNaN(dt.getTime())) return 'Age unavailable';
  const diffMs = Math.max(0, Date.now() - dt.getTime());
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 72) return `${hours}h old`;
  const days = Math.floor(hours / 24);
  return `${days}d old`;
}

export default function NewbornScreeningScreen({ navigation, route }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const medmini = useOptionalMedmini();
  const { refreshAll } = useAppData();

  const initialTabParam = route?.params?.initialTab;
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.key === initialTabParam) ? initialTabParam : 'timeline',
  );
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState([]);
  const [selectedProfileId, setSelectedProfileId] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);
  if (route?.params && route.params !== handledRequest) {
    setHandledRequest(route.params);
    if (route.params.babyId) setSelectedProfileId(route.params.babyId);
  }
  const [catalogGroups, setCatalogGroups] = useState(NEWBORN_SCREENING_GROUPS);
  const [swatches, setSwatches] = useState(STOOL_COLOR_SWATCHES);
  const [redFlags, setRedFlags] = useState(JAUNDICE_RED_FLAGS);
  const [providers, setProviders] = useState({ nbsLabs: [], tertiaryHospitals: [], specialists: [] });
  const [providerFilterCode, setProviderFilterCode] = useState('');

  const initialPrefillRisks = Array.isArray(route?.params?.prefillRiskFlags)
    ? [...new Set(route.params.prefillRiskFlags.filter(Boolean))]
    : [];
  const validRiskKeys = useMemo(() => new Set(NBS_RISK_FLAGS.map((r) => r.key)), []);

  // Quick Baby Profile Form
  const [showCreateForm, setShowCreateForm] = useState(() => Boolean(route?.params?.openCreateForm));
  const [babyName, setBabyName] = useState('');
  const [birthDateText, setBirthDateText] = useState(defaultBirthIso);
  const [gestWeeks, setGestWeeks] = useState('39');
  const [weightGrams, setWeightGrams] = useState('3100');
  const [selectedRisks, setSelectedRisks] = useState(() =>
    initialPrefillRisks.filter((k) => NBS_RISK_FLAGS.some((r) => r.key === k)),
  );
  const [prefilledFromPregnancy, setPrefilledFromPregnancy] = useState(() =>
    Boolean(route?.params?.openCreateForm && initialPrefillRisks.length > 0),
  );
  const [selectedPedId, setSelectedPedId] = useState('');
  const [selectedHospId, setSelectedHospId] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Birth-Clock reminders & Discharge checklist
  const [reminderState, setReminderState] = useState({ enabled: false, count: 0 });
  const [togglingReminders, setTogglingReminders] = useState(false);
  const [dischargeExpanded, setDischargeExpanded] = useState(true);
  const [dischargeOverrides, setDischargeOverrides] = useState({});
  const lastHandoffKeyRef = useRef(
    route?.params?.openCreateForm ? `${route?.params?.openCreateForm}:${initialPrefillRisks.join(',')}` : '',
  );

  // Link/Change Pediatrician modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkPedId, setLinkPedId] = useState('');
  const [linkHospId, setLinkHospId] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);

  // Guide filter
  const [groupFilter, setGroupFilter] = useState('all');

  // Log Result Modal
  const [resultModalRec, setResultModalRec] = useState(null);
  const [resNumeric, setResNumeric] = useState('');
  const [resSecondary, setResSecondary] = useState('');
  const [resAnalyte, setResAnalyte] = useState('');
  const [resAgeHours, setResAgeHours] = useState('52');
  const [resQualStatus, setResQualStatus] = useState('NORMAL');
  const [resSymptoms, setResSymptoms] = useState([]);
  const [resSummary, setResSummary] = useState('');
  const [resTestCodeOverride, setResTestCodeOverride] = useState('');
  const [submittingResult, setSubmittingResult] = useState(false);

  // Stool Color Checker
  const [selectedSwatch, setSelectedSwatch] = useState(4);
  const [stoolAgeDays, setStoolAgeDays] = useState('16');
  const [stoolJaundice, setStoolJaundice] = useState(false);
  const [stoolDarkUrine, setStoolDarkUrine] = useState(false);
  const [stoolNotes, setStoolNotes] = useState('');
  const [submittingStool, setSubmittingStool] = useState(false);
  const [lastStoolResult, setLastStoolResult] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [cat, profList, prov] = await Promise.all([
        newbornScreeningService.getCatalog(),
        newbornScreeningService.listProfiles(),
        newbornScreeningService.getProviders({ testCode: providerFilterCode }),
      ]);
      if (Array.isArray(cat?.groups) && cat.groups.length > 0) setCatalogGroups(cat.groups);
      if (Array.isArray(cat?.stoolSwatches) && cat.stoolSwatches.length > 0) {
        setSwatches(cat.stoolSwatches);
      }
      if (Array.isArray(cat?.jaundiceRedFlags) && cat.jaundiceRedFlags.length > 0) {
        setRedFlags(cat.jaundiceRedFlags);
      }
      setProfiles(profList);
      setSelectedProfileId((prev) =>
        prev && profList.some((p) => p.id === prev) ? prev : profList[0]?.id || null,
      );
      setProviders(prov);
    } catch (err) {
      showToast?.(err?.message || 'Unable to load newborn screening data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [providerFilterCode, showToast]);

  useEffect(() => {
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) loadData();
    });
    return () => {
      mounted = false;
    };
  }, [loadData]);

  useEffect(() => {
    if (!route?.params?.openCreateForm) return undefined;
    const rawFlags = Array.isArray(route?.params?.prefillRiskFlags)
      ? [...new Set(route.params.prefillRiskFlags.filter((k) => validRiskKeys.has(k)))]
      : [];
    const handoffKey = `${route.params.openCreateForm}:${rawFlags.join(',')}`;
    if (handoffKey === lastHandoffKeyRef.current) return undefined;
    lastHandoffKeyRef.current = handoffKey;
    Promise.resolve().then(() => {
      setActiveTab('timeline');
      setShowCreateForm(true);
      if (rawFlags.length > 0) {
        setSelectedRisks(rawFlags);
        setPrefilledFromPregnancy(true);
      }
    });
    return undefined;
  }, [route?.params?.openCreateForm, route?.params?.prefillRiskFlags, validRiskKeys]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || profiles[0] || null,
    [profiles, selectedProfileId],
  );

  useEffect(() => {
    if (!activeProfile?.id) return undefined;
    let mounted = true;
    Promise.all([
      getReminderState(activeProfile.id),
      getDischargeChecklistOverrides(activeProfile.id),
    ]).then(([remState, overrides]) => {
      if (!mounted) return;
      setReminderState(remState || { enabled: false, count: 0 });
      setDischargeOverrides(overrides || {});
    });
    return () => {
      mounted = false;
    };
  }, [activeProfile?.id]);

  const dischargeChecklist = useMemo(
    () => computeDischargeChecklistState(activeProfile, dischargeOverrides),
    [activeProfile, dischargeOverrides],
  );

  const upcomingReminderCount = useMemo(() => {
    if (reminderState?.enabled && typeof reminderState.count === 'number') {
      return reminderState.count;
    }
    return activeProfile ? buildBirthClockReminders(activeProfile).length : 0;
  }, [activeProfile, reminderState]);

  const hasEmergencyFlag = useMemo(
    () => (activeProfile?.records || []).some((r) => r.status === 'EMERGENCY_RED_FLAG'),
    [activeProfile],
  );

  const groupedTimeline = useMemo(() => {
    const records = activeProfile?.records || [];
    const map = {};
    for (const r of records) {
      const key = r.windowBucket || '48–72h DBS';
      if (!map[key]) map[key] = [];
      map[key].push(r);
    }
    const keys = [
      ...NBS_WINDOW_ORDER.filter((k) => map[k]?.length),
      ...Object.keys(map).filter((k) => !NBS_WINDOW_ORDER.includes(k)),
    ];
    return keys.map((bucket) => ({ bucket, items: map[bucket] }));
  }, [activeProfile]);

  const filteredGroups = useMemo(() => {
    if (groupFilter === 'all') return catalogGroups;
    return catalogGroups.filter((g) => g.groupKey === groupFilter);
  }, [catalogGroups, groupFilter]);

  const toggleRiskFlag = (key) => {
    setSelectedRisks((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleCreateProfile = async () => {
    const name = babyName.trim() || 'Baby Aarav';
    const gw = Number(gestWeeks);
    const bw = Number(weightGrams);
    if (!Number.isFinite(gw) || gw < 22 || gw > 44) {
      showToast?.('Enter gestational weeks between 22 and 44.', 'error');
      return;
    }
    if (!Number.isFinite(bw) || bw < 400 || bw > 6500) {
      showToast?.('Enter birth weight in grams (400–6500 g).', 'error');
      return;
    }
    const parsedDate = new Date(birthDateText);
    const iso = Number.isNaN(parsedDate.getTime())
      ? new Date(Date.now() - 36 * 3600 * 1000).toISOString()
      : parsedDate.toISOString();

    setSavingProfile(true);
    try {
      const created = await newbornScreeningService.createProfile({
        babyName: name,
        birthDatetime: iso,
        gestationalWeeks: gw,
        birthWeightGrams: Math.round(bw),
        riskFlags: selectedRisks,
        linkedPediatricianId: selectedPedId || null,
        linkedHospitalId: selectedHospId || null,
      });
      setProfiles((prev) => [created, ...prev]);
      setSelectedProfileId(created.id);
      setShowCreateForm(false);
      setBabyName('');
      setSelectedPedId('');
      setSelectedHospId('');
      setPrefilledFromPregnancy(false);
      const remResult = await scheduleBirthClockReminders(created, {
        requestPermissionIfNeeded: false,
      });
      setReminderState(remResult);
      if (remResult?.enabled && remResult.count > 0) {
        showToast?.(
          `Birth-clock created for ${created.babyName} (${remResult.count} reminders active).`,
          'success',
        );
      } else {
        showToast?.(`Birth-clock timeline created for ${created.babyName}.`, 'success');
      }
    } catch (err) {
      showToast?.(err?.message || 'Could not save baby profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openLinkModal = () => {
    if (!activeProfile) return;
    setLinkPedId(activeProfile.linkedPediatricianId || '');
    setLinkHospId(activeProfile.linkedHospitalId || '');
    setLinkModalOpen(true);
  };

  const handleSaveLinks = async () => {
    if (!activeProfile) return;
    setSavingLink(true);
    try {
      const updated = await newbornScreeningService.updateProfile(activeProfile.id, {
        linkedPediatricianId: linkPedId || null,
        linkedHospitalId: linkHospId || null,
      });
      setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setLinkModalOpen(false);
      showToast?.('Linked pediatrician and hospital updated.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Could not update linked provider.', 'error');
    } finally {
      setSavingLink(false);
    }
  };

  const handleSaveSummaryToRecords = async () => {
    if (!activeProfile || savingRecord) return;
    setSavingRecord(true);
    try {
      const fileName = `nbs_summary_${activeProfile.id}.txt`;
      const existing = await documentService.getDocuments();
      if (existing.some((d) => d.fileName === fileName)) {
        showToast?.('NBS summary is already saved in Health Records.', 'info');
        return;
      }
      const lines = [
        `Newborn Screening Summary — ${activeProfile.babyName}`,
        `Gestation: ${activeProfile.gestationalWeeks}w | Birth Weight: ${activeProfile.birthWeightGrams} g`,
        `Risk Factors: ${(activeProfile.riskFlags || []).join(', ') || 'None'}`,
        activeProfile.g6pdAlertActive ? `G6PD ALERT ACTIVE: ${activeProfile.g6pdSafetyNote || ''}` : null,
        activeProfile.scidAlertActive ? `SCID ALERT ACTIVE: ${activeProfile.scidSafetyNote || ''}` : null,
        '',
        'Screening Statuses:',
        ...(activeProfile.records || []).map(
          (r) => `- ${r.title}: ${r.status}${r.flagReason ? ` (${r.flagReason})` : ''}`,
        ),
        '',
        'Disclaimer: Preliminary screening coordination summary — not a final diagnosis.',
      ].filter((line) => line !== null);
      const summaryText = lines.join('\n');
      const dataUri = `data:text/plain;charset=utf-8,${encodeURIComponent(summaryText)}`;
      const linkedDoc = (providers.specialists || []).find(
        (d) => d.id === activeProfile.linkedPediatricianId,
      );
      const linkedHosp = (providers.tertiaryHospitals || []).find(
        (h) => h.id === activeProfile.linkedHospitalId,
      );
      await documentService.addDocument({
        title: `Newborn Screening Summary — ${activeProfile.babyName}`,
        category: 'Lab Reports',
        notes: 'Non-diagnostic newborn screening coordination summary saved from Birth Shield.',
        doctorName: linkedDoc?.fullName || '',
        hospitalName: linkedHosp?.name || '',
        fileAsset: {
          uri: dataUri,
          name: fileName,
          mimeType: 'text/plain',
          size: summaryText.length,
        },
      });
      await refreshAll?.();
      showToast?.('NBS summary saved to Health Records.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Could not save summary to Health Records.', 'error');
    } finally {
      setSavingRecord(false);
    }
  };

  const handleToggleReminders = async () => {
    if (!activeProfile || togglingReminders) return;
    setTogglingReminders(true);
    try {
      if (reminderState?.enabled) {
        const off = await cancelBirthClockReminders(activeProfile.id);
        setReminderState(off);
        showToast?.('Birth-Clock reminders paused for this baby.', 'info');
      } else {
        const res = await scheduleBirthClockReminders(activeProfile, {
          requestPermissionIfNeeded: true,
        });
        setReminderState(res);
        if (res?.enabled) {
          showToast?.(
            res.platformFallback
              ? `Birth-Clock reminders saved (${res.count} upcoming). Enable mobile app for push alerts.`
              : `Birth-Clock reminders active (${res.count} upcoming).`,
            'success',
          );
        } else {
          showToast?.(
            'Notification permission is required to schedule device Birth-Clock alerts.',
            'warning',
          );
        }
      }
    } catch (err) {
      showToast?.(err?.message || 'Could not update Birth-Clock reminders.', 'error');
    } finally {
      setTogglingReminders(false);
    }
  };

  const handleToggleDischargeItem = async (itemKey, currentChecked) => {
    if (!activeProfile?.id) return;
    const nextOverrides = {
      ...dischargeOverrides,
      [itemKey]: !currentChecked,
    };
    setDischargeOverrides(nextOverrides);
    try {
      await saveDischargeChecklistOverrides(activeProfile.id, nextOverrides);
    } catch {
      showToast?.('Could not save checklist update.', 'error');
    }
  };

  const handleShareSummary = async () => {
    if (!activeProfile) return;
    const message = formatNbsShareSummary(activeProfile, dischargeChecklist);
    const title = `${activeProfile.babyName} — Newborn Screening Summary`;
    try {
      await Share.share({ title, message });
    } catch {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(message);
          showToast?.('Summary copied to clipboard — paste into WhatsApp or email.', 'success');
          return;
        } catch {
          // fall through to info toast
        }
      }
      showToast?.(
        'Sharing is unavailable on this browser. Use Save to Health Records or share on mobile.',
        'info',
      );
    }
  };

  const openResultModal = (rec) => {
    setResultModalRec(rec);
    setResNumeric('');
    setResSecondary('');
    setResAnalyte('');
    setResAgeHours('52');
    setResQualStatus('NORMAL');
    setResSymptoms([]);
    setResSummary('');
    setResTestCodeOverride('');
  };

  const toggleModalSymptom = (key) => {
    setResSymptoms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const applyDemoPreset = (preset) => {
    setResQualStatus(preset.status);
    setResAnalyte(preset.analyte || '');
    setResNumeric(preset.numericValue || '');
    setResSecondary('');
    setResSymptoms(preset.symptomFlags || []);
    setResTestCodeOverride(preset.testCodeOverride || '');
    setResSummary(`Demo preset: ${preset.label}`);
  };

  const handleSubmitResult = async () => {
    if (!activeProfile || !resultModalRec) return;
    setSubmittingResult(true);
    try {
      const out = await newbornScreeningService.submitResult(activeProfile.id, {
        testCode: resTestCodeOverride || resultModalRec.testCode,
        collectedAgeHours: resAgeHours ? Number(resAgeHours) : null,
        analyte: resAnalyte.trim() || null,
        numericValue: resNumeric.trim() !== '' ? Number(resNumeric) : null,
        secondaryValue: resSecondary.trim() !== '' ? Number(resSecondary) : null,
        symptomFlags: resSymptoms,
        qualitativeStatus: resQualStatus,
        resultSummary: resSummary.trim() || null,
      });
      setResultModalRec(null);
      await loadData();
      await refreshAll?.();
      if (out?.record?.status === 'EMERGENCY_RED_FLAG') {
        showToast?.('Emergency red-flag raised. Use Emergency SOS / 24x7 ER immediately.', 'error');
      } else if (out?.record?.status === 'SCREEN_POSITIVE_PRIORITY') {
        showToast?.(
          'Preliminary screening flag logged (not a diagnosis). Pediatrician alerted.',
          'warning',
        );
      } else {
        showToast?.('Screening result saved.', 'success');
      }
    } catch (err) {
      showToast?.(err?.message || 'Could not save screening result.', 'error');
    } finally {
      setSubmittingResult(false);
    }
  };

  const handleSaveStoolCheck = async () => {
    if (!activeProfile) {
      showToast?.('Create a baby profile in the Timeline tab first.', 'warning');
      setActiveTab('timeline');
      setShowCreateForm(true);
      return;
    }
    setSubmittingStool(true);
    try {
      const out = await newbornScreeningService.submitStoolCheck(activeProfile.id, {
        swatchNumber: selectedSwatch,
        babyAgeDays: Math.max(0, Number(stoolAgeDays) || 0),
        jaundicePresent: stoolJaundice,
        darkUrine: stoolDarkUrine,
        notes: stoolNotes.trim() || null,
      });
      setLastStoolResult(out);
      setStoolNotes('');
      await loadData();
      if (out.flaggedBiliaryAtresiaRisk) {
        showToast?.('Pale stool flag saved. Urgent Direct Bilirubin recommended.', 'warning');
      } else {
        showToast?.('Healthy stool color recorded.', 'success');
      }
    } catch (err) {
      showToast?.(err?.message || 'Could not save stool check.', 'error');
    } finally {
      setSubmittingStool(false);
    }
  };

  const openFilteredLabs = (testCode) => {
    setProviderFilterCode(testCode || '');
    setActiveTab('labs');
  };

  const askMedminiCondition = (condition) => {
    const prompt = `Explain ${condition.name} newborn screening (${condition.screeningTest}), why timing matters (${condition.idealWindow}), and what a preliminary flag means without diagnosing.`;
    if (medmini?.openChatWithPrompt) {
      medmini.openChatWithPrompt(prompt);
    } else {
      showToast?.('Open MedMini from the bottom-right button to ask about this test.', 'info');
    }
  };

  const activeSwatchMeta =
    swatches.find((s) => s.number === selectedSwatch) || STOOL_COLOR_SWATCHES[3];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Newborn Screening"
        subtitle="Birth-clock shield, jaundice & NABL DBS labs"
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('EmergencySos')}
            accessibilityRole="button"
            accessibilityLabel="Open Emergency SOS"
            style={styles.sosHeaderPill}
          >
            <ShieldAlert size={14} color={COLORS.danger} />
            <Text style={styles.sosHeaderText}>ER SOS</Text>
          </TouchableOpacity>
        }
      />

      {/* 4-Tab Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabBar}
        contentContainerStyle={styles.tabBarContent}
      >
        {TABS.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          {/* Calm Signature Navy Intro Card */}
          <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
            <CareSurface variant="childcare" radius={20} />
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <Baby size={14} color={COLORS.tealProgress} />
                <Text style={styles.heroBadgeText}>BIRTH SHIELD • 0 TO 60 DAYS</Text>
              </View>
              <TouchableOpacity
                onPress={() => navigation.navigate('Diagnostics', { initialTab: 'book' })}
                accessibilityRole="button"
                style={styles.heroCtaPill}
              >
                <Text style={styles.heroCtaText}>Home DBS Kit</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.heroTitle}>Catch silent newborn conditions early</Text>
            <Text style={styles.heroBody}>
              Coordinate 24–72h heel-prick DBS (LC-MS/MS), CCHD oxygen, jaundice & stool checks,
              hearing, ROP eye & hip screens across NABL labs and pediatricians.
            </Text>
            <Text style={styles.heroSafety}>
              Screening flags are preliminary — never a final diagnosis.
            </Text>
          </View>

          {hasEmergencyFlag ? (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => navigation.navigate('EmergencySos')}
              accessibilityRole="button"
              style={styles.emergencyBanner}
            >
              <AlertTriangle size={20} color={COLORS.danger} />
              <View style={styles.bannerCopy}>
                <Text style={styles.emergencyTitle}>EMERGENCY RED FLAG ACTIVE</Text>
                <Text style={styles.emergencyText}>{EMERGENCY_FLAG_DISCLAIMER}</Text>
              </View>
              <ChevronRight size={18} color={COLORS.danger} />
            </TouchableOpacity>
          ) : null}

          {activeProfile?.g6pdAlertActive ? (
            <View style={styles.g6pdBanner}>
              <ShieldAlert size={18} color={COLORS.warningText} />
              <View style={styles.bannerCopy}>
                <Text style={styles.g6pdTitle}>Permanent G6PD Safety Alert</Text>
                <Text style={styles.g6pdText}>
                  {activeProfile.g6pdSafetyNote ||
                    'Avoid naphthalene/mothballs, fava beans, primaquine, sulfonamides, and methylene blue.'}
                </Text>
              </View>
            </View>
          ) : null}

          {activeProfile?.scidAlertActive ? (
            <View style={styles.g6pdBanner}>
              <AlertTriangle size={18} color={COLORS.warningText} />
              <View style={styles.bannerCopy}>
                <Text style={styles.g6pdTitle}>SCID Preliminary Flag — Hold Live Vaccines</Text>
                <Text style={styles.g6pdText}>
                  {activeProfile.scidSafetyNote ||
                    'Hold BCG, Rotavirus, and OPV vaccines until Pediatric Immunology confirms lymphocyte flow cytometry.'}
                </Text>
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.mutedText}>Loading newborn screening timeline...</Text>
            </View>
          ) : null}

          {/* TAB 1: BIRTH-CLOCK TIMELINE */}
          {!loading && activeTab === 'timeline' ? (
            <View style={styles.sectionStack}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionHeading}>Baby Profiles</Text>
                <TouchableOpacity
                  onPress={() => setShowCreateForm((v) => !v)}
                  accessibilityRole="button"
                  style={styles.inlineLinkBtn}
                >
                  <Text style={styles.inlineLinkText}>
                    {showCreateForm ? 'Close Form' : '+ Add Baby'}
                  </Text>
                </TouchableOpacity>
              </View>

              {profiles.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {profiles.map((p) => {
                    const selected = p.id === activeProfile?.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => setSelectedProfileId(p.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[styles.babyPill, selected && styles.babyPillActive]}
                      >
                        <Baby size={14} color={selected ? COLORS.textInverse : COLORS.primary} />
                        <Text style={[styles.babyPillText, selected && styles.babyPillTextActive]}>
                          {p.babyName} • {formatAgeLabel(p.birthDatetime)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : null}

              {showCreateForm || profiles.length === 0 ? (
                <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                  <Text style={styles.cardTitle}>Set Up Baby Birth-Clock</Text>
                  {prefilledFromPregnancy ? (
                    <View style={styles.prefillNoteBox}>
                      <ShieldCheck size={14} color={COLORS.primary} />
                      <Text style={styles.prefillNoteText}>Pre-filled from Pregnancy Care</Text>
                    </View>
                  ) : null}
                  <Text style={styles.mutedText}>
                    We auto-schedule core NBS tests, plus ROP (&lt;34w / &lt;1,750g), Hypoglycemia,
                    and Breech Hip Ultrasound based on birth details.
                  </Text>

                  <Text style={styles.fieldLabel}>Baby Name</Text>
                  <TextInput
                    value={babyName}
                    onChangeText={setBabyName}
                    placeholder="e.g., Baby Aarav"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />

                  <Text style={styles.fieldLabel}>Birth Date & Time (ISO YYYY-MM-DDTHH:MM)</Text>
                  <View style={styles.wrapRow}>
                    {BIRTH_TIME_PRESETS.map((preset) => (
                      <TouchableOpacity
                        key={preset.label}
                        onPress={() =>
                          setBirthDateText(
                            new Date(Date.now() - preset.hoursAgo * 3600 * 1000)
                              .toISOString()
                              .slice(0, 16),
                          )
                        }
                        accessibilityRole="button"
                        style={styles.riskChip}
                      >
                        <Text style={styles.riskChipText}>{preset.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    value={birthDateText}
                    onChangeText={setBirthDateText}
                    placeholder="2026-12-26T08:00"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.input, styles.tabular]}
                  />

                  <View style={styles.twoColRow}>
                    <View style={styles.flexOne}>
                      <Text style={styles.fieldLabel}>Gestation (weeks)</Text>
                      <TextInput
                        value={gestWeeks}
                        onChangeText={setGestWeeks}
                        keyboardType="decimal-pad"
                        style={[styles.input, styles.tabular]}
                      />
                    </View>
                    <View style={styles.flexOne}>
                      <Text style={styles.fieldLabel}>Birth Weight (g)</Text>
                      <TextInput
                        value={weightGrams}
                        onChangeText={setWeightGrams}
                        keyboardType="number-pad"
                        style={[styles.input, styles.tabular]}
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Risk Factors (Optional)</Text>
                  <View style={styles.wrapRow}>
                    {NBS_RISK_FLAGS.map((rf) => {
                      const active = selectedRisks.includes(rf.key);
                      return (
                        <TouchableOpacity
                          key={rf.key}
                          onPress={() => toggleRiskFlag(rf.key)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[styles.riskChip, active && styles.riskChipActive]}
                        >
                          <Text style={[styles.riskChipText, active && styles.riskChipTextActive]}>
                            {rf.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {(providers.specialists || []).length > 0 ? (
                    <>
                      <Text style={styles.fieldLabel}>Link Pediatrician (Optional)</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipsRow}
                      >
                        {providers.specialists.map((doc) => {
                          const active = selectedPedId === doc.id;
                          return (
                            <TouchableOpacity
                              key={doc.id}
                              onPress={() => setSelectedPedId(active ? '' : doc.id)}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={[styles.riskChip, active && styles.riskChipActive]}
                            >
                              <Text style={[styles.riskChipText, active && styles.riskChipTextActive]}>
                                {doc.fullName}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </>
                  ) : null}

                  {(providers.tertiaryHospitals || []).length > 0 ? (
                    <>
                      <Text style={styles.fieldLabel}>Birth Hospital (Optional)</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipsRow}
                      >
                        {providers.tertiaryHospitals.map((h) => {
                          const active = selectedHospId === h.id;
                          return (
                            <TouchableOpacity
                              key={h.id}
                              onPress={() => setSelectedHospId(active ? '' : h.id)}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={[styles.riskChip, active && styles.riskChipActive]}
                            >
                              <Text style={[styles.riskChipText, active && styles.riskChipTextActive]}>
                                {h.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </>
                  ) : null}

                  <PrimaryButton
                    title={savingProfile ? 'Generating Timeline...' : 'Generate Birth-Clock Timeline'}
                    onPress={handleCreateProfile}
                    disabled={savingProfile}
                  />
                </View>
              ) : null}

              {activeProfile ? (
                <>
                  <View style={[styles.summaryCard, depthEnabled && LAYER_STYLES.cardSubtle]}>
                    <View style={styles.summaryTop}>
                      <View>
                        <Text style={styles.summaryName}>{activeProfile.babyName}</Text>
                        <Text style={[styles.summaryMeta, styles.tabular]}>
                          {activeProfile.gestationalWeeks}w • {activeProfile.birthWeightGrams} g •{' '}
                          {formatAgeLabel(activeProfile.birthDatetime)}
                        </Text>
                      </View>
                      <StatusBadge
                        label={`${(activeProfile.records || []).length} Screens`}
                        tone="mint"
                      />
                    </View>
                    {activeProfile.riskFlags?.length > 0 ? (
                      <View style={styles.wrapRow}>
                        {activeProfile.riskFlags.map((rf) => (
                          <View key={rf} style={styles.metaTag}>
                            <Text style={styles.metaTagText}>{rf.replace(/_/g, ' ')}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.recActions}>
                      <TouchableOpacity
                        onPress={openLinkModal}
                        accessibilityRole="button"
                        style={styles.secondaryMiniBtn}
                      >
                        <Stethoscope size={13} color={COLORS.primary} />
                        <Text style={styles.secondaryMiniBtnText}>
                          {activeProfile.linkedPediatricianId
                            ? `Pediatrician: ${
                                (providers.specialists || []).find(
                                  (d) => d.id === activeProfile.linkedPediatricianId,
                                )?.fullName || activeProfile.linkedPediatricianId
                              }`
                            : 'Link / Change Pediatrician'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleSaveSummaryToRecords}
                        disabled={savingRecord}
                        accessibilityRole="button"
                        style={styles.primaryMiniBtn}
                      >
                        <FilePlus2 size={13} color={COLORS.textInverse} />
                        <Text style={styles.primaryMiniBtnText}>
                          {savingRecord ? 'Saving...' : 'Save to Health Records'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleShareSummary}
                        accessibilityRole="button"
                        style={styles.secondaryMiniBtn}
                      >
                        <Share2 size={13} color={COLORS.primary} />
                        <Text style={styles.secondaryMiniBtnText}>Share Summary</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      onPress={handleToggleReminders}
                      disabled={togglingReminders}
                      accessibilityRole="button"
                      accessibilityLabel="Toggle Birth-Clock Reminders"
                      style={[
                        styles.reminderPill,
                        reminderState?.enabled && styles.reminderPillActive,
                      ]}
                    >
                      {reminderState?.enabled ? (
                        <Bell size={13} color={COLORS.primary} />
                      ) : (
                        <BellOff size={13} color={COLORS.textSecondary} />
                      )}
                      <Text
                        style={[
                          styles.reminderPillText,
                          reminderState?.enabled && styles.reminderPillTextActive,
                        ]}
                      >
                        {reminderState?.enabled
                          ? `Birth-Clock Reminders: Active (${upcomingReminderCount} upcoming)`
                          : 'Enable Reminders'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 6-Item Hospital Discharge Gate */}
                  <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                    <TouchableOpacity
                      onPress={() => setDischargeExpanded((v) => !v)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: dischargeExpanded }}
                      style={styles.rowBetween}
                    >
                      <View style={styles.flexOne}>
                        <Text style={styles.cardTitle}>
                          Before You Leave the Hospital ({dischargeChecklist.completedCount}/
                          {dischargeChecklist.totalCount})
                        </Text>
                        <Text style={styles.mutedText}>
                          Auto-ticks Normal or Booked screens — tap any item to update manually.
                        </Text>
                      </View>
                      {dischargeExpanded ? (
                        <ChevronUp size={18} color={COLORS.primary} />
                      ) : (
                        <ChevronDown size={18} color={COLORS.primary} />
                      )}
                    </TouchableOpacity>
                    {dischargeExpanded ? (
                      <View style={styles.checklistWrap}>
                        {dischargeChecklist.items.map((item) => (
                          <TouchableOpacity
                            key={item.key}
                            onPress={() => handleToggleDischargeItem(item.key, item.checked)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: item.checked }}
                            style={[
                              styles.checkItemRow,
                              item.checked && styles.checkItemRowDone,
                            ]}
                          >
                            {item.checked ? (
                              <CheckCircle2 size={18} color={COLORS.successText} />
                            ) : (
                              <Circle size={18} color={COLORS.textMuted} />
                            )}
                            <View style={styles.flexOne}>
                              <Text style={styles.checkItemTitle}>{item.title}</Text>
                              <Text style={styles.checkItemDetail}>{item.detail}</Text>
                            </View>
                            {item.autoDone ? (
                              <StatusBadge label="Synced" tone="mint" />
                            ) : null}
                          </TouchableOpacity>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  {groupedTimeline.map((group) => (
                    <View key={group.bucket} style={styles.windowGroup}>
                      <View style={styles.windowHeader}>
                        <Clock size={14} color={COLORS.primary} />
                        <Text style={[styles.windowTitle, styles.tabular]}>{group.bucket}</Text>
                      </View>
                      {group.items.map((rec) => {
                        const meta = NBS_STATUS_META[rec.status] || NBS_STATUS_META.PENDING;
                        const isFlagged =
                          rec.status === 'SCREEN_POSITIVE_PRIORITY' ||
                          rec.status === 'BORDERLINE_REPEAT' ||
                          rec.status === 'EMERGENCY_RED_FLAG';
                        return (
                          <View
                            key={rec.id}
                            style={[
                              styles.recCard,
                              rec.status === 'EMERGENCY_RED_FLAG' && styles.recCardDanger,
                              depthEnabled && LAYER_STYLES.cardSubtle,
                            ]}
                          >
                            <View style={styles.recTop}>
                              <View style={styles.flexOne}>
                                <Text style={styles.recTitle}>{rec.title}</Text>
                                <Text style={styles.recSub}>{rec.idealWindow}</Text>
                              </View>
                              <StatusBadge label={meta.label} tone={meta.tone} showDot />
                            </View>

                            {rec.flagReason || rec.resultSummary ? (
                              <Text style={styles.recBody}>{rec.flagReason || rec.resultSummary}</Text>
                            ) : null}

                            {isFlagged ? (
                              <View style={styles.calloutBox}>
                                <Text style={styles.calloutDisclaimer}>
                                  {rec.disclaimer || PRELIMINARY_FLAG_DISCLAIMER}
                                </Text>
                                <Text style={styles.calloutDetail}>
                                  Confirm: {rec.confirmatoryTest || 'Pediatrician evaluation'} •{' '}
                                  Route: {rec.recommendedSpecialist || 'Pediatrician'}
                                </Text>
                              </View>
                            ) : null}

                            <View style={styles.recActions}>
                              <TouchableOpacity
                                onPress={() => openResultModal(rec)}
                                accessibilityRole="button"
                                style={styles.primaryMiniBtn}
                              >
                                <Text style={styles.primaryMiniBtnText}>Log Result / Flag</Text>
                              </TouchableOpacity>
                              {rec.homeDbsAvailable ? (
                                <TouchableOpacity
                                  onPress={() =>
                                    navigation.navigate('Diagnostics', { initialTab: 'book' })
                                  }
                                  accessibilityRole="button"
                                  style={styles.secondaryMiniBtn}
                                >
                                  <Text style={styles.secondaryMiniBtnText}>Book Home Heel-Prick</Text>
                                </TouchableOpacity>
                              ) : (
                                <TouchableOpacity
                                  onPress={() => openFilteredLabs(rec.testCode)}
                                  accessibilityRole="button"
                                  style={styles.secondaryMiniBtn}
                                >
                                  <Text style={styles.secondaryMiniBtnText}>Find Labs</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </>
              ) : null}
            </View>
          ) : null}

          {/* TAB 2: DISEASE & TEST GUIDE */}
          {!loading && activeTab === 'guide' ? (
            <View style={styles.sectionStack}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                <TouchableOpacity
                  onPress={() => setGroupFilter('all')}
                  accessibilityRole="button"
                  style={[styles.filterPill, groupFilter === 'all' && styles.filterPillActive]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      groupFilter === 'all' && styles.filterPillTextActive,
                    ]}
                  >
                    All 7 Groups
                  </Text>
                </TouchableOpacity>
                {catalogGroups.map((g) => {
                  const selected = groupFilter === g.groupKey;
                  return (
                    <TouchableOpacity
                      key={g.groupKey}
                      onPress={() => setGroupFilter(g.groupKey)}
                      accessibilityRole="button"
                      style={[styles.filterPill, selected && styles.filterPillActive]}
                    >
                      <Text
                        style={[styles.filterPillText, selected && styles.filterPillTextActive]}
                      >
                        {g.shortLabel || g.groupTitle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {filteredGroups.map((grp) => (
                <View key={grp.groupKey} style={styles.sectionStack}>
                  <View>
                    <Text style={styles.sectionHeading}>{grp.groupTitle}</Text>
                    <Text style={styles.mutedText}>{grp.summary}</Text>
                  </View>
                  {grp.conditions.map((cond) => (
                    <View
                      key={cond.testCode}
                      style={[styles.card, depthEnabled && LAYER_STYLES.card]}
                    >
                      <View style={styles.recTop}>
                        <Text style={[styles.cardTitle, styles.flexOne]}>{cond.name}</Text>
                        <View style={styles.windowBadge}>
                          <Text style={[styles.windowBadgeText, styles.tabular]}>
                            {cond.windowBucket}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.mutedText}>{cond.plainLanguage}</Text>

                      <View style={styles.flowBox}>
                        <Text style={styles.flowLine}>
                          <Text style={styles.flowKey}>First-Line Screen: </Text>
                          {cond.screeningTest}
                        </Text>
                        <Text style={styles.flowLine}>
                          <Text style={styles.flowKey}>Flag Cutoff: </Text>
                          {cond.flagThreshold}
                        </Text>
                        <Text style={styles.flowLine}>
                          <Text style={styles.flowKey}>Confirmatory Test: </Text>
                          {cond.confirmatoryTest}
                        </Text>
                        <Text style={styles.flowLine}>
                          <Text style={styles.flowKey}>Specialist Route: </Text>
                          {cond.recommendedSpecialist}
                        </Text>
                      </View>

                      <View style={styles.recActions}>
                        <TouchableOpacity
                          onPress={() => askMedminiCondition(cond)}
                          accessibilityRole="button"
                          style={styles.secondaryMiniBtn}
                        >
                          <Sparkles size={13} color={COLORS.primary} />
                          <Text style={styles.secondaryMiniBtnText}>Ask MedMini</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => openFilteredLabs(cond.testCode)}
                          accessibilityRole="button"
                          style={styles.primaryMiniBtn}
                        >
                          <Text style={styles.primaryMiniBtnText}>NBS Labs & Specialist</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : null}

          {/* TAB 3: JAUNDICE & DIGITAL STOOL COLOR CARD */}
          {!loading && activeTab === 'stool' ? (
            <View style={styles.sectionStack}>
              <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                <Text style={styles.cardTitle}>6-Swatch Daylight Stool Color Checker</Text>
                <Text style={styles.mutedText}>
                  Compare diaper stool in natural daylight. Pale chalky, cream, or clay stools
                  (#1–#3) help detect Biliary Atresia inside the 60-day Kasai golden window.
                </Text>

                <View style={styles.swatchGrid}>
                  {swatches.map((sw) => {
                    const selected = sw.number === selectedSwatch;
                    return (
                      <TouchableOpacity
                        key={sw.number}
                        onPress={() => setSelectedSwatch(sw.number)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Swatch ${sw.number} ${sw.label}`}
                        style={[
                          styles.swatchTile,
                          selected && styles.swatchTileSelected,
                          sw.isPaleWarning && selected && styles.swatchTileWarning,
                        ]}
                      >
                        <View style={[styles.swatchCircle, { backgroundColor: sw.hex }]} />
                        <Text style={[styles.swatchNum, styles.tabular]}>#{sw.number}</Text>
                        <Text style={styles.swatchLabel} numberOfLines={2}>
                          {sw.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View
                  style={[
                    styles.swatchPreview,
                    activeSwatchMeta.isPaleWarning
                      ? styles.previewWarning
                      : styles.previewHealthy,
                  ]}
                >
                  <Text
                    style={
                      activeSwatchMeta.isPaleWarning
                        ? styles.previewTitleWarning
                        : styles.previewTitleHealthy
                    }
                  >
                    #{activeSwatchMeta.number} {activeSwatchMeta.label} —{' '}
                    {activeSwatchMeta.isPaleWarning ? 'Warning Pale Stool' : 'Healthy Color'}
                  </Text>
                  <Text style={styles.previewBody}>{activeSwatchMeta.guidance}</Text>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.flexOne}>
                    <Text style={styles.fieldLabel}>Baby Age (days)</Text>
                    <TextInput
                      value={stoolAgeDays}
                      onChangeText={setStoolAgeDays}
                      keyboardType="number-pad"
                      style={[styles.input, styles.tabular]}
                    />
                  </View>
                  <View style={[styles.flexOne, styles.toggleCol]}>
                    <TouchableOpacity
                      onPress={() => setStoolJaundice((v) => !v)}
                      accessibilityRole="button"
                      style={[styles.riskChip, stoolJaundice && styles.riskChipActive]}
                    >
                      <Text
                        style={[styles.riskChipText, stoolJaundice && styles.riskChipTextActive]}
                      >
                        Jaundice Seen
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setStoolDarkUrine((v) => !v)}
                      accessibilityRole="button"
                      style={[styles.riskChip, stoolDarkUrine && styles.riskChipActive]}
                    >
                      <Text
                        style={[styles.riskChipText, stoolDarkUrine && styles.riskChipTextActive]}
                      >
                        Dark Urine
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <TextInput
                  value={stoolNotes}
                  onChangeText={setStoolNotes}
                  placeholder="Optional observation notes..."
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />

                <PrimaryButton
                  title={submittingStool ? 'Checking...' : 'Log Stool Check'}
                  onPress={handleSaveStoolCheck}
                  disabled={submittingStool}
                />

                {lastStoolResult?.flaggedBiliaryAtresiaRisk ? (
                  <View style={styles.calloutBox}>
                    <Text style={styles.calloutDisclaimer}>{PRELIMINARY_FLAG_DISCLAIMER}</Text>
                    <Text style={styles.calloutDetail}>
                      Kasai 60-day window remaining:{' '}
                      {lastStoolResult.kasaiWindowRemainingDays} days • Book Fractionated Direct
                      Bilirubin & Pediatric Hepatologist.
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>ICMR Jaundice Red-Flag Checklist</Text>
                  <ShieldAlert size={18} color={COLORS.danger} />
                </View>
                {redFlags.map((flag) => (
                  <View key={flag.key} style={styles.flagRow}>
                    <View
                      style={[
                        styles.flagDot,
                        flag.severity === 'emergency' ? styles.dotDanger : styles.dotWarn,
                      ]}
                    />
                    <View style={styles.flexOne}>
                      <Text style={styles.flagTitle}>{flag.title}</Text>
                      <Text style={styles.flagSub}>{flag.detail}</Text>
                    </View>
                  </View>
                ))}
                <TouchableOpacity
                  onPress={() => navigation.navigate('EmergencySos')}
                  accessibilityRole="button"
                  style={styles.erActionBtn}
                >
                  <AlertTriangle size={16} color={COLORS.textInverse} />
                  <Text style={styles.erActionText}>Emergency SOS — 24/7 ER / NICU</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* TAB 4: SPECIALIZED NBS LABS & CARE */}
          {!loading && activeTab === 'labs' ? (
            <View style={styles.sectionStack}>
              {providerFilterCode ? (
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedText}>
                    Showing best matches for: {providerFilterCode}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setProviderFilterCode('')}
                    accessibilityRole="button"
                  >
                    <Text style={styles.inlineLinkText}>Clear filter</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <Text style={styles.sectionHeading}>NABL NBS Reference Labs</Text>
              {(providers.nbsLabs || []).map((lab) => (
                <View key={lab.id} style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                  <View style={styles.recTop}>
                    <View style={styles.flexOne}>
                      <Text style={styles.cardTitle}>{lab.name}</Text>
                      <Text style={[styles.mutedText, styles.tabular]}>
                        {lab.nablCertNumber} • {lab.area} • {lab.distanceKm} km •{' '}
                        {lab.turnaroundHours}h TAT
                      </Text>
                    </View>
                    <StatusBadge label={`₹${lab.homeCollectionFeeInr}`} tone="mint" />
                  </View>
                  <View style={styles.wrapRow}>
                    {(lab.capabilities || []).map((cap) => (
                      <View key={cap} style={styles.metaTag}>
                        <Text style={styles.metaTagText}>{cap}</Text>
                      </View>
                    ))}
                  </View>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('Diagnostics', { initialTab: 'book' })}
                    accessibilityRole="button"
                    style={styles.primaryMiniBtn}
                  >
                    <FlaskConical size={13} color={COLORS.textInverse} />
                    <Text style={styles.primaryMiniBtnText}>Book Home Heel-Prick / Lab Test</Text>
                  </TouchableOpacity>
                </View>
              ))}

              <Text style={styles.sectionHeading}>Tertiary Pediatric Hospitals (NICU)</Text>
              {(providers.tertiaryHospitals || []).map((h) => (
                <TouchableOpacity
                  key={h.id}
                  onPress={() => navigation.navigate('HospitalDetails', { hospitalId: h.id })}
                  accessibilityRole="button"
                  style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}
                >
                  <View style={styles.recTop}>
                    <Building2 size={18} color={COLORS.primary} />
                    <View style={styles.flexOne}>
                      <Text style={styles.cardTitle}>{h.name}</Text>
                      <Text style={styles.mutedText}>
                        {h.area ? `${h.area}, ` : ''}
                        {h.city || 'Hyderabad'}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={COLORS.textMuted} />
                  </View>
                  <View style={styles.wrapRow}>
                    {(h.nbsCapabilities || []).map((cap) => (
                      <View key={cap} style={styles.metaTag}>
                        <Text style={styles.metaTagText}>{cap}</Text>
                      </View>
                    ))}
                  </View>
                </TouchableOpacity>
              ))}

              <Text style={styles.sectionHeading}>Pediatric Super-Specialists</Text>
              {(providers.specialists || []).length === 0 ? (
                <EmptyState
                  icon={<Stethoscope size={24} color={COLORS.primary} />}
                  title="Browse Pediatric Specialists"
                  message="Open Appointments to filter all 39 pediatric specialties."
                  actionTitle="Find Pediatrician"
                  onAction={() =>
                    navigation.navigate('Appointments', {
                      initialSection: 'discover',
                      childcareMode: true,
                    })
                  }
                />
              ) : (
                (providers.specialists || []).map((doc) => (
                  <View key={doc.id} style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
                    <View style={styles.recTop}>
                      <HeartPulse size={18} color={COLORS.primary} />
                      <View style={styles.flexOne}>
                        <Text style={styles.cardTitle}>{doc.fullName}</Text>
                        <Text style={styles.mutedText}>
                          {doc.specialization} • {doc.hospitalName || 'Pediatric Center'}
                        </Text>
                      </View>
                      <StatusBadge label={`★ ${doc.rating || 4.8}`} tone="mint" />
                    </View>
                    <View style={styles.recActions}>
                      <TouchableOpacity
                        onPress={() =>
                          navigation.navigate('BookAppointment', {
                            doctorId: doc.id,
                            preferredConsultationType: 'In-Person',
                          })
                        }
                        accessibilityRole="button"
                        style={styles.primaryMiniBtn}
                      >
                        <CalendarClock size={13} color={COLORS.textInverse} />
                        <Text style={styles.primaryMiniBtnText}>Book Appointment</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}

              <View style={styles.footerNoteBox}>
                <ShieldCheck size={16} color={COLORS.primary} />
                <Text style={styles.footerNoteText}>
                  Coordinated NBS flags are educational screening alerts only — always confirm
                  with a licensed pediatrician or neonatologist.
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Log Result / Test Flag Modal */}
      <Modal
        visible={Boolean(resultModalRec)}
        transparent
        animationType="fade"
        onRequestClose={() => setResultModalRec(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, styles.flexOne]} numberOfLines={2}>
                Log Result: {resultModalRec?.title}
              </Text>
              <Pressable
                onPress={() => setResultModalRec(null)}
                accessibilityRole="button"
                accessibilityLabel="Close result modal"
                style={styles.closeBtn}
              >
                <X size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>Quick Demo Presets</Text>
            <View style={styles.wrapRow}>
              {DEMO_RESULT_PRESETS.map((preset) => (
                <TouchableOpacity
                  key={preset.label}
                  onPress={() => applyDemoPreset(preset)}
                  accessibilityRole="button"
                  style={styles.riskChip}
                >
                  <Text style={styles.riskChipText}>{preset.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.flexOne}>
                <Text style={styles.fieldLabel}>
                  {resultModalRec?.testCode === 'cchd_pulse_ox' ||
                  resultModalRec?.testCode === 'rds_respiratory'
                    ? 'Right Hand SpO₂ (%)'
                    : 'Numeric Value'}
                </Text>
                <TextInput
                  value={resNumeric}
                  onChangeText={setResNumeric}
                  placeholder={
                    resultModalRec?.testCode === 'cchd_pulse_ox' ? 'e.g., 96 or 86' : 'e.g., 48 or 86'
                  }
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.tabular]}
                />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.fieldLabel}>Age at Sample (h)</Text>
                <TextInput
                  value={resAgeHours}
                  onChangeText={setResAgeHours}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.tabular]}
                />
              </View>
            </View>

            {resultModalRec?.testCode === 'cchd_pulse_ox' ||
            resultModalRec?.testCode === 'rds_respiratory' ? (
              <View>
                <Text style={styles.fieldLabel}>Foot SpO₂ (%) — flags &gt;3% hand–foot diff</Text>
                <TextInput
                  value={resSecondary}
                  onChangeText={setResSecondary}
                  placeholder="e.g., 91"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.tabular]}
                />
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Symptom Red-Flag Chips</Text>
            <View style={styles.wrapRow}>
              {MODAL_SYMPTOM_CHIPS.map((chip) => {
                const active = resSymptoms.includes(chip.key);
                return (
                  <TouchableOpacity
                    key={chip.key}
                    onPress={() => toggleModalSymptom(chip.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.riskChip, active && styles.riskChipDangerActive]}
                  >
                    <Text
                      style={[styles.riskChipText, active && styles.riskChipDangerText]}
                    >
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Analyte (optional: tsh, direct_bilirubin, g6pd)</Text>
            <TextInput
              value={resAnalyte}
              onChangeText={setResAnalyte}
              placeholder="e.g., tsh"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Notes / Summary</Text>
            <TextInput
              value={resSummary}
              onChangeText={setResSummary}
              placeholder="Lab report summary..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />

            <PrimaryButton
              title={submittingResult ? 'Evaluating...' : 'Save & Run Safety Rules'}
              onPress={handleSubmitResult}
              disabled={submittingResult}
            />
          </View>
        </View>
      </Modal>

      {/* Link / Change Pediatrician & Birth Hospital Modal */}
      <Modal
        visible={linkModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, styles.flexOne]}>
                Link Pediatrician & Birth Hospital
              </Text>
              <Pressable
                onPress={() => setLinkModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close link provider modal"
                style={styles.closeBtn}
              >
                <X size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>Pediatrician</Text>
            <View style={styles.wrapRow}>
              {(providers.specialists || []).map((doc) => {
                const active = linkPedId === doc.id;
                return (
                  <TouchableOpacity
                    key={doc.id}
                    onPress={() => setLinkPedId(active ? '' : doc.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.riskChip, active && styles.riskChipActive]}
                  >
                    <Text style={[styles.riskChipText, active && styles.riskChipTextActive]}>
                      {doc.fullName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Birth Hospital</Text>
            <View style={styles.wrapRow}>
              {(providers.tertiaryHospitals || []).map((h) => {
                const active = linkHospId === h.id;
                return (
                  <TouchableOpacity
                    key={h.id}
                    onPress={() => setLinkHospId(active ? '' : h.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.riskChip, active && styles.riskChipActive]}
                  >
                    <Text style={[styles.riskChipText, active && styles.riskChipTextActive]}>
                      {h.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <PrimaryButton
              title={savingLink ? 'Saving...' : 'Save Linked Care Team'}
              onPress={handleSaveLinks}
              disabled={savingLink}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 40 },
    inner: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: SPACING.md },
    sosHeaderPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.dangerBg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      paddingHorizontal: 10,
      minHeight: 36,
      borderRadius: RADIUS.full,
    },
    sosHeaderText: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
    tabBar: { flexGrow: 0, backgroundColor: COLORS.background, paddingVertical: 6 },
    tabBarContent: { paddingHorizontal: SPACING.lg, gap: 8 },
    tabPill: {
      paddingHorizontal: 14,
      minHeight: 40,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      justifyContent: 'center',
    },
    tabPillActive: { backgroundColor: COLORS.navyPrimary, borderColor: COLORS.navyPrimary },
    tabLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
    tabLabelActive: { color: COLORS.textInverse },
    heroCard: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: 20,
      padding: SPACING.xl,
      overflow: 'hidden',
      position: 'relative',
      gap: 8,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    heroBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, color: COLORS.tealOnDark },
    heroCtaPill: {
      backgroundColor: COLORS.selectedTime,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    heroCtaText: { fontSize: 11.5, fontWeight: '700', color: COLORS.navyDark },
    heroTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textOnDark },
    heroBody: { fontSize: 13, lineHeight: 19, color: COLORS.textMutedOnDark },
    heroSafety: { fontSize: 11.5, fontWeight: '600', color: COLORS.tealOnDark },
    emergencyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.dangerBg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    bannerCopy: { flex: 1, gap: 2 },
    emergencyTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.danger },
    emergencyText: { fontSize: 12, lineHeight: 17, color: COLORS.textPrimary },
    g6pdBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: COLORS.warningBg,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    g6pdTitle: { fontSize: 13, fontWeight: '700', color: COLORS.warningText },
    g6pdText: { fontSize: 12, lineHeight: 17, color: COLORS.warningText },
    loadingBox: { padding: SPACING.xl, alignItems: 'center', gap: 8 },
    sectionStack: { gap: SPACING.md },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    sectionHeading: { ...TYPOGRAPHY.h2 },
    inlineLinkBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
    inlineLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
    chipsRow: { gap: 8, paddingVertical: 2 },
    babyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.full,
      paddingHorizontal: 12,
      minHeight: 40,
    },
    babyPillActive: { backgroundColor: COLORS.primaryFill, borderColor: COLORS.primaryFill },
    babyPillText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
    babyPillTextActive: { color: COLORS.textInverse },
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.lg,
      gap: SPACING.sm + 2,
      ...SHADOWS.card,
    },
    cardTitle: { ...TYPOGRAPHY.h3 },
    mutedText: { fontSize: 13, lineHeight: 18, color: COLORS.textSecondary },
    fieldLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.textPrimary, marginTop: 2 },
    input: {
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: COLORS.textPrimary,
      minHeight: 44,
    },
    tabular: { fontVariant: ['tabular-nums'] },
    twoColRow: { flexDirection: 'row', gap: 10 },
    flexOne: { flex: 1, minWidth: 0 },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    riskChip: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      minHeight: 36,
      justifyContent: 'center',
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surfaceSubtle,
    },
    riskChipActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
    riskChipDangerActive: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger },
    riskChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
    riskChipTextActive: { color: COLORS.primary, fontWeight: '700' },
    riskChipDangerText: { color: COLORS.danger, fontWeight: '700' },
    summaryCard: {
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
      gap: 8,
    },
    summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    summaryName: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary },
    summaryMeta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
    metaTag: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    metaTagText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
    prefillNoteBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.full,
      paddingHorizontal: 10,
      paddingVertical: 5,
      alignSelf: 'flex-start',
    },
    prefillNoteText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    reminderPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.full,
      paddingHorizontal: 12,
      minHeight: 36,
    },
    reminderPillActive: {
      backgroundColor: COLORS.primaryLight,
      borderColor: COLORS.mintBorder,
    },
    reminderPillText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
    reminderPillTextActive: { color: COLORS.primary, fontWeight: '700' },
    checklistWrap: { gap: 8, marginTop: 4 },
    checkItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      backgroundColor: COLORS.surfaceSubtle,
      minHeight: 48,
    },
    checkItemRowDone: {
      backgroundColor: COLORS.successBg,
      borderColor: COLORS.mintBorder,
    },
    checkItemTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    checkItemDetail: { fontSize: 11.5, lineHeight: 16, color: COLORS.textSecondary },
    windowGroup: { gap: 8 },
    windowHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    windowTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.primary },
    recCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      gap: 8,
    },
    recCardDanger: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerBg },
    recTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    recTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    recSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    recBody: { fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
    calloutBox: {
      backgroundColor: COLORS.warningBg,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      borderRadius: RADIUS.md,
      padding: 10,
      gap: 4,
    },
    calloutDisclaimer: { fontSize: 12, fontWeight: '700', color: COLORS.warningText },
    calloutDetail: { fontSize: 12, lineHeight: 17, color: COLORS.textPrimary },
    recActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    primaryMiniBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primaryFill,
      paddingHorizontal: 12,
      minHeight: 40,
      borderRadius: RADIUS.md,
    },
    primaryMiniBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textInverse },
    secondaryMiniBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 12,
      minHeight: 40,
      borderRadius: RADIUS.md,
    },
    secondaryMiniBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
    filterPill: {
      paddingHorizontal: 12,
      minHeight: 38,
      justifyContent: 'center',
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    filterPillActive: { backgroundColor: COLORS.primaryFill, borderColor: COLORS.primaryFill },
    filterPillText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
    filterPillTextActive: { color: COLORS.textInverse, fontWeight: '700' },
    windowBadge: {
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    windowBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
    flowBox: {
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 10,
      gap: 4,
    },
    flowLine: { fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
    flowKey: { fontWeight: '700', color: COLORS.textPrimary },
    swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    swatchTile: {
      width: '31%',
      alignItems: 'center',
      padding: 8,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      backgroundColor: COLORS.surfaceSubtle,
      gap: 4,
      minHeight: 84,
    },
    swatchTileSelected: { borderWidth: 2, borderColor: COLORS.primary },
    swatchTileWarning: { borderColor: COLORS.danger },
    swatchCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    swatchNum: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
    swatchLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'center' },
    swatchPreview: { borderRadius: RADIUS.md, padding: 10, gap: 4, borderWidth: 1 },
    previewWarning: { backgroundColor: COLORS.warningBg, borderColor: COLORS.warningBorder },
    previewHealthy: { backgroundColor: COLORS.successBg, borderColor: COLORS.mintBorder },
    previewTitleWarning: { fontSize: 13, fontWeight: '700', color: COLORS.warningText },
    previewTitleHealthy: { fontSize: 13, fontWeight: '700', color: COLORS.successText },
    previewBody: { fontSize: 12, lineHeight: 17, color: COLORS.textPrimary },
    toggleCol: { justifyContent: 'flex-end', gap: 6 },
    flagRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
    flagDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
    dotDanger: { backgroundColor: COLORS.danger },
    dotWarn: { backgroundColor: COLORS.warning },
    flagTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    flagSub: { fontSize: 12, lineHeight: 17, color: COLORS.textSecondary },
    erActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: COLORS.dangerFill,
      minHeight: 46,
      borderRadius: RADIUS.md,
      marginTop: 6,
    },
    erActionText: { fontSize: 13.5, fontWeight: '700', color: COLORS.textInverse },
    footerNoteBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    footerNoteText: { flex: 1, fontSize: 12, lineHeight: 17, color: COLORS.textSecondary },
    modalBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    modalCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: 10,
      maxWidth: 480,
      width: '100%',
      alignSelf: 'center',
      ...SHADOWS.elevated,
    },
    closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  }),
);
