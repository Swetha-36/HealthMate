import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, Minus, Plus, ShieldAlert, X } from 'lucide-react-native';
import {
  PREGNANCY_CLINICAL_DISCLAIMER,
  RH_STATUS_OPTIONS,
} from '../../constants/pregnancyClinicalData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { clampWeek, getTrimesterInfo, syncPregnancyDates } from '../../utils/pregnancyEngine';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import ChipSelector from '../common/ChipSelector';
import CustomInput from '../common/CustomInput';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';
import StatusBadge from '../common/StatusBadge';

export default function PregnancySetupModal({
  visible,
  initialProfile = null,
  onClose,
  onSave,
  saving = false,
}) {
  useRegisterOverlayBlocker(Boolean(visible), 'pregnancy_setup_modal');
  if (!visible) return null;

  return (
    <PregnancySetupSheet
      initialProfile={initialProfile}
      onClose={onClose}
      onSave={onSave}
      saving={saving}
    />
  );
}

function PregnancySetupSheet({
  initialProfile,
  onClose,
  onSave,
  saving,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();

  const [initialSynced] = useState(() =>
    syncPregnancyDates({
      currentWeek: initialProfile?.currentWeek ?? 12,
    })
  );
  const [week, setWeek] = useState(initialSynced.currentWeek);
  const [lmpDate, setLmpDate] = useState(initialProfile?.lmpDate || initialSynced.lmpDate);
  const [eddDate, setEddDate] = useState(initialProfile?.eddDate || initialSynced.eddDate);
  const [rhStatus, setRhStatus] = useState(initialProfile?.rhStatus || 'Not sure');
  const [isHighRisk, setIsHighRisk] = useState(Boolean(initialProfile?.isHighRisk));

  const tri = getTrimesterInfo(week);

  const applyWeek = (nextWeek) => {
    const safe = clampWeek(nextWeek, week);
    const synced = syncPregnancyDates({ currentWeek: safe });
    setWeek(synced.currentWeek);
    setLmpDate(synced.lmpDate);
    setEddDate(synced.eddDate);
  };

  const handleLmpChange = (text) => {
    setLmpDate(text);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text.trim())) {
      const synced = syncPregnancyDates({ lmpDate: text.trim() });
      setWeek(synced.currentWeek);
      setEddDate(synced.eddDate);
    }
  };

  const handleEddChange = (text) => {
    setEddDate(text);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text.trim())) {
      const synced = syncPregnancyDates({ eddDate: text.trim() });
      setWeek(synced.currentWeek);
      setLmpDate(synced.lmpDate);
    }
  };

  const handleConfirm = () => {
    onSave({
      isActive: true,
      currentWeek: clampWeek(week),
      lmpDate: /^\d{4}-\d{2}-\d{2}$/.test(lmpDate.trim()) ? lmpDate.trim() : null,
      eddDate: /^\d{4}-\d{2}-\d{2}$/.test(eddDate.trim()) ? eddDate.trim() : null,
      rhStatus,
      isHighRisk,
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={TYPOGRAPHY.h2}>Pregnancy Care Setup</Text>
              <Text style={styles.subtitle}>Personalize your week-by-week maternity journey</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close pregnancy setup"
            >
              <X size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.weekBox}>
              <View style={styles.weekHeader}>
                <Text style={styles.weekQuestion}>How many weeks pregnant are you?</Text>
                <StatusBadge label={`${tri.label}`} tone="mint" />
              </View>
              <Text style={styles.weekRange}>{tri.range} • Auto-synced with Naegele’s Rule</Text>

              <View style={styles.stepperRow}>
                <TouchableOpacity
                  onPress={() => applyWeek(week - 1)}
                  style={styles.stepBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease gestational week"
                >
                  <Minus size={18} color={COLORS.primary} />
                </TouchableOpacity>
                <View style={styles.weekDisplay}>
                  <Text style={styles.weekNum}>{week}</Text>
                  <Text style={styles.weekUnit}>{week === 1 ? 'week' : 'weeks'}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => applyWeek(week + 1)}
                  style={styles.stepBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Increase gestational week"
                >
                  <Plus size={18} color={COLORS.primary} />
                </TouchableOpacity>
              </View>

              <View style={styles.presetRow}>
                {[8, 14, 20, 28, 36].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    onPress={() => applyWeek(preset)}
                    style={[styles.presetChip, week === preset && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetText, week === preset && styles.presetTextActive]}>
                      Wk {preset}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.dateRow}>
              <View style={{ flex: 1 }}>
                <CustomInput
                  label="LMP Date (Optional)"
                  value={lmpDate}
                  onChangeText={handleLmpChange}
                  placeholder="YYYY-MM-DD"
                  leftElement={<Calendar size={15} color={COLORS.primary} />}
                />
              </View>
              <View style={{ flex: 1 }}>
                <CustomInput
                  label="Due Date / EDD (Optional)"
                  value={eddDate}
                  onChangeText={handleEddChange}
                  placeholder="YYYY-MM-DD"
                  leftElement={<Calendar size={15} color={COLORS.primary} />}
                />
              </View>
            </View>

            <ChipSelector
              label="Rh Blood Status (highlights Week 28 Anti-D reminder)"
              options={RH_STATUS_OPTIONS}
              selectedValue={rhStatus}
              onSelect={setRhStatus}
            />

            <View style={styles.riskRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.riskTitle}>High-Risk Pregnancy</Text>
                <Text style={styles.riskSub}>Adds specialist visit cadence reminder</Text>
              </View>
              <Switch
                value={isHighRisk}
                onValueChange={setIsHighRisk}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>

            <View style={styles.disclaimerBox}>
              <ShieldAlert size={15} color={COLORS.warningText} />
              <Text style={styles.disclaimerText}>{PREGNANCY_CLINICAL_DISCLAIMER}</Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <SecondaryButton title="Cancel" onPress={onClose} style={{ flex: 1 }} />
            <PrimaryButton
              title="Start Journey"
              onPress={handleConfirm}
              loading={saving}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '90%',
    ...SHADOWS.elevated,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  weekBox: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekQuestion: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  weekRange: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    marginVertical: SPACING.md,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDisplay: {
    alignItems: 'center',
    minWidth: 72,
  },
  weekNum: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.navyPrimary,
    lineHeight: 36,
  },
  weekUnit: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  presetText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  presetTextActive: {
    color: COLORS.textInverse,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 10,
  },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
  },
  riskTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  riskSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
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
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
}));
