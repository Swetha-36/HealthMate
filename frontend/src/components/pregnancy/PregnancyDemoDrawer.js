import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, CheckCircle2, Sparkles, Users, X } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import DemoPersonaSwitcher from '../profile/DemoPersonaSwitcher';

const WEEK_PRESETS = [
  { week: 8, label: 'Week 8', sub: 'Trimester 1 • Booking & Dating' },
  { week: 20, label: 'Week 20', sub: 'Trimester 2 • Anomaly Scan & Side Sleep' },
  { week: 28, label: 'Week 28', sub: 'Trimester 3 • Tdap, Anti-D & Kick Counter' },
  { week: 36, label: 'Week 36', sub: 'Pre-Delivery • Readiness & Hospital Bag' },
];

export default function PregnancyDemoDrawer({
  visible,
  currentWeek,
  currentGender,
  onClose,
  onJumpWeek,
  onSwitchGender,
  onSimulateTriage,
}) {
  const { COLORS, SHADOWS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  useRegisterOverlayBlocker(Boolean(visible), 'pregnancy_demo_drawer');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, SHADOWS.elevated]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Sparkles size={18} color={COLORS.primary} />
              <Text style={TYPOGRAPHY.h2}>Pregnancy Demo Controls</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close demo controls"
            >
              <X size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={styles.sectionLabel}>1. Instant Gender Gate Proof</Text>
            <View style={styles.row}>
              <TouchableOpacity
                onPress={() => onSwitchGender('Female')}
                style={[styles.choiceBtn, currentGender === 'Female' && styles.choiceBtnActive]}
              >
                <Users size={15} color={currentGender === 'Female' ? COLORS.textInverse : COLORS.primary} />
                <Text style={[styles.choiceText, currentGender === 'Female' && styles.choiceTextActive]}>
                  Female — Eleanor Vance
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSwitchGender('Male')}
                style={[styles.choiceBtn, currentGender === 'Male' && styles.choiceBtnActive]}
              >
                <Users size={15} color={currentGender === 'Male' ? COLORS.textInverse : COLORS.danger} />
                <Text style={[styles.choiceText, currentGender === 'Male' && styles.choiceTextActive]}>
                  Male — Demo Test
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.note}>
              Switching to Male hides all pregnancy UI on Home/Profile and triggers HTTP 403 on backend /api/v1/pregnancy/* calls.
            </Text>

            <Text style={styles.sectionLabel}>Persona Quick-Switch</Text>
            <View style={styles.personaWrap}>
              <DemoPersonaSwitcher />
            </View>

            <Text style={styles.sectionLabel}>2. Live Week Scrubber</Text>
            <View style={styles.list}>
              {WEEK_PRESETS.map((p) => {
                const active = currentWeek === p.week;
                return (
                  <TouchableOpacity
                    key={p.week}
                    onPress={() => {
                      onJumpWeek(p.week);
                      onClose();
                    }}
                    style={[styles.presetCard, active && styles.presetCardActive]}
                  >
                    <Text style={[styles.presetTitle, active && styles.presetTitleActive]}>{p.label}</Text>
                    <Text style={[styles.presetSub, active && styles.presetSubActive]}>{p.sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>3. One-Click Symptom Triage Simulation</Text>
            <View style={styles.list}>
              <TouchableOpacity
                onPress={() => {
                  onSimulateTriage('GREEN');
                  onClose();
                }}
                style={styles.simGreen}
              >
                <CheckCircle2 size={16} color={COLORS.successText} />
                <Text style={styles.simGreenText}>Simulate Routine Symptom (GREEN)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  onSimulateTriage('RED');
                  onClose();
                }}
                style={styles.simRed}
              >
                <AlertTriangle size={16} color={COLORS.danger} />
                <Text style={styles.simRedText}>
                  Simulate Urgent Preeclampsia Red-Flag (RED: Severe headache + Vision changes)
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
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
    maxHeight: '85%',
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
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: SPACING.sm + 2,
    paddingBottom: SPACING.lg,
  },
  sectionLabel: {
    ...TYPOGRAPHY.label,
    marginTop: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  choiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  choiceBtnActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  choiceText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  choiceTextActive: {
    color: COLORS.textInverse,
  },
  note: {
    ...TYPOGRAPHY.caption,
    lineHeight: 16,
  },
  personaWrap: {
    marginHorizontal: -SPACING.md,
    marginTop: -SPACING.sm,
  },
  list: {
    gap: 8,
  },
  presetCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
  },
  presetCardActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  presetTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  presetTitleActive: {
    color: COLORS.textOnDark,
  },
  presetSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  presetSubActive: {
    color: COLORS.textMutedOnDark,
  },
  simGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
  },
  simGreenText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.successText,
    flex: 1,
  },
  simRed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.danger,
    padding: SPACING.md,
  },
  simRedText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.danger,
    flex: 1,
    lineHeight: 17,
  },
}));
