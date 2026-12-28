import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Activity,
  AlertTriangle,
  Apple,
  Baby,
  CalendarCheck,
  CheckCircle2,
  Circle,
  HeartPulse,
  Hospital,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Syringe,
  XCircle,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import {
  CHILDBIRTH_READINESS_ITEMS,
  LABOR_COMPARISON,
  PREGNANCY_CLINICAL_DISCLAIMER,
  PREGNANCY_PARTS_SUMMARY,
  PREGNANCY_SYMPTOM_CATALOG,
  SYMPTOM_SEVERITY_OPTIONS,
} from '../../constants/pregnancyClinicalData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useLanguage } from '../../contexts/LanguageContext';
import { pregnancyService } from '../../services/pregnancyService';
import { profileService } from '../../services/profileService';
import { toLocalDateString } from '../../utils/dateUtils';
import { buildWeekGuidance, isFemaleGender } from '../../utils/pregnancyEngine';
import AppHeader from '../../components/common/AppHeader';
import CareSurface from '../../components/common/CareSurface';
import ChipSelector from '../../components/common/ChipSelector';
import CustomInput from '../../components/common/CustomInput';
import PrimaryButton from '../../components/common/PrimaryButton';
import SecondaryButton from '../../components/common/SecondaryButton';
import StatusBadge from '../../components/common/StatusBadge';
import PregnancyDemoDrawer from '../../components/pregnancy/PregnancyDemoDrawer';
import PregnancyKickCounter from '../../components/pregnancy/PregnancyKickCounter';
import PregnancySetupModal from '../../components/pregnancy/PregnancySetupModal';

const HUB_TABS = [
  { key: 'overview', label: 'Overview', labelKey: 'pregnancy.overview', Icon: Baby },
  { key: 'precautions', label: 'Precautions', labelKey: 'pregnancy.precautions', Icon: ShieldCheck },
  { key: 'nutrition', label: 'Nutrition', labelKey: 'pregnancy.nutrition', Icon: Apple },
  { key: 'supplements', label: 'Tablets & Vaccines', labelKey: 'pregnancy.tablets', Icon: Pill },
  { key: 'visits', label: 'Visits & Scans', labelKey: 'pregnancy.visits', Icon: CalendarCheck },
  { key: 'symptoms', label: 'Symptoms & Kicks', labelKey: 'pregnancy.symptoms', Icon: Activity },
];

const WEEKS_LIST = Array.from({ length: 42 }, (_, i) => i + 1);

function DisclaimerBanner() {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.disclaimerBox}>
      <ShieldAlert size={14} color={COLORS.warningText} />
      <Text style={styles.disclaimerText}>{PREGNANCY_CLINICAL_DISCLAIMER}</Text>
    </View>
  );
}

