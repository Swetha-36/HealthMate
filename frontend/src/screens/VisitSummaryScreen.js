import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import {
  AlertTriangle,
  Baby,
  Download,
  Droplet,
  Phone,
  Pill,
  Share2,
  ShieldCheck,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { medicineService } from '../services/medicineService';
import { isFemaleGender } from '../utils/pregnancyEngine';
import { VITAL_METRICS, formatVitalValue } from '../utils/vitalsEngine';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import CareSurface from '../components/common/CareSurface';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';

function parsePills(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .split(/[;,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function VisitSummaryScreen({ navigation }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const { profile, medicines, vitalsSnapshot, pregnancyProfile } = useAppData();

  const viewShotRef = useRef(null);
  const [adherencePct, setAdherencePct] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [generatedLabel] = useState(() =>
    new Date().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  );

  useEffect(() => {
    let active = true;
    medicineService
      .getAdherenceReport('weekly')
      .then((rep) => {
        if (active) setAdherencePct(rep?.summary?.adherencePercentage ?? 0);
      })
      .catch(() => {
        if (active) setAdherencePct(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeMedicines = (medicines || []).filter((m) => m.status === 'Active');
  const allergyList = parsePills(profile?.allergies);
  const conditionList = parsePills(profile?.conditions);
  const latestByMetric = vitalsSnapshot?.latestByMetric || {};
  const showPregnancy =
    isFemaleGender(profile?.gender) && Boolean(pregnancyProfile?.isActive);

  const captureBriefUri = async () => {
    if (!viewShotRef.current?.capture) {
      throw new Error('Summary capture is unavailable on this screen.');
    }
    return viewShotRef.current.capture();
  };

  const handleShare = async () => {
    setBusyAction('share');
    try {
      if (Platform.OS === 'web') {
        const uri = await captureBriefUri().catch(() => null);
        if (uri && typeof document !== 'undefined') {
          const link = document.createElement('a');
          link.href = uri;
          link.download = 'MediConnect-Visit-Brief.png';
          link.click();
          showToast({
            type: 'success',
            title: 'Visit Brief exported',
            message: 'Downloaded MediConnect-Visit-Brief.png for sharing.',
          });
        } else {
          showToast({
            type: 'info',
            title: 'Ready to share',
            message: 'Use your browser print or screenshot tool on web.',
          });
        }
        return;
      }
      const uri = await captureBriefUri();
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        showToast({
          type: 'warning',
          title: 'Sharing unavailable',
          message: 'Native share sheet is not available on this device.',
        });
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share MediConnect Doctor Visit Brief',
      });
      showToast({
        type: 'success',
        title: 'Visit Brief shared',
        message: 'Clinical summary image exported.',
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Export failed',
        message: err.message || 'Could not export Visit Brief.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveImage = async () => {
    setBusyAction('save');
    try {
      if (Platform.OS === 'web') {
        await handleShare();
        return;
      }
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        showToast({
          type: 'warning',
          title: 'Photo permission required',
          message: 'Allow media access to save the Visit Brief to your gallery.',
        });
        return;
      }
      const uri = await captureBriefUri();
      await MediaLibrary.Asset.create(uri);
      showToast({
        type: 'success',
        title: 'Saved to Photos',
        message: 'MediConnect Visit Brief saved to your gallery.',
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Save failed',
        message: err.message || 'Could not save image.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const dotColor = (level) => {
    if (level === 'RED') return COLORS.danger;
    if (level === 'AMBER') return COLORS.warning;
    if (level === 'GREEN') return COLORS.primary;
    return COLORS.info;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Shareable Summary"
        title="Doctor Visit Brief"
        subtitle="One-tap clinical snapshot"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.maxWrap}>
          <ViewShot
            ref={viewShotRef}
            options={{
              format: 'png',
              quality: 1,
              result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
            }}
            style={styles.sheetOuter}
          >
            <View style={[styles.sheet, depthEnabled && LAYER_STYLES.card]}>
              {/* Executive Navy Header */}
              <View style={styles.navyHeader}>
                <CareSurface variant="profile" radius={RADIUS.lg} />
                <View style={styles.brandRow}>
                  <View style={styles.brandPill}>
                    <ShieldCheck size={13} color={COLORS.tealProgress} />
                    <Text style={styles.brandText}>MEDICONNECT CLINICAL VISIT BRIEF</Text>
                  </View>
                  <Text style={styles.timestamp}>{generatedLabel}</Text>
                </View>

                <View style={styles.patientRow}>
                  <View style={styles.patientMeta}>
                    <Text style={styles.patientName}>
                      {profile?.fullName || 'Patient'}
                    </Text>
                    <Text style={styles.patientDemog}>
                      {profile?.age !== null && profile?.age !== undefined
                        ? `${profile.age} yrs`
                        : 'Age N/A'}{' '}
                      • {profile?.gender || 'Gender N/A'}
                    </Text>
                  </View>
                  <View style={styles.bloodBadge}>
                    <Droplet size={13} color={COLORS.danger} />
                    <Text style={styles.bloodText}>{profile?.bloodGroup || 'N/A'}</Text>
                  </View>
                </View>
              </View>

              {/* Section 1: Allergies & Conditions */}
              <View style={styles.section}>
                <View style={styles.secHeader}>
                  <AlertTriangle size={15} color={COLORS.danger} />
                  <Text style={styles.secTitle}>Allergies & Conditions</Text>
                </View>
                <View style={styles.pillsWrap}>
                  {allergyList.length > 0 ? (
                    allergyList.map((a) => (
                      <View key={`allergy_${a}`} style={styles.allergyPill}>
                        <Text style={styles.allergyPillText}>Allergy: {a}</Text>
                      </View>
                    ))
                  ) : (
                    <View style={styles.neutralPill}>
                      <Text style={styles.neutralPillText}>No known allergies recorded</Text>
                    </View>
                  )}
                  {conditionList.map((c) => (
                    <View key={`cond_${c}`} style={styles.condPill}>
                      <Text style={styles.condPillText}>{c}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={styles.divider} />

              {/* Section 2: Active Medications & 7-Day Adherence */}
              <View style={styles.section}>
                <View style={styles.secHeaderBetween}>
                  <View style={styles.secHeader}>
                    <Pill size={15} color={COLORS.primary} />
                    <Text style={styles.secTitle}>
                      Active Medications ({activeMedicines.length})
                    </Text>
                  </View>
                  {adherencePct !== null ? (
                    <View style={styles.adherencePill}>
                      <Text style={styles.adherenceText}>7D Adherence {adherencePct}%</Text>
                    </View>
                  ) : null}
                </View>

                {activeMedicines.length === 0 ? (
                  <Text style={styles.emptyText}>No active medications scheduled.</Text>
                ) : (
                  <View style={styles.medList}>
                    {activeMedicines.map((med) => (
                      <View key={med.id} style={styles.medRow}>
                        <View style={styles.medCopy}>
                          <Text style={styles.medName}>{med.name}</Text>
                          <Text style={styles.medMeta}>
                            {med.dosage}
                            {med.foodInstruction ? ` • ${med.foodInstruction}` : ''}
                          </Text>
                        </View>
                        <Text style={styles.medTimes}>
                          {(med.timings || []).map((t) => formatTime12h(t)).join(', ')}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.divider} />

              {/* Section 3: Latest Vitals Snapshot */}
              <View style={styles.section}>
                <Text style={styles.secTitleStandalone}>Latest Vitals Snapshot</Text>
                <View style={styles.vitalsGrid}>
                  {VITAL_METRICS.map((m) => {
                    const reading = latestByMetric[m.key];
                    return (
                      <View key={m.key} style={styles.vitalTile}>
                        <View style={styles.vitalTop}>
                          <Text style={styles.vitalLabel}>{m.shortLabel}</Text>
                          {reading ? (
                            <View
                              style={[
                                styles.vitalDot,
                                { backgroundColor: dotColor(reading.statusLevel) },
                              ]}
                            />
                          ) : null}
                        </View>
                        <Text style={styles.vitalVal}>
                          {formatVitalValue(reading)}{' '}
                          <Text style={styles.vitalUnit}>{reading ? m.unit : ''}</Text>
                        </Text>
                        <Text style={styles.vitalDate}>
                          {reading
                            ? new Date(reading.recordedAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                              })
                            : 'Not logged'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Section 4: Conditional Maternity Summary */}
              {showPregnancy ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.section}>
                    <View style={styles.secHeader}>
                      <Baby size={15} color={COLORS.primary} />
                      <Text style={styles.secTitle}>Maternity Summary</Text>
                    </View>
                    <View style={styles.maternityBox}>
                      <Text style={styles.maternityMain}>
                        Week {pregnancyProfile.currentWeek} • {pregnancyProfile.trimesterLabel}
                      </Text>
                      <Text style={styles.maternitySub}>
                        EDD: {pregnancyProfile.eddDate ? formatDisplayDate(pregnancyProfile.eddDate) : 'Not set'} • Rh Status: {pregnancyProfile.rhStatus || 'Not sure'}
                        {pregnancyProfile.isHighRisk ? ' • High-Risk Follow-Up' : ''}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}

              <View style={styles.divider} />

              {/* Footer: Emergency Contact + Disclaimer */}
              <View style={styles.footer}>
                <View style={styles.emgRow}>
                  <Phone size={14} color={COLORS.danger} />
                  <Text style={styles.emgText}>
                    Emergency Contact:{' '}
                    {profile?.emergencyContactName
                      ? `${profile.emergencyContactName}${profile.emergencyContactRelation ? ` (${profile.emergencyContactRelation})` : ''} • ${profile.emergencyContactPhone || ''}`
                      : 'Not set'}
                  </Text>
                </View>
                <Text style={styles.disclaimer}>
                  Patient-maintained summary from MediConnect — verify against official clinical records.
                </Text>
              </View>
            </View>
          </ViewShot>

          <View style={styles.actionsRow}>
            <PrimaryButton
              title="Share Brief"
              loading={busyAction === 'share'}
              disabled={busyAction === 'save'}
              icon={<Share2 size={16} color={COLORS.textInverse} />}
              onPress={handleShare}
              style={styles.actionBtn}
            />
            <SecondaryButton
              title="Save Image"
              loading={busyAction === 'save'}
              disabled={busyAction === 'share'}
              icon={<Download size={16} color={COLORS.primary} />}
              onPress={handleSaveImage}
              style={styles.actionBtn}
            />
          </View>
        </View>
      </ScrollView>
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
      maxWidth: 680,
      alignSelf: 'center',
    },
    sheetOuter: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.lg,
    },
    sheet: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      overflow: 'hidden',
    },
    navyHeader: {
      backgroundColor: COLORS.navyPrimary,
      padding: SPACING.lg,
      position: 'relative',
      overflow: 'hidden',
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: SPACING.md,
    },
    brandPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    brandText: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: COLORS.tealOnDark,
    },
    timestamp: {
      fontSize: 10.5,
      color: COLORS.textMutedOnDark,
      fontVariant: ['tabular-nums'],
    },
    patientRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    patientMeta: {
      flex: 1,
    },
    patientName: {
      fontSize: 22,
      fontWeight: '800',
      color: COLORS.textOnDark,
    },
    patientDemog: {
      fontSize: 13,
      color: COLORS.textMutedOnDark,
      marginTop: 2,
    },
    bloodBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.dangerBg,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    bloodText: {
      fontSize: 12.5,
      fontWeight: '800',
      color: COLORS.danger,
    },
    section: {
      padding: SPACING.lg,
    },
    secHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    secHeaderBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
    },
    secTitle: {
      ...TYPOGRAPHY.h3,
      fontSize: 14,
    },
    secTitleStandalone: {
      ...TYPOGRAPHY.h3,
      fontSize: 14,
      marginBottom: SPACING.sm,
    },
    pillsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
      marginTop: SPACING.sm,
    },
    allergyPill: {
      backgroundColor: COLORS.dangerBg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    allergyPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.danger,
    },
    condPill: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    condPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.navyPrimary,
    },
    neutralPill: {
      backgroundColor: COLORS.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    neutralPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    divider: {
      height: 1,
      backgroundColor: COLORS.borderLight,
      marginHorizontal: SPACING.lg,
    },
    adherencePill: {
      backgroundColor: COLORS.primaryLight,
      borderRadius: RADIUS.full,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    adherenceText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.successText,
      fontVariant: ['tabular-nums'],
    },
    medList: {
      marginTop: SPACING.sm,
      gap: 8,
    },
    medRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: 9,
      gap: SPACING.sm,
    },
    medCopy: {
      flex: 1,
    },
    medName: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
    },
    medMeta: {
      ...TYPOGRAPHY.caption,
      marginTop: 1,
    },
    medTimes: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.primary,
      fontVariant: ['tabular-nums'],
    },
    emptyText: {
      ...TYPOGRAPHY.caption,
      marginTop: SPACING.sm,
    },
    vitalsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    vitalTile: {
      flexGrow: 1,
      flexBasis: '30%',
      minWidth: 96,
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.sm + 2,
    },
    vitalTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    vitalLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    vitalDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    vitalVal: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.textPrimary,
      marginTop: 3,
      fontVariant: ['tabular-nums'],
    },
    vitalUnit: {
      fontSize: 10.5,
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    vitalDate: {
      fontSize: 10,
      color: COLORS.textMuted,
      marginTop: 1,
    },
    maternityBox: {
      marginTop: SPACING.sm,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
    },
    maternityMain: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
      color: COLORS.successText,
    },
    maternitySub: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginTop: 2,
    },
    footer: {
      padding: SPACING.lg,
      backgroundColor: COLORS.surfaceSubtle,
      gap: 6,
    },
    emgRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    emgText: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textPrimary,
      fontWeight: '600',
      flex: 1,
    },
    disclaimer: {
      fontSize: 11,
      color: COLORS.textMuted,
      lineHeight: 15,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: SPACING.md,
      marginTop: SPACING.lg,
    },
    actionBtn: {
      flex: 1,
    },
  })
);
