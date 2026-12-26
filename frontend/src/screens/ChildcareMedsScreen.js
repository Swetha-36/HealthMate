import React, { useMemo, useState } from 'react';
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
  CheckCircle2,
  Pill,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react-native';
import {
  CHILDCARE_OTC_CATEGORIES,
  CHILDCARE_OTC_MEDICATIONS,
  filterPediatricOtcMeds,
} from '../constants/childcareData';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import AppHeader from '../components/common/AppHeader';
import CareSurface from '../components/common/CareSurface';
import SearchBar from '../components/common/SearchBar';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';

export default function ChildcareMedsScreen({ navigation }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { setChildcareMode } = useAppData();

  const [category, setCategory] = useState('All OTC');
  const [query, setQuery] = useState('');

  const items = useMemo(
    () => filterPediatricOtcMeds(CHILDCARE_OTC_MEDICATIONS, { category, query }),
    [category, query],
  );

  const openSpecialist = (specialization) => {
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
        title="Emergency Kid Meds (No Rx)"
        subtitle="Safe over-the-counter options (0–14 years)"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          {/* Signature Navy Hero Summary */}
          <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
            <CareSurface variant="childcare-meds" radius={22} />
            <View style={styles.heroEyebrowRow}>
              <Baby size={14} color={COLORS.tealProgress} />
              <Text style={styles.heroEyebrow}>OVER-THE-COUNTER FIRST-AID GUIDE • AGES 0–14Y</Text>
            </View>
            <Text style={styles.heroTitle}>Emergency Relief Without a Prescription</Text>
            <Text style={styles.heroSub}>
              Trusted home first-aid and fever/hydration relief parents can obtain OTC. Always check
              weight-based dosing on the label or with your pediatrician before giving medicine.
            </Text>
          </View>

          {/* Critical Pediatric Safety Callout */}
          <View style={[styles.safetyCard, depthEnabled && LAYER_STYLES.cardSubtle]}>
            <View style={styles.safetyHeader}>
              <ShieldAlert size={18} color={COLORS.danger} />
              <Text style={styles.safetyTitle}>Essential Child Medication Safety Rules</Text>
            </View>
            <Text style={styles.safetyText}>
              • Never give aspirin to anyone under 18 (Reye’s syndrome risk) or honey to babies under
              12 months.{'\n'}
              • Infants under 3 months with fever ≥ 38.0°C (100.4°F), trouble breathing, or extreme
              sleepiness need immediate Emergency ER care before any OTC medicine.{'\n'}
              • Avoid multi-symptom OTC cough/cold syrups in children under 4–6 years.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('EmergencySos')}
              style={styles.sosLink}
              accessibilityRole="button"
            >
              <Text style={styles.sosLinkText}>Open Emergency SOS</Text>
              <ArrowRight size={13} color={COLORS.danger} />
            </TouchableOpacity>
          </View>

          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search fever, ORS, saline, eczema, allergy..."
            style={styles.search}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {CHILDCARE_OTC_CATEGORIES.map((cat) => {
              const active = cat === category;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setCategory(cat)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.catChip,
                    active ? styles.catChipActive : styles.catChipDefault,
                    depthEnabled && (active ? LAYER_STYLES.btnPrimary : LAYER_STYLES.cardSubtle),
                  ]}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {items.length === 0 ? (
            <EmptyState
              icon={<Pill size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No matching OTC items"
              message="Try clearing your search or selecting All OTC."
              actionTitle="Reset Filters"
              onAction={() => {
                setCategory('All OTC');
                setQuery('');
              }}
            />
          ) : (
            <View style={styles.list}>
              {items.map((item) => (
                <View key={item.id} style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                  <View style={styles.cardTop}>
                    <View style={[styles.iconWell, depthEnabled && LAYER_STYLES.tileMint]}>
                      <Pill size={18} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.medName}>{item.name}</Text>
                      <View style={styles.badgeRow}>
                        <StatusBadge label="No Prescription Needed" tone="success" showDot />
                        <StatusBadge label={item.category} tone="info" />
                      </View>
                    </View>
                  </View>

                  <View style={styles.ageBox}>
                    <Text style={styles.ageLabel}>Allowed Age Window</Text>
                    <Text style={styles.ageValue}>{item.ageRule}</Text>
                  </View>

                  <View style={styles.block}>
                    <Text style={styles.blockHeading}>When it helps</Text>
                    <Text style={styles.blockBody}>{item.treats}</Text>
                  </View>

                  <View style={styles.block}>
                    <View style={styles.inlineLabel}>
                      <CheckCircle2 size={14} color={COLORS.primary} />
                      <Text style={styles.blockHeadingMint}>Safe Parent Checklist</Text>
                    </View>
                    <Text style={styles.blockBody}>{item.safeParentSteps}</Text>
                  </View>

                  <View style={styles.warnBox}>
                    <View style={styles.inlineLabel}>
                      <AlertTriangle size={14} color={COLORS.warningText} />
                      <Text style={styles.warnHeading}>Avoid / Caution</Text>
                    </View>
                    <Text style={styles.warnBody}>{item.avoidWhen}</Text>
                  </View>

                  <View style={styles.redFlagBox}>
                    <Text style={styles.redFlagLabel}>Call Pediatrician / ER if:</Text>
                    <Text style={styles.redFlagBody}>{item.redFlagsToDoctor}</Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => openSpecialist(item.recommendedSpecialty)}
                    accessibilityRole="button"
                    style={[styles.doctorLinkBtn, depthEnabled && LAYER_STYLES.btnSoftMint]}
                  >
                    <Stethoscope size={15} color={COLORS.primary} />
                    <Text style={styles.doctorLinkText}>
                      Consult {item.recommendedSpecialty}
                    </Text>
                    <ArrowRight size={14} color={COLORS.primary} />
                  </TouchableOpacity>
                </View>
              ))}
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
    heroEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
    heroEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, color: COLORS.tealOnDark },
    heroTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textOnDark },
    heroSub: { fontSize: 13.5, lineHeight: 19, color: COLORS.textMutedOnDark, marginTop: 6 },
    safetyCard: {
      backgroundColor: COLORS.dangerBg,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      padding: SPACING.lg,
      gap: 6,
    },
    safetyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    safetyTitle: { fontSize: 14, fontWeight: '700', color: COLORS.danger },
    safetyText: { fontSize: 12.5, lineHeight: 18, color: COLORS.textPrimary },
    sosLink: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 4,
    },
    sosLinkText: { fontSize: 12.5, fontWeight: '700', color: COLORS.danger },
    search: { marginBottom: 0 },
    chipsScroll: { gap: 8, paddingVertical: 2 },
    catChip: {
      minHeight: 38,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      justifyContent: 'center',
    },
    catChipDefault: { backgroundColor: COLORS.surface, borderColor: COLORS.border },
    catChipActive: { backgroundColor: COLORS.primaryFill, borderColor: COLORS.primary },
    catChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
    catChipTextActive: { color: COLORS.textInverse },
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
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md },
    iconWell: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    medName: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    ageBox: {
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    ageLabel: { fontSize: 11, fontWeight: '700', color: COLORS.primary, textTransform: 'uppercase' },
    ageValue: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginTop: 2 },
    block: { gap: 3 },
    inlineLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    blockHeading: { fontSize: 12.5, fontWeight: '700', color: COLORS.textPrimary },
    blockHeadingMint: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
    blockBody: { fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
    warnBox: {
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      padding: SPACING.md,
      gap: 3,
    },
    warnHeading: { fontSize: 12.5, fontWeight: '700', color: COLORS.warningText },
    warnBody: { fontSize: 12.5, lineHeight: 18, color: COLORS.textPrimary },
    redFlagBox: {
      backgroundColor: COLORS.dangerBg,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 2,
    },
    redFlagLabel: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
    redFlagBody: { fontSize: 12.5, lineHeight: 18, color: COLORS.textPrimary },
    doctorLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primaryLight,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingVertical: 10,
      minHeight: 42,
      marginTop: 2,
    },
    doctorLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  }),
);