export default function PregnancyCareHubScreen({ navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { profile, pregnancyProfile, refreshAll, refreshPregnancyProfile } = useAppData();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('overview');
  const [inspectWeek, setInspectWeek] = useState(pregnancyProfile?.currentWeek || 12);
  const [guidance, setGuidance] = useState(() =>
    buildWeekGuidance(pregnancyProfile?.currentWeek || 12, {
      rhStatus: pregnancyProfile?.rhStatus || 'Not sure',
      isHighRisk: Boolean(pregnancyProfile?.isHighRisk),
    })
  );
  const [visits, setVisits] = useState([]);
  const [supplements, setSupplements] = useState([]);
  const [symptomsHistory, setSymptomsHistory] = useState([]);
  const [kickSessions, setKickSessions] = useState([]);

  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [severity, setSeverity] = useState('Mild');
  const [symptomNotes, setSymptomNotes] = useState('');
  const [latestTriage, setLatestTriage] = useState(null);
  const [submittingSymptom, setSubmittingSymptom] = useState(false);

  const [editingVisitCode, setEditingVisitCode] = useState(null);
  const [visitDateDraft, setVisitDateDraft] = useState('');
  const [visitNotesDraft, setVisitNotesDraft] = useState('');

  const [demoVisible, setDemoVisible] = useState(false);
  const [setupVisible, setSetupVisible] = useState(false);
  const [savingSetup, setSavingSetup] = useState(false);

  const todayStr = toLocalDateString(new Date());

  // Strict female-only route guard
  useEffect(() => {
    if (profile && !isFemaleGender(profile.gender)) {
      navigation.replace('MainTabs');
    }
  }, [profile, navigation]);

  const loadHubData = async (targetWeek = inspectWeek) => {
    if (!profile || !isFemaleGender(profile.gender)) return;
    try {
      const [g, v, s, sy, k] = await Promise.all([
        pregnancyService.getGuidance(targetWeek, {
          rhStatus: pregnancyProfile?.rhStatus || 'Not sure',
          isHighRisk: Boolean(pregnancyProfile?.isHighRisk),
        }),
        pregnancyService.getVisits(),
        pregnancyService.getSupplements(todayStr),
        pregnancyService.getSymptoms(),
        pregnancyService.getKickSessions(),
      ]);
      setGuidance(g);
      setVisits(v);
      setSupplements(s);
      setSymptomsHistory(sy);
      setKickSessions(k);
    } catch (err) {
      if (err?.statusCode === 403) {
        navigation.replace('MainTabs');
      }
    }
  };

  useEffect(() => {
    if (!profile || !isFemaleGender(profile.gender)) return undefined;
    let active = true;
    const rhStatus = pregnancyProfile?.rhStatus || 'Not sure';
    const isHighRisk = Boolean(pregnancyProfile?.isHighRisk);
    Promise.all([
      pregnancyService.getGuidance(inspectWeek, { rhStatus, isHighRisk }),
      pregnancyService.getVisits(),
      pregnancyService.getSupplements(todayStr),
      pregnancyService.getSymptoms(),
      pregnancyService.getKickSessions(),
    ])
      .then(([g, v, s, sy, k]) => {
        if (!active) return;
        setGuidance(g);
        setVisits(v);
        setSupplements(s);
        setSymptomsHistory(sy);
        setKickSessions(k);
      })
      .catch((err) => {
        if (active && err?.statusCode === 403) {
          navigation.replace('MainTabs');
        }
      });
    return () => {
      active = false;
    };
  }, [inspectWeek, navigation, pregnancyProfile, profile, todayStr]);

  const visitMap = useMemo(() => {
    const map = {};
    visits.forEach((v) => {
      map[v.visitCode] = v;
    });
    return map;
  }, [visits]);

  const suppMap = useMemo(() => {
    const map = {};
    supplements.forEach((s) => {
      map[s.supplementCode] = s;
    });
    return map;
  }, [supplements]);

  const symptomLabelMap = useMemo(() => {
    const m = {};
    PREGNANCY_SYMPTOM_CATALOG.forEach((s) => {
      m[s.code] = s.label;
    });
    return m;
  }, []);

  const handoffRiskFlags = useMemo(() => {
    const flags = [];
    const rhStatusLower = String(pregnancyProfile?.rhStatus || '').trim().toLowerCase();
    const bloodGroupUpper = String(profile?.bloodGroup || '').trim().toUpperCase();
    const isRhMismatchRisk =
      Boolean(pregnancyProfile?.rhNegative) ||
      rhStatusLower === 'negative' ||
      bloodGroupUpper.includes('-') ||
      bloodGroupUpper.startsWith('O');
    if (isRhMismatchRisk) {
      flags.push('maternal_abo_rh_mismatch');
    }
    const conditionsText = String(profile?.conditions || '');
    if (
      Boolean(pregnancyProfile?.gestationalDiabetes) ||
      /(gestational\s*diabet|gdm|diabet)/i.test(conditionsText)
    ) {
      flags.push('diabetic_mother');
    }
    return flags;
  }, [pregnancyProfile, profile]);

  if (profile && !isFemaleGender(profile.gender)) {
    return null;
  }

  const handleToggleSupplement = async (code) => {
    const current = Boolean(suppMap[code]?.taken);
    try {
      await pregnancyService.toggleSupplement({
        date: todayStr,
        supplementCode: code,
        taken: !current,
      });
      const updated = await pregnancyService.getSupplements(todayStr);
      setSupplements(updated);
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not update supplement.');
    }
  };

  const handleToggleVisit = async (visitCode, nextCompleted, visitDate = undefined, notes = undefined) => {
    const existing = visitMap[visitCode];
    try {
      await pregnancyService.toggleVisit({
        visitCode,
        completed: nextCompleted,
        visitDate: visitDate !== undefined ? visitDate : (existing?.visitDate || (nextCompleted ? todayStr : '')),
        notes: notes !== undefined ? notes : (existing?.notes || ''),
      });
      const updated = await pregnancyService.getVisits();
      setVisits(updated);
      if (editingVisitCode === visitCode && notes !== undefined) {
        setEditingVisitCode(null);
      }
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not update visit.');
    }
  };

  const toggleSymptomChip = (code) => {
    setSelectedSymptoms((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleEvaluateSymptoms = async (override = null) => {
    const symList = override?.symptoms || selectedSymptoms;
    const sev = override?.severity || severity;
    const noteText = override?.notes ?? symptomNotes;

    if (!symList.length) {
      Alert.alert('Select Symptom', 'Please pick at least one symptom to evaluate.');
      return;
    }

    setSubmittingSymptom(true);
    try {
      const result = await pregnancyService.logSymptoms({
        gestationalWeek: inspectWeek,
        symptoms: symList,
        severity: sev,
        notes: noteText,
      });
      setLatestTriage(result);
      if (!override) {
        setSelectedSymptoms([]);
        setSymptomNotes('');
      }
      const updated = await pregnancyService.getSymptoms();
      setSymptomsHistory(updated);
    } catch (err) {
      Alert.alert('Check Failed', err.message || 'Could not evaluate symptoms.');
    } finally {
      setSubmittingSymptom(false);
    }
  };

  const handleDemoJumpWeek = async (nextWeek) => {
    setInspectWeek(nextWeek);
    try {
      await pregnancyService.updateWeek(nextWeek);
      await refreshPregnancyProfile();
      await loadHubData(nextWeek);
    } catch {
      // Keep local preview working even if backend call fails
    }
  };

  const handleDemoSwitchGender = async (gender) => {
    if (!profile) return;
    setDemoVisible(false);
    try {
      await profileService.saveProfile({ ...profile, gender }, { notifyChange: false });
      await refreshAll();
      if (!isFemaleGender(gender)) {
        navigation.replace('MainTabs');
      }
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not switch demo gender.');
    }
  };

  const handleSimulateTriage = async (mode) => {
    setActiveTab('symptoms');
    if (mode === 'RED') {
      const flags = ['severe_headache', 'vision_changes'];
      setSelectedSymptoms(flags);
      setSeverity('Severe');
      await handleEvaluateSymptoms({
        symptoms: flags,
        severity: 'Severe',
        notes: 'Demo simulation: Preeclampsia red-flag check',
      });
    } else {
      const flags = ['mild_fatigue', 'mild_nausea'];
      setSelectedSymptoms(flags);
      setSeverity('Mild');
      await handleEvaluateSymptoms({
        symptoms: flags,
        severity: 'Mild',
        notes: 'Demo simulation: Routine pregnancy symptom',
      });
    }
  };

  const handleSaveSetup = async (payload) => {
    setSavingSetup(true);
    try {
      const saved = await pregnancyService.saveProfile(payload);
      await refreshPregnancyProfile();
      setInspectWeek(saved.currentWeek);
      setSetupVisible(false);
      await loadHubData(saved.currentWeek);
    } catch (err) {
      Alert.alert('Save Failed', err.message || 'Could not update pregnancy settings.');
    } finally {
      setSavingSetup(false);
    }
  };

  const progressPct = Math.min(100, Math.round((inspectWeek / 40) * 100));

  const handleStartBirthShield = () => {
    navigation.navigate('NewbornScreening', {
      openCreateForm: true,
      prefillRiskFlags: handoffRiskFlags,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title={t('pregnancy.title', 'Pregnancy Care Hub')}
        subtitle={`Week ${inspectWeek} • ${guidance.trimesterLabel}`}
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => setDemoVisible(true)}
            style={[styles.demoPill, depthEnabled && LAYER_STYLES.btnSoftMint]}
            accessibilityRole="button"
            accessibilityLabel="Open Pregnancy Demo Controls"
          >
            <Sparkles size={13} color={COLORS.primary} />
            <Text style={styles.demoPillText}>Demo Mode</Text>
          </TouchableOpacity>
        }
      />

      {/* 6 Scannable Horizontal Pill Tabs */}
      <View style={styles.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {HUB_TABS.map(({ key, label, labelKey, Icon }) => {
            const active = activeTab === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setActiveTab(key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Icon size={14} color={active ? COLORS.textInverse : COLORS.primary} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t(labelKey, label)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {guidance.highRiskReminder ? (
          <View style={styles.highRiskBanner}>
            <AlertTriangle size={15} color={COLORS.warningText} />
            <Text style={styles.highRiskText}>{guidance.highRiskReminder}</Text>
          </View>
        ) : null}

        {/* TAB 1: OVERVIEW & MILESTONES */}
        {activeTab === 'overview' ? (
          <View style={styles.sectionStack}>
            <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
              <CareSurface variant="home" radius={RADIUS.lg} />
              <View style={styles.heroTopRow}>
                <View style={styles.heroBadge}>
                  <Baby size={14} color={COLORS.tealOnDark} />
                  <Text style={styles.heroBadgeText}>{guidance.trimesterLabel.toUpperCase()}</Text>
                </View>
                <TouchableOpacity onPress={() => setSetupVisible(true)} style={styles.heroEditBtn}>
                  <Text style={styles.heroEditText}>Edit Week / EDD</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.heroTitle}>
                Week {inspectWeek} {inspectWeek <= 40 ? 'of 40' : '(Post-Term)'}
              </Text>
              <Text style={styles.heroMeta}>
                {pregnancyProfile?.daysRemaining ?? Math.max(0, (40 - inspectWeek) * 7)} days to EDD
                {pregnancyProfile?.eddDate ? ` • Due ${pregnancyProfile.eddDate}` : ''}
              </Text>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
              </View>
              <View style={styles.triScale}>
                <Text style={styles.triScaleText}>T1 (1–13)</Text>
                <Text style={styles.triScaleText}>T2 (14–27)</Text>
                <Text style={styles.triScaleText}>T3 (28–40)</Text>
              </View>

              <View style={styles.heroMilestones}>
                <Text style={styles.heroLabel}>BABY SIZE: {guidance.babySize.toUpperCase()}</Text>
                <Text style={styles.heroCopy}>{guidance.fetalMilestone}</Text>
                <Text style={[styles.heroLabel, { marginTop: 8 }]}>MOTHER’S BODY</Text>
                <Text style={styles.heroCopy}>{guidance.maternalChange}</Text>
              </View>
            </View>

            {/* Seamless Pregnancy -> Newborn Handoff */}
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handleStartBirthShield}
              accessibilityRole="button"
              accessibilityLabel="Baby Is Born? Start Birth Shield"
              style={[styles.handoffCard, depthEnabled && LAYER_STYLES.cardSubtle]}
            >
              <View style={styles.handoffIconWrap}>
                <ShieldCheck size={20} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.handoffTitle}>Baby Is Born? Start Birth Shield</Text>
                <Text style={styles.handoffSub}>
                  Set up your baby’s 0–60 day newborn screening timeline, jaundice & stool checks
                  {handoffRiskFlags.length > 0 ? ' (risk details pre-filled).' : '.'}
                </Text>
              </View>
              <StatusBadge label="Launch" tone="mint" />
            </TouchableOpacity>

            {/* Interactive 1..42 Week Timeline */}
            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>Explore Weeks 1–42</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.weekStrip}
              >
                {WEEKS_LIST.map((w) => {
                  const selected = w === inspectWeek;
                  return (
                    <TouchableOpacity
                      key={w}
                      onPress={() => setInspectWeek(w)}
                      style={[styles.weekChip, selected && styles.weekChipActive]}
                    >
                      <Text style={[styles.weekChipText, selected && styles.weekChipTextActive]}>
                        W{w}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Childbirth Readiness Checklist (Unlocked/Highlighted Weeks 32-42) */}
            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <View style={styles.cardHeaderRow}>
                <Text style={TYPOGRAPHY.h3}>Childbirth Readiness Checklist</Text>
                <StatusBadge
                  label={guidance.childbirthReadinessUnlocked ? 'Unlocked' : 'Preview (Wk 32+)'}
                  tone={guidance.childbirthReadinessUnlocked ? 'success' : 'sage'}
                />
              </View>
              {CHILDBIRTH_READINESS_ITEMS.map((grp) => (
                <View key={grp.group} style={styles.subGroup}>
                  <Text style={styles.subGroupTitle}>{grp.group}</Text>
                  {grp.items.map((item) => (
                    <Text key={item} style={styles.bulletText}>• {item}</Text>
                  ))}
                </View>
              ))}
            </View>

            {/* True Labor vs Braxton Hicks */}
            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>True Labor vs. False Labor (Braxton Hicks)</Text>
              {LABOR_COMPARISON.map((row) => (
                <View key={row.aspect} style={styles.compareRow}>
                  <Text style={styles.compareAspect}>{row.aspect}</Text>
                  <Text style={styles.compareFalse}>False: {row.falseLabor}</Text>
                  <Text style={styles.compareTrue}>True: {row.trueLabor}</Text>
                </View>
              ))}
            </View>
            <DisclaimerBanner />
          </View>
        ) : null}

        {/* TAB 2: PRECAUTIONS & LIFESTYLE */}
        {activeTab === 'precautions' ? (
          <View style={styles.sectionStack}>
            {guidance.leftSideSleepActive ? (
              <View style={styles.sleepHighlight}>
                <HeartPulse size={18} color={COLORS.primary} />
                <Text style={styles.sleepText}>
                  Week 20+ Active Reminder: Sleep on your left side (left-lateral posture) to support optimal uterine blood flow and avoid prolonged flat back-sleeping.
                </Text>
              </View>
            ) : null}

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>Safe Practices (Do’s)</Text>
              {guidance.precautions.dos.map((item) => (
                <View key={item} style={styles.checkLine}>
                  <CheckCircle2 size={16} color={COLORS.successText} />
                  <Text style={styles.lineText}>{item}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={[TYPOGRAPHY.h3, { color: COLORS.danger }]}>Avoid List (Don’ts)</Text>
              {guidance.precautions.donts.map((item) => (
                <View key={item} style={styles.checkLine}>
                  <XCircle size={16} color={COLORS.danger} />
                  <Text style={styles.lineText}>{item}</Text>
                </View>
              ))}
            </View>
            <DisclaimerBanner />
          </View>
        ) : null}

        {/* TAB 3: NUTRITION & FOOD GUIDE */}
        {activeTab === 'nutrition' ? (
          <View style={styles.sectionStack}>
            <View style={[styles.focusCard, depthEnabled && LAYER_STYLES.card]}>
              <StatusBadge label={`${guidance.trimesterLabel} Nutrition Focus`} tone="mint" />
              <Text style={styles.focusText}>{guidance.nutrition.focus}</Text>
            </View>

            <View style={styles.warningCallout}>
              <AlertTriangle size={16} color={COLORS.warningText} />
              <Text style={styles.warningText}>{guidance.nutrition.absorptionTip}</Text>
            </View>

            {guidance.nutrition.categories.map((cat) => (
              <View key={cat.name} style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                <Text style={TYPOGRAPHY.h3}>{cat.name}</Text>
                <View style={styles.chipsWrap}>
                  {cat.foods.map((food) => (
                    <View key={food} style={styles.foodChip}>
                      <Text style={styles.foodChipText}>{food}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={[TYPOGRAPHY.h3, { color: COLORS.danger }]}>Foods to Avoid / Limit</Text>
              {guidance.nutrition.avoid.map((item) => (
                <View key={item} style={styles.checkLine}>
                  <XCircle size={15} color={COLORS.danger} />
                  <Text style={styles.lineText}>{item}</Text>
                </View>
              ))}
            </View>
            <DisclaimerBanner />
          </View>
        ) : null}

        {/* TAB 4: TABLETS, SUPPLEMENTS & VACCINATIONS */}
        {activeTab === 'supplements' ? (
          <View style={styles.sectionStack}>
            <View style={styles.warningCallout}>
              <AlertTriangle size={17} color={COLORS.warningText} />
              <Text style={styles.warningText}>{guidance.supplements.interactionWarning}</Text>
            </View>

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>Daily Antenatal Supplements ({todayStr})</Text>
              {guidance.supplements.catalog.map((supp) => {
                const taken = Boolean(suppMap[supp.code]?.taken);
                const recommendedNow = supp.trimesters.includes(guidance.trimester);
                return (
                  <TouchableOpacity
                    key={supp.code}
                    onPress={() => handleToggleSupplement(supp.code)}
                    style={[styles.suppRow, taken && styles.suppRowTaken]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: taken }}
                  >
                    {taken ? (
                      <CheckCircle2 size={21} color={COLORS.successText} />
                    ) : (
                      <Circle size={21} color={COLORS.textMuted} />
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.suppTitle}>{supp.name}</Text>
                        {recommendedNow ? (
                          <StatusBadge label={`T${guidance.trimester} Active`} tone="mint" />
                        ) : null}
                      </View>
                      <Text style={styles.suppDose}>{supp.referenceDose}</Text>
                      <Text style={styles.suppHint}>{supp.purpose} {supp.timingHint}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <View style={styles.cardHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Syringe size={17} color={COLORS.primary} />
                  <Text style={TYPOGRAPHY.h3}>Maternal Vaccinations & Preventive Care</Text>
                </View>
              </View>
              {guidance.supplements.vaccinations.map((vac) => (
                <View
                  key={vac.code}
                  style={[styles.vaccineRow, vac.highlight && styles.vaccineHighlight]}
                >
                  <Text style={styles.suppTitle}>{vac.name}</Text>
                  <Text style={styles.suppDose}>Timing: {vac.timing}</Text>
                  <Text style={styles.suppHint}>{vac.note}</Text>
                </View>
              ))}
            </View>
            <DisclaimerBanner />
          </View>
        ) : null}

        {/* TAB 5: DOCTOR VISITS, PARTS OF PREGNANCY & SCANS */}
        {activeTab === 'visits' ? (
          <View style={styles.sectionStack}>
            <View style={[styles.focusCard, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>How Many Visits Across Pregnancy?</Text>
              <Text style={styles.focusSub}>
                Standard: 10–12 antenatal visits (WHO minimum: 8 contacts)
              </Text>
              {PREGNANCY_PARTS_SUMMARY.map((item) => (
                <View key={item.part} style={styles.partRow}>
                  <Text style={styles.partTitle}>{item.part} • {item.cadence}</Text>
                  <Text style={styles.partFocus}>{item.focus}</Text>
                </View>
              ))}
              <PrimaryButton
                title="Book OB-GYN Appointment"
                size="sm"
                icon={<Stethoscope size={15} color={COLORS.textInverse} />}
                onPress={() =>
                  navigation.navigate('MainTabs', {
                    screen: 'Appointments',
                    params: { initialSection: 'discover' },
                  })
                }
                style={{ marginTop: SPACING.sm }}
              />
            </View>

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>8-Checkpoint Dynamic Visit Roadmap</Text>
              {guidance.visits.map((visit) => {
                const logged = visitMap[visit.code];
                const isDone = Boolean(logged?.completed);
                const statusLabel = isDone ? 'Completed' : visit.windowStatus;
                const badgeTone = isDone
                  ? 'success'
                  : visit.windowStatus === 'Due Now'
                    ? 'warning'
                    : 'sage';
                const expanded = editingVisitCode === visit.code;
                return (
                  <View key={visit.code} style={[styles.visitCard, isDone && styles.visitCardDone]}>
                    <View style={styles.visitTop}>
                      <TouchableOpacity
                        onPress={() => handleToggleVisit(visit.code, !isDone)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isDone }}
                      >
                        {isDone ? (
                          <CheckCircle2 size={21} color={COLORS.successText} />
                        ) : (
                          <Circle size={21} color={COLORS.textMuted} />
                        )}
                      </TouchableOpacity>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.suppTitle}>
                          Wks {visit.startWeek}–{visit.endWeek}: {visit.title}
                        </Text>
                        <Text style={styles.suppHint}>{visit.description}</Text>
                        {logged?.visitDate || logged?.notes ? (
                          <Text style={styles.visitMeta}>
                            {logged.visitDate ? `Date: ${logged.visitDate}` : ''}
                            {logged.visitDate && logged.notes ? ' • ' : ''}
                            {logged.notes || ''}
                          </Text>
                        ) : null}
                      </View>
                      <StatusBadge label={statusLabel} tone={badgeTone} />
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        if (expanded) {
                          setEditingVisitCode(null);
                        } else {
                          setEditingVisitCode(visit.code);
                          setVisitDateDraft(logged?.visitDate || todayStr);
                          setVisitNotesDraft(logged?.notes || '');
                        }
                      }}
                      style={styles.noteToggle}
                    >
                      <Text style={styles.noteToggleText}>
                        {expanded ? 'Hide Date & Notes' : 'Add / Edit Visit Date & Notes'}
                      </Text>
                    </TouchableOpacity>

                    {expanded ? (
                      <View style={styles.noteEditor}>
                        <CustomInput
                          label="Visit Date (YYYY-MM-DD)"
                          value={visitDateDraft}
                          onChangeText={setVisitDateDraft}
                          placeholder={todayStr}
                        />
                        <CustomInput
                          label="Doctor Notes"
                          value={visitNotesDraft}
                          onChangeText={setVisitNotesDraft}
                          placeholder="Scan summary, BP, next step..."
                          multiline
                        />
                        <PrimaryButton
                          title="Save Visit Log"
                          size="sm"
                          onPress={() =>
                            handleToggleVisit(visit.code, true, visitDateDraft, visitNotesDraft)
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
            <DisclaimerBanner />
          </View>
        ) : null}

        {/* TAB 6: SYMPTOMS, RED-FLAG TRIAGE & KICK COUNTER */}
        {activeTab === 'symptoms' ? (
          <View style={styles.sectionStack}>
            {latestTriage ? (
              <View
                style={[
                  styles.triageBanner,
                  latestTriage.triageLevel === 'RED'
                    ? styles.triageRed
                    : latestTriage.triageLevel === 'AMBER'
                      ? styles.triageAmber
                      : styles.triageGreen,
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <Text
                    style={[
                      styles.triageTitle,
                      {
                        color:
                          latestTriage.triageLevel === 'RED'
                            ? COLORS.danger
                            : latestTriage.triageLevel === 'AMBER'
                              ? COLORS.warningText
                              : COLORS.successText,
                      },
                    ]}
                  >
                    {latestTriage.triageTitle || latestTriage.triageLevel}
                  </Text>
                  <StatusBadge
                    label={latestTriage.triageLevel}
                    tone={
                      latestTriage.triageLevel === 'RED'
                        ? 'danger'
                        : latestTriage.triageLevel === 'AMBER'
                          ? 'warning'
                          : 'success'
                    }
                  />
                </View>
                <Text style={styles.triageBody}>{latestTriage.triageSummary}</Text>
                {latestTriage.triageLevel === 'RED' ? (
                  <View style={styles.emergencyActions}>
                    <PrimaryButton
                      danger
                      title="Open Emergency SOS"
                      size="sm"
                      icon={<ShieldAlert size={15} color={COLORS.textInverse} />}
                      onPress={() => navigation.navigate('EmergencySos')}
                      style={{ flex: 1 }}
                    />
                    <SecondaryButton
                      title="Nearby Hospitals"
                      size="sm"
                      icon={<Hospital size={15} color={COLORS.primary} />}
                      onPress={() => navigation.navigate('NearbyHospitals')}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>Symptom Checker & Deterministic Triage</Text>
              <Text style={styles.suppHint}>
                Rule-based CDC HEAR HER warning sign screening (zero AI/LLM calls).
              </Text>
              <View style={styles.symptomWrap}>
                {PREGNANCY_SYMPTOM_CATALOG.map((sym) => {
                  const selected = selectedSymptoms.includes(sym.code);
                  const isRed = sym.tier === 'RED';
                  const isAmber = sym.tier === 'AMBER';
                  return (
                    <TouchableOpacity
                      key={sym.code}
                      onPress={() => toggleSymptomChip(sym.code)}
                      style={[
                        styles.symChip,
                        isRed && styles.symChipRedOutline,
                        isAmber && styles.symChipAmberOutline,
                        selected &&
                          (isRed
                            ? styles.symChipRedActive
                            : isAmber
                              ? styles.symChipAmberActive
                              : styles.symChipGreenActive),
                      ]}
                    >
                      <Text
                        style={[
                          styles.symChipText,
                          isRed && { color: COLORS.danger },
                          isAmber && { color: COLORS.warningText },
                          selected && { color: COLORS.textInverse },
                        ]}
                      >
                        {sym.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ChipSelector
                label="Severity"
                options={SYMPTOM_SEVERITY_OPTIONS}
                selectedValue={severity}
                onSelect={setSeverity}
              />

              <CustomInput
                label="Notes (Optional)"
                value={symptomNotes}
                onChangeText={setSymptomNotes}
                placeholder="When it started, triggers, BP reading..."
                multiline
              />

              <PrimaryButton
                title="Evaluate Symptoms & Log"
                loading={submittingSymptom}
                onPress={() => handleEvaluateSymptoms()}
              />
            </View>

            <PregnancyKickCounter
              gestationalWeek={inspectWeek}
              sessions={kickSessions}
              onSessionSaved={async () => {
                const updated = await pregnancyService.getKickSessions();
                setKickSessions(updated);
              }}
            />

            {symptomsHistory.length > 0 ? (
              <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                <Text style={TYPOGRAPHY.h3}>Recent Symptom Log History</Text>
                {symptomsHistory.slice(0, 6).map((item) => (
                  <View key={item.id} style={styles.historyRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.suppTitle}>
                        Wk {item.gestationalWeek} • {item.severity}:{' '}
                        {(item.symptoms || []).map((c) => symptomLabelMap[c] || c).join(', ')}
                      </Text>
                      <Text style={styles.suppHint} numberOfLines={2}>
                        {item.triageSummary}
                      </Text>
                    </View>
                    <StatusBadge
                      label={item.triageLevel}
                      tone={
                        item.triageLevel === 'RED'
                          ? 'danger'
                          : item.triageLevel === 'AMBER'
                            ? 'warning'
                            : 'success'
                      }
                    />
                  </View>
                ))}
              </View>
            ) : null}

            <DisclaimerBanner />
          </View>
        ) : null}
      </ScrollView>

      <PregnancyDemoDrawer
        visible={demoVisible}
        currentWeek={inspectWeek}
        currentGender={profile?.gender}
        onClose={() => setDemoVisible(false)}
        onJumpWeek={handleDemoJumpWeek}
        onSwitchGender={handleDemoSwitchGender}
        onSimulateTriage={handleSimulateTriage}
      />

      <PregnancySetupModal
        visible={setupVisible}
        initialProfile={pregnancyProfile}
        saving={savingSetup}
        onClose={() => setSetupVisible(false)}
        onSave={handleSaveSetup}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  demoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  demoPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tabBarWrap: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  tabPillActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl + 20,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  sectionStack: {
    gap: SPACING.md,
  },
  highRiskBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.md,
  },
  highRiskText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  heroCard: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.tealOnDark,
    letterSpacing: 0.7,
  },
  heroEditBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  heroEditText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textOnDark,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textOnDark,
    letterSpacing: -0.4,
  },
  heroMeta: {
    fontSize: 13,
    color: COLORS.textMutedOnDark,
    marginTop: 2,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.navyMuted,
    marginTop: SPACING.md,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: COLORS.tealProgress,
  },
  triScale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  triScaleText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMutedOnDark,
  },
  heroMilestones: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyMuted,
  },
  heroLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.tealOnDark,
    letterSpacing: 0.6,
  },
  heroCopy: {
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.textOnDark,
    marginTop: 3,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md + 2,
    gap: SPACING.sm,
  },
  handoffCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
  },
  handoffIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handoffTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  handoffSub: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  focusCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md + 2,
    gap: 6,
  },
  focusText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  focusSub: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekStrip: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
  },
  weekChip: {
    minWidth: 42,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
  },
  weekChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primaryFill,
  },
  weekChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  weekChipTextActive: {
    color: COLORS.textInverse,
  },
  subGroup: {
    gap: 3,
    paddingTop: 4,
  },
  subGroupTitle: {
    ...TYPOGRAPHY.label,
    color: COLORS.primary,
  },
  bulletText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textPrimary,
  },
  compareRow: {
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 2,
  },
  compareAspect: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  compareFalse: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  compareTrue: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  sleepHighlight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
  },
  sleepText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  checkLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 3,
  },
  lineText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
  },
  warningCallout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  warningText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: COLORS.warningText,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  foodChip: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  foodChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  suppRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  suppRowTaken: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.mintBorder,
  },
  suppTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  suppDose: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 2,
  },
  suppHint: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  vaccineRow: {
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  vaccineHighlight: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  partRow: {
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: COLORS.mintBorder,
  },
  partTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  partFocus: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  visitCard: {
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    gap: 6,
  },
  visitCardDone: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.mintBorder,
  },
  visitTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  visitMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 3,
  },
  noteToggle: {
    alignSelf: 'flex-start',
    paddingLeft: 30,
  },
  noteToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  noteEditor: {
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  triageBanner: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: SPACING.md + 2,
    gap: 8,
  },
  triageRed: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.danger,
  },
  triageAmber: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  triageGreen: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.mintBorder,
  },
  triageTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  triageBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  emergencyActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  symptomWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginVertical: 4,
  },
  symChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  symChipAmberOutline: {
    borderColor: COLORS.warningBorder,
    backgroundColor: COLORS.warningBg,
  },
  symChipRedOutline: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
  },
  symChipGreenActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primaryFill,
  },
  symChipAmberActive: {
    backgroundColor: COLORS.warning,
    borderColor: COLORS.warning,
  },
  symChipRedActive: {
    backgroundColor: COLORS.dangerFill,
    borderColor: COLORS.dangerFill,
  },
  symChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 2,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.warningText,
    fontWeight: '500',
  },
}));
