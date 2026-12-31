import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlarmClock } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import SecondaryButton from '../common/SecondaryButton';

const SNOOZE_OPTIONS = [0, 5, 10, 15, 30, 60];

export default function SnoozeModal({ visible, dose, onSelectDelay, onCancel }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  useRegisterOverlayBlocker(Boolean(visible && dose), 'snooze_modal');
  if (!dose) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onCancel}
        />
        <View style={[styles.dialog, depthEnabled && LAYER_STYLES.card]}>
          <View style={[styles.iconBox, depthEnabled && LAYER_STYLES.tileMint]}>
            <AlarmClock size={ICON_SIZES.lg} color={COLORS.primary} />
          </View>
          <Text style={TYPOGRAPHY.h2}>Remind Me Later</Text>
          <Text style={styles.subtitle}>
            Schedule a follow-up reminder for {dose.medicineName} ({dose.dosage}).
            Your dose remains unconfirmed until you mark it taken.
          </Text>

          <View style={styles.optionsList}>
            {SNOOZE_OPTIONS.map((minutes) => (
              <TouchableOpacity
                key={minutes}
                activeOpacity={0.8}
                onPress={() => onSelectDelay(minutes)}
                style={[styles.optionBtn, depthEnabled && LAYER_STYLES.btnSoftMint]}
              >
                <Text style={styles.optionText}>
                  {minutes === 0
                    ? 'Right now (0 min)'
                    : minutes === 60
                    ? 'In 1 hour'
                    : `In ${minutes} minutes`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <SecondaryButton title="Cancel" variant="ghost" size="sm" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.elevated,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: SPACING.lg,
  },
  optionsList: {
    width: '100%',
    gap: 10,
    marginBottom: SPACING.md,
  },
  optionBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.primary,
  },
}));
