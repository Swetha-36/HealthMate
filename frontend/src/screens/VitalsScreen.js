import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Activity, Plus, Sparkles, Trash2 } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { isFemaleGender } from '../utils/pregnancyEngine';
import {
  VITAL_METRICS,
  VITAL_METRIC_MAP,
  VITALS_CLINICAL_DISCLAIMER,
  formatVitalValue,
} from '../utils/vitalsEngine';
import { buildDemoVitalReadings, vitalsService } from '../services/vitalsService';
import AppHeader from '../components/common/AppHeader';
import CareSurface from '../components/common/CareSurface';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import SecondaryButton from '../components/common/SecondaryButton';
import VitalTrendChart from '../components/vitals/VitalTrendChart';
import LogVitalModal from '../components/vitals/LogVitalModal';

export default function VitalsScreen({ navigation, route }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const { profile, pregnancyProfile, vitalsSnapshot, refreshVitals } = useAppData();

  const [selectedMetric, setSelectedMetric] = useState(route?.params?.metricType || 'BP');
  const [handledRequest, setHandledRequest] = useState(null);
  if (route?.params && route.params !== handledRequest) {
    setHandledRequest(route.params);
    if (route.params.metricType) setSelectedMetric(route.params.metricType);
  }
  const [rangeDays, setRangeDays] = useState(30);
  const [referenceNow, setReferenceNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const isPregnant =
    isFemaleGender(profile?.gender) && Boolean(pregnancyProfile?.isActive);

  const readings = useMemo(() => vitalsSnapshot?.readings || [], [vitalsSnapshot]);
  const latestByMetric = vitalsSnapshot?.latestByMetric || {};
  const weightDelta = vitalsSnapshot?.summary?.weightDeltaKg;

  const filteredReadings = useMemo(() => {
    const cutoff = referenceNow - rangeDays * 86400000;
    return readings.filter(
      (r) => r.metricType === selectedMetric && new Date(r.recordedAt).getTime() >= cutoff
    );
  }, [readings, selectedMetric, rangeDays, referenceNow]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshVitals({ days: 30 });
    setReferenceNow(Date.now());
    setRefreshing(false);
  };

  const handleSaveVital = async (payload) => {
    setSaving(true);
    try {
      const res = await vitalsService.logVital(payload);
      await refreshVitals({ days: 30 });
      setReferenceNow(Date.now());
      setModalVisible(false);
      setSelectedMetric(payload.metricType);
      const alertLevel = res?.alert?.statusLevel;
      const alertMsg = res?.alert?.alertMessage;
      showToast({
        type: alertLevel === 'RED' ? 'danger' : alertLevel === 'AMBER' ? 'warning' : 'success',
        title: `${VITAL_METRIC_MAP[payload.metricType].label} saved (${res?.alert?.statusLabel || 'Logged'})`,
        message: alertMsg || `${formatVitalValue(res?.reading)} ${res?.reading?.unit || ''}`,
        durationMs: alertLevel === 'RED' ? 4800 : 2800,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Could not save reading',
        message: err.message || 'Check your entries and try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await vitalsService.deleteVital(target.id);
      await refreshVitals({ days: 30 });
      showToast({
        type: 'info',
        title: 'Reading deleted',
        message: `${VITAL_METRIC_MAP[target.metricType]?.shortLabel || 'Vital'} reading removed.`,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Delete failed',
        message: err.message || 'Could not remove reading.',
      });
    }
  };

  const handleSeedDemoVitals = async () => {
    setSeeding(true);
    try {
      const samples = buildDemoVitalReadings();
      for (const sample of samples.slice().reverse()) {
        await vitalsService.logVital({
          metricType: sample.metricType,
          valuePrimary: sample.valuePrimary,
          valueSecondary: sample.valueSecondary,
          context: sample.context,
          notes: sample.notes,
          recordedAt: sample.recordedAt,
          isPregnant,
        });
      }
      await refreshVitals({ days: 30 });
      setReferenceNow(Date.now());
      showToast({
        type: 'success',
        title: 'Sample vitals loaded',
        message: '13 demo readings added across the past 14 days.',
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Could not load demo vitals',
        message: err.message || 'Try logging a vital manually.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const dotColorOnDark = (level) => {
    if (level === 'RED') return COLORS.pinkOnDark;
    if (level === 'AMBER') return COLORS.warning;
    if (level === 'GREEN') return COLORS.tealProgress;
    return COLORS.tealOnDark;
  };

  const badgeTone = (level) => {
    if (level === 'RED') return { bg: COLORS.dangerBg, text: COLORS.danger };
    if (level === 'AMBER') return { bg: COLORS.warningBg, text: COLORS.warningText };
    if (level === 'GREEN') return { bg: COLORS.primaryLight, text: COLORS.successText };
    return { bg: COLORS.infoBg, text: COLORS.infoText };
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Biomarker Tracking"
        title="Vitals & Trends"
        subtitle="BP, glucose, pulse, weight & oxygen"
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => setModalVisible(true)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Log new vital reading"
            style={[styles.addBtn, depthEnabled && LAYER_STYLES.btnPrimary]}
          >
            <Plus size={16} color={COLORS.textInverse} />
            <Text style={styles.addBtnText}>Log</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        <View style={styles.maxWrap}>
          {/* Navy Hero Summary Strip */}
          <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
            <CareSurface variant="home" radius={RADIUS.lg} />
            <View style={styles.heroHeader}>
              <View style={styles.heroBadge}>
                <Activity size={14} color={COLORS.tealProgress} />
                <Text style={styles.heroBadgeText}>LATEST SNAPSHOT</Text>
              </View>
              {weightDelta !== null && weightDelta !== undefined ? (
                <Text style={styles.heroDelta}>
                  Weight {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                </Text>
              ) : null}
            </View>

            <View style={styles.heroGrid}>
              {VITAL_METRICS.map((m) => {
                const latest = latestByMetric[m.key];
                const isSelected = selectedMetric === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setSelectedMetric(m.key)}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                    style={[styles.heroTile, isSelected && styles.heroTileActive]}
                  >
                    <View style={styles.heroTileTop}>
                      <Text style={styles.heroTileLabel}>{m.shortLabel}</Text>
                      {latest ? (
                        <View
                          style={[
                            styles.heroDot,
                            { backgroundColor: dotColorOnDark(latest.statusLevel) },
                          ]}
                        />
                      ) : null}
                    </View>
                    <Text style={styles.heroTileValue}>{formatVitalValue(latest)}</Text>
                    <Text style={styles.heroTileUnit}>{m.unit}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {readings.length === 0 ? (
            <View style={[styles.seedCard, depthEnabled && LAYER_STYLES.card]}>
              <Text style={TYPOGRAPHY.h3}>No vitals recorded yet</Text>
              <Text style={styles.seedSub}>
                Log your first blood pressure or glucose reading, or populate 14-day demo readings for preview.
              </Text>
              <SecondaryButton
                title="Load 14-Day Sample Vitals"
                size="sm"
                loading={seeding}
                icon={<Sparkles size={15} color={COLORS.primary} />}
                onPress={handleSeedDemoVitals}
              />
            </View>
          ) : null}

          {/* Metric Filter Pills + Range Toggle */}
          <View style={styles.filterRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.metricPills}
            >
              {VITAL_METRICS.map((m) => {
                const active = selectedMetric === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setSelectedMetric(m.key)}
                    accessibilityRole="button"
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.rangeWrap}>
              {[7, 30].map((d) => {
                const active = rangeDays === d;
                return (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setRangeDays(d)}
                    accessibilityRole="button"
                    style={[styles.rangeChip, active && styles.rangeChipActive]}
                  >
                    <Text style={[styles.rangeText, active && styles.rangeTextActive]}>{d}D</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <VitalTrendChart metricType={selectedMetric} readings={filteredReadings} days={rangeDays} />

          {/* Recent Readings History */}
          <Text style={styles.sectionTitle}>
            Recent {VITAL_METRIC_MAP[selectedMetric].label} Readings ({filteredReadings.length})
          </Text>
          {filteredReadings.length === 0 ? (
            <View style={[styles.emptyCard, depthEnabled && LAYER_STYLES.card]}>
              <Text style={styles.emptyText}>No entries for this filter window.</Text>
            </View>
          ) : (
            <View style={[styles.listCard, depthEnabled && LAYER_STYLES.card]}>
              {filteredReadings.map((r, idx) => {
                const tone = badgeTone(r.statusLevel);
                return (
                  <View
                    key={r.id}
                    style={[
                      styles.historyRow,
                      idx < filteredReadings.length - 1 && styles.historyBorder,
                    ]}
                  >
                    <View style={styles.historyCopy}>
                      <View style={styles.historyTop}>
                        <Text style={styles.historyVal}>
                          {formatVitalValue(r)} {r.unit}
                        </Text>
                        <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
                          <Text style={[styles.statusText, { color: tone.text }]}>
                            {r.statusLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.historyMeta}>
                        {new Date(r.recordedAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                        {r.context ? ` • ${r.context}` : ''}
                      </Text>
                      {r.notes ? <Text style={styles.historyNotes}>{r.notes}</Text> : null}
                      {r.pregnancyWarning ? (
                        <Text style={styles.pregAlert}>{r.pregnancyWarning}</Text>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      onPress={() => setDeleteTarget(r)}
                      style={styles.delBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${r.metricType} reading`}
                    >
                      <Trash2 size={16} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          <Text style={styles.disclaimer}>{VITALS_CLINICAL_DISCLAIMER}</Text>
        </View>
      </ScrollView>

      <LogVitalModal
        visible={modalVisible}
        initialMetric={selectedMetric}
        isPregnant={isPregnant}
        saving={saving}
        onClose={() => setModalVisible(false)}
        onSave={handleSaveVital}
      />

      <ConfirmationDialog
        visible={Boolean(deleteTarget)}
        title="Delete Vital Reading?"
        message="This will permanently remove the selected reading from your history."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    container: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    scrollContent: {
      padding: SPACING.lg,
      paddingBottom: SPACING.xxxl + 24,
    },
    maxWrap: {
      width: '100%',
      maxWidth: 880,
      alignSelf: 'center',
    },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primaryFill,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      minHeight: 38,
    },
    addBtnText: {
      color: COLORS.textInverse,
      fontSize: 13,
      fontWeight: '700',
    },
    heroCard: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      marginBottom: SPACING.lg,
      overflow: 'hidden',
      position: 'relative',
    },
    heroHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    heroBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: COLORS.tealOnDark,
    },
    heroDelta: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.tealOnDark,
      fontVariant: ['tabular-nums'],
    },
    heroGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    heroTile: {
      flexGrow: 1,
      flexBasis: '30%',
      minWidth: 96,
      backgroundColor: 'rgba(255,255,255,0.08)',
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.12)',
      padding: SPACING.sm + 2,
    },
    heroTileActive: {
      backgroundColor: 'rgba(85,226,200,0.16)',
      borderColor: COLORS.tealProgress,
    },
    heroTileTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroTileLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.textMutedOnDark,
    },
    heroDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    heroTileValue: {
      fontSize: 18,
      fontWeight: '800',
      color: COLORS.textOnDark,
      marginTop: 4,
      fontVariant: ['tabular-nums'],
    },
    heroTileUnit: {
      fontSize: 10.5,
      color: COLORS.textMutedOnDark,
      marginTop: 1,
    },
    seedCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.lg,
      marginBottom: SPACING.lg,
      gap: SPACING.sm,
    },
    seedSub: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginBottom: 4,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    metricPills: {
      gap: 6,
      paddingRight: 4,
    },
    pill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    pillActive: {
      backgroundColor: COLORS.primaryFill,
      borderColor: COLORS.primaryFill,
    },
    pillText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    pillTextActive: {
      color: COLORS.textInverse,
    },
    rangeWrap: {
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 2,
    },
    rangeChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    rangeChipActive: {
      backgroundColor: COLORS.navyPrimary,
    },
    rangeText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.textSecondary,
    },
    rangeTextActive: {
      color: COLORS.textOnDark,
    },
    sectionTitle: {
      ...TYPOGRAPHY.overline,
      marginBottom: SPACING.sm,
      marginLeft: 4,
    },
    listCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      marginBottom: SPACING.lg,
    },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      padding: SPACING.md + 2,
      gap: SPACING.sm,
    },
    historyBorder: {
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    historyCopy: {
      flex: 1,
      minWidth: 0,
    },
    historyTop: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    historyVal: {
      ...TYPOGRAPHY.bodyMedium,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    statusText: {
      fontSize: 10.5,
      fontWeight: '700',
    },
    historyMeta: {
      ...TYPOGRAPHY.caption,
      marginTop: 3,
    },
    historyNotes: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginTop: 3,
    },
    pregAlert: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.danger,
      marginTop: 4,
      lineHeight: 16,
    },
    delBtn: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.sm,
      backgroundColor: COLORS.dangerBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      marginBottom: SPACING.lg,
      alignItems: 'center',
    },
    emptyText: {
      ...TYPOGRAPHY.caption,
    },
    disclaimer: {
      ...TYPOGRAPHY.caption,
      textAlign: 'center',
      marginTop: SPACING.xs,
    },
  })
);
