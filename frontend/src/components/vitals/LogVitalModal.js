import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import {
  GLUCOSE_CONTEXTS,
  HEART_RATE_CONTEXTS,
  VITAL_METRICS,
  VITAL_METRIC_MAP,
  VITALS_CLINICAL_DISCLAIMER,
  classifyVital,
  validateVitalInput,
} from '../../utils/vitalsEngine';
import CustomInput from '../common/CustomInput';
import ChipSelector from '../common/ChipSelector';
import PrimaryButton from '../common/PrimaryButton';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';

function LogVitalSheet({ initialMetric, isPregnant, saving, onClose, onSave }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const [metricType, setMetricType] = useState(initialMetric || 'BP');
  const [valuePrimary, setValuePrimary] = useState('');
  const [valueSecondary, setValueSecondary] = useState('');
  const [context, setContext] = useState(
    initialMetric === 'GLUCOSE' ? 'Fasting' : initialMetric === 'HEART_RATE' ? 'Resting' : ''
  );
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const meta = VITAL_METRIC_MAP[metricType] || VITAL_METRIC_MAP.BP;

  const preview = useMemo(() => {
    if (!valuePrimary.trim()) return null;
    if (metricType === 'BP' && !valueSecondary.trim()) return null;
    const err = validateVitalInput({
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
    });
    if (err) return null;
    return classifyVital({
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
      context,
      isPregnant,
    });
  }, [metricType, valuePrimary, valueSecondary, context, isPregnant]);

  const handleSelectMetric = (key) => {
    setMetricType(key);
    setValuePrimary('');
    setValueSecondary('');
    setContext(key === 'GLUCOSE' ? 'Fasting' : key === 'HEART_RATE' ? 'Resting' : '');
    setError('');
  };

  const handleSubmit = () => {
    const err = validateVitalInput({
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
    });
    if (err) {
      setError(err);
      return;
    }
    setError('');
    onSave({
      metricType,
      valuePrimary: Number(valuePrimary),
      valueSecondary: metricType === 'BP' ? Number(valueSecondary) : null,
      context,
      notes,
      isPregnant,
    });
  };

  const previewColors =
    preview?.statusLevel === 'RED'
      ? { bg: COLORS.dangerBg, border: COLORS.danger, text: COLORS.danger, Icon: ShieldAlert }
      : preview?.statusLevel === 'AMBER'
        ? { bg: COLORS.warningBg, border: COLORS.warningBorder, text: COLORS.warningText, Icon: AlertTriangle }
        : preview?.statusLevel === 'GREEN'
          ? { bg: COLORS.primaryLight, border: COLORS.mintBorder, text: COLORS.successText, Icon: CheckCircle2 }
          : { bg: COLORS.infoBg, border: COLORS.border, text: COLORS.infoText, Icon: Info };

  return (
    <View style={styles.backdrop}>
      <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetWrap}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Log Vital Reading</Text>
              <Text style={styles.subtitle}>Deterministic range check before saving</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close log vital dialog"
            >
              <X size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.metricRow}
            >
              {VITAL_METRICS.map((m) => {
                const active = m.key === metricType;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => handleSelectMetric(m.key)}
                    accessibilityRole="button"
                    style={[styles.metricChip, active && styles.metricChipActive]}
                  >
                    <Text style={[styles.metricChipText, active && styles.metricChipTextActive]}>
                      {m.shortLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {metricType === 'BP' ? (
              <View style={styles.bpRow}>
                <CustomInput
                  label="Systolic (mmHg)"
                  required
                  value={valuePrimary}
                  onChangeText={setValuePrimary}
                  placeholder="118"
                  keyboardType="numeric"
                  style={styles.bpInput}
                />
                <CustomInput
                  label="Diastolic (mmHg)"
                  required
                  value={valueSecondary}
                  onChangeText={setValueSecondary}
                  placeholder="76"
                  keyboardType="numeric"
                  style={styles.bpInput}
                />
              </View>
            ) : (
              <CustomInput
                label={`${meta.label} (${meta.unit})`}
                required
                value={valuePrimary}
                onChangeText={setValuePrimary}
                placeholder={
                  metricType === 'GLUCOSE'
                    ? '104'
                    : metricType === 'HEART_RATE'
                      ? '72'
                      : metricType === 'WEIGHT'
                        ? '65.9'
                        : '98'
                }
                keyboardType={metricType === 'WEIGHT' ? 'decimal-pad' : 'numeric'}
              />
            )}

            {metricType === 'GLUCOSE' ? (
              <ChipSelector
                label="Context"
                options={GLUCOSE_CONTEXTS}
                selectedValue={context}
                onSelect={setContext}
              />
            ) : null}

            {metricType === 'HEART_RATE' ? (
              <ChipSelector
                label="Context"
                options={HEART_RATE_CONTEXTS}
                selectedValue={context}
                onSelect={setContext}
              />
            ) : null}

            <CustomInput
              label="Notes (Optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. Taken after 5 minutes of quiet rest"
              multiline
            />

            {preview ? (
              <View
                style={[
                  styles.previewBox,
                  { backgroundColor: previewColors.bg, borderColor: previewColors.border },
                ]}
              >
                <previewColors.Icon size={18} color={previewColors.text} />
                <View style={styles.previewCopy}>
                  <Text style={[styles.previewTitle, { color: previewColors.text }]}>
                    Preview: {preview.statusLabel}
                  </Text>
                  {preview.alertMessage ? (
                    <Text style={[styles.previewBody, { color: previewColors.text }]}>
                      {preview.alertMessage}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <Text style={styles.disclaimer}>{VITALS_CLINICAL_DISCLAIMER}</Text>

            <PrimaryButton title="Save Vital Reading" onPress={handleSubmit} loading={saving} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

export default function LogVitalModal({
  visible,
  initialMetric = 'BP',
  isPregnant = false,
  saving = false,
  onClose,
  onSave,
}) {
  useRegisterOverlayBlocker(Boolean(visible), 'log_vital_modal');
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <LogVitalSheet
          key={initialMetric}
          initialMetric={initialMetric}
          isPregnant={isPregnant}
          saving={saving}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      justifyContent: 'flex-end',
    },
    sheetWrap: {
      width: '100%',
      alignItems: 'center',
    },
    sheet: {
      width: '100%',
      maxWidth: 520,
      maxHeight: '88%',
      backgroundColor: COLORS.surface,
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      padding: SPACING.lg,
      paddingBottom: SPACING.xxl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    title: {
      ...TYPOGRAPHY.h2,
    },
    subtitle: {
      ...TYPOGRAPHY.caption,
      marginTop: 2,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    metricRow: {
      gap: 8,
      paddingBottom: SPACING.md,
    },
    metricChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    metricChipActive: {
      backgroundColor: COLORS.primaryFill,
      borderColor: COLORS.primaryFill,
    },
    metricChipText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    metricChipTextActive: {
      color: COLORS.textInverse,
    },
    bpRow: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    bpInput: {
      flex: 1,
    },
    previewBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      padding: SPACING.md,
      marginBottom: SPACING.md,
    },
    previewCopy: {
      flex: 1,
    },
    previewTitle: {
      fontSize: 13,
      fontWeight: '700',
    },
    previewBody: {
      fontSize: 12,
      lineHeight: 17,
      marginTop: 3,
    },
    errorText: {
      color: COLORS.danger,
      fontSize: 12.5,
      fontWeight: '600',
      marginBottom: SPACING.sm,
    },
    disclaimer: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textMuted,
      marginBottom: SPACING.md,
    },
  })
);
