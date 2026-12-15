import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlarmClock } from 'lucide-react-native';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import Button from '../common/Button';

const SNOOZE_OPTIONS = [15, 30, 60];

export default function SnoozeModal({ visible, dose, onSelectDelay, onCancel }) {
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
        <View style={styles.dialog}>
          <View style={styles.iconCircle}>
            <AlarmClock size={24} color={COLORS.primary} />
          </View>
          <Text style={TYPOGRAPHY.h2}>Remind Me Later</Text>
          <Text style={styles.subtitle}>
            Schedule a follow-up reminder for {dose.medicineName} ({dose.dosage}).
            Your dose will remain unconfirmed until you mark it taken.
          </Text>

          <View style={styles.optionsList}>
            {SNOOZE_OPTIONS.map((minutes) => (
              <TouchableOpacity
                key={minutes}
                activeOpacity={0.8}
                onPress={() => onSelectDelay(minutes)}
                style={styles.optionBtn}
              >
                <Text style={styles.optionText}>
                  In {minutes === 60 ? '1 hour' : `${minutes} minutes`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Button title="Cancel" variant="ghost" size="sm" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 42, 53, 0.45)',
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
    ...SHADOWS.elevated,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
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
    borderColor: COLORS.primaryLight,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
