import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  Check,
  Info,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from 'lucide-react-native';
import {
  CHILDHOOD_VACCINES_0_TO_3,
  VACCINE_AGE_MILESTONES,
  filterChildhoodVaccines,
} from '../constants/childcareData';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { STORAGE_KEYS, storageService } from '../services/storageService';
import { newbornScreeningService } from '../features/newbornScreening/newbornScreeningService';
import AppHeader from '../components/common/AppHeader';
import CareSurface from '../components/common/CareSurface';
import SearchBar from '../components/common/SearchBar';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';

export default function ChildcareVaccinesScreen({ navigation }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { setChildcareMode } = useAppData();

  const [milestoneKey, setMilestoneKey] = useState('all');
  const [query, setQuery] = useState('');
  const [reviewedIds, setReviewedIds] = useState({});
  const [scidFlagBabyName, setScidFlagBabyName] = useState(null);

  useEffect(() => {
    let active = true;
    storageService.getItem(STORAGE_KEYS.CHILDCARE_VACCINE_REVIEWED, {}).then((saved) => {
      if (active && saved && typeof saved === 'object') {
        setReviewedIds(saved);
      }
    });
    newbornScreeningService
      .listProfiles()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const flagged = list.find((p) => p?.scidAlertActive);
        setScidFlagBabyName(flagged ? flagged.babyName : null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const toggleReviewed = (id) => {
    setReviewedIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      storageService.setItem(STORAGE_KEYS.CHILDCARE_VACCINE_REVIEWED, next).catch(() => {});
      return next;
    });
  };

  const vaccines = useMemo(
    () => filterChildhoodVaccines(CHILDHOOD_VACCINES_0_TO_3, { milestoneKey, query }),
    [milestoneKey, query],
  );

  const reviewedCount = useMemo(
    () => CHILDHOOD_VACCINES_0_TO_3.filter((v) => reviewedIds[v.id]).length,
    [reviewedIds],
  );

  const bookVaccineVisit = (specialization = 'General Pediatrics') => {
    setChildcareMode(true);
    navigation.navigate('MainTabs', {
      screen: 'Appointments',
      params: {
        initialSection: 'discover',
        childcareMode: true,
        pediatricSpecialization: specialization,
      },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="0–3 Years Vaccine Educator"
        subtitle="Newborn to age 3 diseases & protection guide"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          {/* Navy Wave Immunization Hero Card */}
          <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
            <CareSurface variant="childcare-vaccines" radius={22} />
            <View style={styles.heroTopRow}>
              <View style={styles.heroEyebrowRow}>
                <Baby size={14} color={COLORS.tealProgress} />
                <Text style={styles.heroEyebrow}>NEWBORN TO 3 YEARS • IMMUNIZATION EDU</Text>
              </View>
              <View style={styles.progressPill}>
                <Text style={styles.progressText}>
                  {reviewedCount}/{CHILDHOOD_VACCINES_0_TO_3.length} Studied
                </Text>
              </View>
            </View>

            <Text style={styles.heroTitle}>Required Vaccines & Diseases Overcome</Text>
            <Text style={styles.heroSub}>
              Step through every newborn, infant, and toddler age milestone from Birth to 3 Years to
              understand why each shot matters and which diseases it protects against.
            </Text>

            {/* Milestone Selector Rail matching DoseOverview */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.rail}
              contentContainerStyle={styles.railContent}
            >
              {VACCINE_AGE_MILESTONES.map((m) => {
                const selected = m.key === milestoneKey;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setMilestoneKey(m.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.railPill, selected && styles.railPillActive]}
                  >
                    <Text style={[styles.railText, selected && styles.railTextActive]}>
                      {m.shortLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {scidFlagBabyName ? (
            <View style={styles.scidBanner}>
              <AlertTriangle size={18} color={COLORS.warningText} />
              <View style={styles.scidBannerBody}>
                <Text style={styles.scidBannerTitle}>
                  SCID Preliminary Flag — Hold Live Vaccines (BCG, Rotavirus, OPV)
                </Text>
                <Text style={styles.scidBannerText}>
                  Preliminary screening flag for {scidFlagBabyName} (not a final diagnosis). Hold
                  live vaccines until Pediatric Immunology confirms lymphocyte flow cytometry.
                </Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate('NewbornScreening')}
                  accessibilityRole="button"
                  style={styles.scidBannerBtn}
                >
                  <Text style={styles.scidBannerBtnText}>Open Newborn Screening</Text>
                  <ArrowRight size={13} color={COLORS.warningText} />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search disease or vaccine (Polio, Measles, TB, Rotavirus...)"
            style={styles.search}
          />

          {/* Quick Disease Lookup Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.diseaseQuickRow}
          >
            {[
              'Tuberculosis',
              'Hepatitis B',
              'Polio',
              'Whooping Cough',
              'Rotavirus',
              'Pneumonia',
              'Measles',
              'Chickenpox',
              'Hepatitis A',
            ].map((disease) => {
              const active = query.trim().toLowerCase() === disease.toLowerCase();
              return (
                <TouchableOpacity
                  key={disease}
                  onPress={() => setQuery(active ? '' : disease)}
                  accessibilityRole="button"
                  style={[styles.quickChip, active && styles.quickChipActive]}
                >
                  <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                    {disease}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.noteBanner}>
            <Info size={15} color={COLORS.primary} />
            <Text style={styles.noteText}>
              Educational curriculum guide covering birth–3 years milestones. Brand names and exact
              combination shots depend on your pediatrician and national schedule.
            </Text>
          </View>

          {vaccines.length === 0 ? (
            <EmptyState
              icon={<Syringe size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No matching vaccine milestone"
              message="Try clearing your search or selecting All 0–3y."
              actionTitle="Show All Milestones"
              onAction={() => {
                setMilestoneKey('all');
                setQuery('');
              }}
            />
          ) : (
            <View style={styles.list}>
              {vaccines.map((vac) => {
                const studied = Boolean(reviewedIds[vac.id]);
                const isLiveHeld =
                  Boolean(scidFlagBabyName) &&
                  /\b(bcg|rotavirus|opv)\b/i.test(vac.vaccineName || '');
                return (
                  <View
                    key={vac.id}
                    style={[
                      styles.card,
                      isLiveHeld && styles.cardScidHold,
                      depthEnabled && LAYER_STYLES.card,
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={[styles.iconWell, depthEnabled && LAYER_STYLES.tileMint]}>
                        <Syringe size={18} color={COLORS.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.vacTitle}>{vac.vaccineName}</Text>
                        <Text style={styles.vacDose}>{vac.doseLabel}</Text>
                      </View>
                      <StatusBadge label={vac.ageLabel} tone="info" />
                    </View>

                    {isLiveHeld ? (
                      <View style={styles.liveHoldBadge}>
                        <AlertTriangle size={13} color={COLORS.warningText} />
                        <Text style={styles.liveHoldBadgeText}>Hold pending SCID check</Text>
                      </View>
                    ) : null}

                    {/* Specific Diseases Overcome */}
                    <View style={styles.diseaseBox}>
                      <View style={styles.inlineLabel}>
                        <ShieldCheck size={14} color={COLORS.primary} />
                        <Text style={styles.diseaseLabel}>Diseases Prevented / Overcome</Text>
                      </View>
                      <View style={styles.diseaseTags}>
                        {vac.diseasesPrevented.map((d) => (
                          <View key={d} style={styles.diseasePill}>
                            <Text style={styles.diseasePillText}>{d}</Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    <View style={styles.block}>
                      <Text style={styles.blockLabel}>Why this vaccine is required ({vac.route})</Text>
                      <Text style={styles.blockText}>{vac.whyRequired}</Text>
                    </View>

                    <View style={styles.mildBox}>
                      <Text style={styles.mildLabel}>Normal mild responses vs doctor review</Text>
                      <Text style={styles.mildText}>
                        • Typical: {vac.typicalMildReactions}{'\n'}
                        • Ask doctor if: {vac.whenToConsultDoctor}
                      </Text>
                    </View>

                    <View style={styles.footerRow}>
                      <TouchableOpacity
                        onPress={() => toggleReviewed(vac.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: studied }}
                        style={[
                          styles.studyBtn,
                          studied && styles.studyBtnActive,
                        ]}
                      >
                        <Check
                          size={14}
                          color={studied ? COLORS.textInverse : COLORS.primary}
                        />
                        <Text style={[styles.studyBtnText, studied && styles.studyBtnTextActive]}>
                          {studied ? 'Studied' : 'Mark Studied'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => bookVaccineVisit(vac.recommendedSpecialty)}
                        accessibilityRole="button"
                        style={[styles.bookBtn, depthEnabled && LAYER_STYLES.btnSoftMint]}
                      >
                        <Stethoscope size={14} color={COLORS.primary} />
                        <Text style={styles.bookBtnText}>Consult Pediatrician</Text>
                        <ArrowRight size={13} color={COLORS.primary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl },
    inner: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: SPACING.md },
    heroCard: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: 22,
      padding: SPACING.xl,
      overflow: 'hidden',
      position: 'relative',
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 6,
    },
    heroEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
    heroEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, color: COLORS.tealOnDark },
    progressPill: {
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    progressText: { fontSize: 11, fontWeight: '700', color: COLORS.textOnDark },
    heroTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textOnDark },
    heroSub: { fontSize: 13.5, lineHeight: 19, color: COLORS.textMutedOnDark, marginTop: 6 },
    rail: {
      marginTop: SPACING.md,
      backgroundColor: COLORS.navyDark,
      borderRadius: RADIUS.md,
      padding: 4,
    },
    railContent: { gap: 4, flexDirection: 'row' },
    railPill: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: RADIUS.sm,
      minHeight: 34,
      justifyContent: 'center',
    },
    railPillActive: {
      backgroundColor: COLORS.selectedTime,
      borderBottomWidth: 2,
      borderBottomColor: COLORS.selectedRim,
    },
    railText: { fontSize: 12, fontWeight: '700', color: COLORS.textMutedOnDark },
    railTextActive: { color: COLORS.navyDark },
    search: { marginBottom: 0 },
    diseaseQuickRow: { gap: 7, paddingVertical: 2 },
    quickChip: {
      backgroundColor: COLORS.surface,
      borderColor: COLORS.border,
      borderWidth: 1,
      borderRadius: RADIUS.full,
      paddingHorizontal: 11,
      paddingVertical: 6,
    },
    quickChipActive: { backgroundColor: COLORS.primaryFill, borderColor: COLORS.primary },
    quickChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
    quickChipTextActive: { color: COLORS.textInverse },
    noteBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
    },
    noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: COLORS.textPrimary },
    scidBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      padding: SPACING.md,
    },
    scidBannerBody: { flex: 1, gap: 4 },
    scidBannerTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.warningText },
    scidBannerText: { fontSize: 12.5, lineHeight: 18, color: COLORS.textPrimary },
    scidBannerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      marginTop: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
    },
    scidBannerBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.warningText },
    cardScidHold: {
      borderColor: COLORS.warningBorder,
      borderWidth: 1.5,
    },
    liveHoldBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      backgroundColor: COLORS.warningBg,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      borderRadius: RADIUS.full,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    liveHoldBadgeText: { fontSize: 11.5, fontWeight: '700', color: COLORS.warningText },
    list: { gap: SPACING.md },
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.lg,
      gap: SPACING.sm + 2,
      ...SHADOWS.card,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md },
    iconWell: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vacTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
    vacDose: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginTop: 2 },
    diseaseBox: {
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
      gap: 8,
    },
    inlineLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    diseaseLabel: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    diseaseTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    diseasePill: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    diseasePillText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textPrimary },
    block: { gap: 3 },
    blockLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.textPrimary },
    blockText: { fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
    mildBox: {
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      gap: 3,
    },
    mildLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
    mildText: { fontSize: 12.5, lineHeight: 18, color: COLORS.textSecondary },
    footerRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 2,
    },
    studyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 9,
      minHeight: 40,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.primary,
    },
    studyBtnActive: {
      backgroundColor: COLORS.primaryFill,
      borderColor: COLORS.primary,
    },
    studyBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
    studyBtnTextActive: { color: COLORS.textInverse },
    bookBtn: {
      flex: 1,
      minWidth: 170,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      minHeight: 40,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    bookBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
  }),
);
