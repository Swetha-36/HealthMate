import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  ClipboardCheck,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { toLocalDateString } from '../../utils/dateUtils';
import AppHeader from '../../components/common/AppHeader';
import EmptyState from '../../components/common/EmptyState';
import PrimaryButton from '../../components/common/PrimaryButton';
import {
  RECOVERY_DISCLAIMER,
  RECOVERY_TEMPLATE_LIST,
  recoveryService,
} from './recoveryService';

const DEEP_LINK_LABELS = {
  Pharmacy: 'Order Discharge Medicines',
  Vitals: 'Log Daily Vitals',
  Diagnostics: 'Book Follow-Up Lab',
  HomeHealthcare: 'Arrange Home Care',
  Appointments: 'Schedule Doctor Review',
};

export default function RecoveryAtHomeScreen({ navigation, route }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const { profile, familySnapshot, recoveryPlans, refreshRecoveryPlans } = useAppData();
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);
  if (route?.params && route.params !== handledRequest) {
    setHandledRequest(route.params);
    if (route.params.planId) setSelectedPlanId(route.params.planId);
  }
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [recipientKey, setRecipientKey] = useState('self');
  const [hospitalName, setHospitalName] = useState('');
  const [dischargingDoctor, setDischargingDoctor] = useState('');
  const [creating, setCreating] = useState(false);

  const recipients = useMemo(() => {
    const self = {
      key: 'self',
      familyMemberId: null,
      label: 'For Me',
      name: profile?.fullName || 'Patient',
    };
    const fam = (familySnapshot?.members || [])
      .filter((m) => m && m.patientId !== 'patient_primary')
      .map((m) => ({
        key: m.id,
        familyMemberId: m.id,
        label: m.relationship || m.profile?.fullName?.split(/\s+/)[0] || 'Family',
        name: m.profile?.fullName || m.relationship || 'Family Member',
      }));
    return [self, ...fam];
  }, [familySnapshot, profile]);

  const currentRecipient = recipients.find((r) => r.key === recipientKey) || recipients[0];
  const plansList = recoveryPlans || [];
  const activePlan =
    plansList.find((p) => p.id === selectedPlanId) ||
    plansList.find((p) => p.status !== 'completed') ||
    plansList[0] ||
    null;

  const openTemplateModal = (tpl) => {
    setSelectedTemplate(tpl);
    setRecipientKey('self');
    setHospitalName('');
    setDischargingDoctor('');
  };

  const handleConfirmCreatePlan = async () => {
    if (!selectedTemplate) return;
    setCreating(true);
    try {
      const created = await recoveryService.createPlan({
        familyMemberId: currentRecipient.familyMemberId,
        patientName: currentRecipient.name,
        templateKey: selectedTemplate.key,
        title: selectedTemplate.title,
        hospitalName: hospitalName.trim() || undefined,
        dischargingDoctor: dischargingDoctor.trim() || undefined,
        dischargeDate: toLocalDateString(new Date()),
        targetDays: selectedTemplate.targetDays,
      });
      setSelectedTemplate(null);
      await refreshRecoveryPlans();
      if (created?.id) setSelectedPlanId(created.id);
      showToast({
        type: 'success',
        title: 'Recovery plan created',
        message: `${selectedTemplate.title} for ${currentRecipient.name}`,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Could not create plan', message: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleItem = async (plan, item) => {
    try {
      await recoveryService.toggleItem(plan.id, item.id, !item.completed);
      await refreshRecoveryPlans();
    } catch (err) {
      showToast({ type: 'danger', title: 'Update failed', message: err.message });
    }
  };

  const handleOpenLink = (route) => {
    if (!route) return;
    if (route === 'Appointments') {
      navigation.navigate('MainTabs', {
        screen: 'Appointments',
        params: { initialSection: 'discover' },
      });
      return;
    }
    navigation.navigate(route);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Recovery at Home"
        subtitle="Post-discharge care checklist & milestones"
        onBack={() => navigation.goBack()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.disclaimerStrip}>
            <ShieldCheck size={15} color={COLORS.primary} />
            <Text style={styles.disclaimerText}>{RECOVERY_DISCLAIMER}</Text>
          </View>

          {plansList.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.planSwitcherRow}
            >
              {plansList.map((plan) => {
                const selected = activePlan?.id === plan.id;
                return (
                  <TouchableOpacity
                    key={plan.id}
                    onPress={() => setSelectedPlanId(plan.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    style={[styles.planTab, selected && styles.planTabActive]}
                  >
                    <Text
                      style={[styles.planTabText, selected && styles.planTabTextActive]}
                      numberOfLines={1}
                    >
                      {plan.title} · {plan.completionPercent}%
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {activePlan ? (
            <>
              {/* Hero Navy Progress Card */}
              <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.card]}>
                <Text style={styles.heroEyebrow}>
                  POST-DISCHARGE PLAN · {activePlan.targetDays} DAYS
                </Text>
                <Text style={styles.heroTitle}>{activePlan.title}</Text>
                <Text style={styles.heroSub}>
                  {activePlan.patientName}
                  {activePlan.hospitalName ? ` · ${activePlan.hospitalName}` : ''}
                </Text>
                <View style={styles.heroMetricRow}>
                  <Text style={styles.heroPct}>{activePlan.completionPercent}%</Text>
                  <Text style={styles.heroCount}>
                    {activePlan.completedCount} of {activePlan.totalCount} milestones done
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${activePlan.completionPercent}%` },
                    ]}
                  />
                </View>
              </View>

              {/* Interactive Checklist */}
              <Text style={styles.sectionLabel}>Unified Care Checklist</Text>
              <View style={styles.list}>
                {(activePlan.checklist || []).map((item) => (
                  <View key={item.id} style={[styles.itemCard, depthEnabled && LAYER_STYLES.cardSubtle]}>
                    <TouchableOpacity
                      onPress={() => handleToggleItem(activePlan, item)}
                      style={styles.itemCheck}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: Boolean(item.completed) }}
                    >
                      {item.completed ? (
                        <CheckCircle2 size={21} color={COLORS.primary} />
                      ) : (
                        <Circle size={21} color={COLORS.border} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.itemTitle,
                            item.completed && styles.itemTitleDone,
                          ]}
                        >
                          {item.title}
                        </Text>
                        {item.subtitle ? (
                          <Text style={styles.itemSub}>{item.subtitle}</Text>
                        ) : null}
                      </View>
                      <View style={styles.duePill}>
                        <Text style={styles.dueText}>{item.dueLabel}</Text>
                      </View>
                    </TouchableOpacity>
                    {item.deepLinkRoute ? (
                      <TouchableOpacity
                        onPress={() => handleOpenLink(item.deepLinkRoute)}
                        style={styles.deepLinkRow}
                      >
                        <Text style={styles.deepLinkText}>
                          {DEEP_LINK_LABELS[item.deepLinkRoute] || `Open ${item.deepLinkRoute}`}
                        </Text>
                        <ChevronRight size={14} color={COLORS.primary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            </>
          ) : (
            <EmptyState
              icon={<ClipboardCheck size={28} color={COLORS.primary} />}
              title="No active recovery plan"
              message="Choose a clinician-guided template below to stitch together medicines, vitals, labs, home care, and follow-ups."
            />
          )}

          {/* Quick-Start Templates */}
          <Text style={styles.sectionLabel}>Start a New Recovery Plan</Text>
          <View style={styles.tplList}>
            {RECOVERY_TEMPLATE_LIST.map((tpl) => (
              <TouchableOpacity
                key={tpl.key}
                disabled={creating}
                onPress={() => openTemplateModal(tpl)}
                style={[styles.tplCard, depthEnabled && LAYER_STYLES.cardSubtle]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.tplTitle}>{tpl.label}</Text>
                  <Text style={styles.tplSub}>
                    {tpl.items.length} milestones · {tpl.targetDays}-day plan
                  </Text>
                </View>
                <ChevronRight size={18} color={COLORS.primary} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(selectedTemplate)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTemplate(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {selectedTemplate?.label || 'New Recovery Plan'}
              </Text>
              <TouchableOpacity onPress={() => setSelectedTemplate(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <Text style={styles.fieldLabel}>Recovery For</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.planSwitcherRow}
              >
                {recipients.map((rec) => {
                  const active = rec.key === currentRecipient.key;
                  return (
                    <TouchableOpacity
                      key={rec.key}
                      onPress={() => setRecipientKey(rec.key)}
                      style={[styles.planTab, active && styles.planTabNavy]}
                    >
                      <Text style={[styles.planTabText, active && styles.planTabTextInverse]}>
                        {rec.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.fieldLabel}>Hospital Name (optional)</Text>
              <TextInput
                style={styles.input}
                value={hospitalName}
                onChangeText={setHospitalName}
                placeholder="Enter hospital from discharge summary"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Discharging Doctor (optional)</Text>
              <TextInput
                style={styles.input}
                value={dischargingDoctor}
                onChangeText={setDischargingDoctor}
                placeholder="Enter doctor name if available"
                placeholderTextColor={COLORS.textMuted}
              />

              <View style={{ marginTop: 6 }}>
                <PrimaryButton
                  title={creating ? 'Creating Plan...' : 'Create Recovery Plan'}
                  disabled={creating}
                  onPress={handleConfirmCreatePlan}
                  icon={
                    creating ? <ActivityIndicator size="small" color={COLORS.textInverse} /> : null
                  }
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl },
    inner: { width: '100%', maxWidth: 780, alignSelf: 'center' },
    disclaimerStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      padding: 10,
      marginBottom: SPACING.md,
    },
    disclaimerText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.primary },
    heroCard: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      marginBottom: SPACING.md,
    },
    heroEyebrow: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: COLORS.tealOnDark,
      fontVariant: ['tabular-nums'],
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textOnDark, marginTop: 4 },
    heroSub: { fontSize: 12.5, color: COLORS.tealOnDark, marginTop: 2 },
    heroMetricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 14 },
    heroPct: {
      fontSize: 28,
      fontWeight: '800',
      color: COLORS.tealProgress,
      fontVariant: ['tabular-nums'],
    },
    heroCount: { fontSize: 13, fontWeight: '600', color: COLORS.textOnDark, fontVariant: ['tabular-nums'] },
    progressTrack: {
      height: 7,
      borderRadius: 99,
      backgroundColor: COLORS.navySecondary,
      marginTop: 10,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 99, backgroundColor: COLORS.tealProgress },
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: COLORS.textSecondary,
      marginTop: 12,
      marginBottom: 8,
    },
    list: { gap: 8 },
    itemCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 12,
    },
    itemCheck: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    itemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    itemTitleDone: { textDecorationLine: 'line-through', color: COLORS.textMuted },
    itemSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    duePill: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    dueText: { fontSize: 10.5, fontWeight: '700', color: COLORS.infoText, fontVariant: ['tabular-nums'] },
    deepLinkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      marginTop: 8,
      paddingTop: 7,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    deepLinkText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    tplList: { gap: 8 },
    tplCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 13,
    },
    tplTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    tplSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    planSwitcherRow: { gap: 8, paddingBottom: 10 },
    planTab: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      maxWidth: 240,
    },
    planTabActive: {
      backgroundColor: COLORS.primaryLight,
      borderColor: COLORS.primary,
    },
    planTabNavy: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    planTabText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, fontVariant: ['tabular-nums'] },
    planTabTextActive: { color: COLORS.primary },
    planTabTextInverse: { color: COLORS.textOnDark },
    modalBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'flex-end',
      padding: SPACING.md,
    },
    modalSheet: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      maxHeight: '80%',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
      gap: 10,
    },
    modalTitle: { flex: 1, fontSize: 16.5, fontWeight: '800', color: COLORS.textPrimary },
    fieldLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
    input: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 11,
      paddingVertical: 9,
      fontSize: 13.5,
      color: COLORS.textPrimary,
    },
  })
);
