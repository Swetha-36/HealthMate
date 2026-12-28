import { useGuidedSections } from '../hooks/useGuidedSections';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, Clock, Paperclip, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { DEMO_MEDICINE_PRESETS } from '../constants/demoData';
import { FOOD_INSTRUCTIONS, MEDICINE_CATEGORIES, MEDICINE_FREQUENCIES, MEDICINE_TYPES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { isFemaleGender } from '../utils/pregnancyEngine';
import { evaluateMedicationSafety } from '../utils/drugSafetyEngine';
import {
  formatTime12h,
  getDefaultTimingsForFrequency,
  parseTime24,
  toLocalDateString,
} from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import CustomInput from '../components/common/CustomInput';
import ChipSelector from '../components/common/ChipSelector';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import Card from '../components/common/Card';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import MedicationSafetyBanner from '../components/safety/MedicationSafetyBanner';

const QUICK_TIMES = ['07:00', '08:00', '09:00', '13:00', '14:00', '20:00', '21:30'];

export default function AddMedicineScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { scroll: guideScroll, target: guideTarget } = useGuidedSections('AddMedicine');
  const { profile, pregnancyProfile, medicines, refreshAll } = useAppData();
  const isPregnant = isFemaleGender(profile?.gender) && Boolean(pregnancyProfile?.isActive);
  const editMedicineId = route?.params?.medicineId;
  const paramPatientId = route?.params?.patientId || null;
  const paramPatientName = route?.params?.patientName || null;
  const [resolvedMedicine, setResolvedMedicine] = useState(
    () => (editMedicineId ? medicines.find((m) => m.id === editMedicineId) || null : null)
  );
  const existingMedicine = resolvedMedicine;
  const isEditing = Boolean(existingMedicine);
  const targetPatientId = existingMedicine?.patientId || paramPatientId || 'patient_primary';

  const defaultPreset =
    DEMO_MEDICINE_PRESETS.find(
      (preset) =>
        !medicines.some(
          (m) =>
            m.status === 'Active' &&
            m.name.toLowerCase() === preset.name.toLowerCase()
        )
    ) || DEMO_MEDICINE_PRESETS[0];

  const [form, setForm] = useState({
    name: existingMedicine?.name || defaultPreset.name,
    category: existingMedicine?.category || defaultPreset.category,
    dosage: existingMedicine?.dosage || defaultPreset.dosage,
    type: existingMedicine?.type || defaultPreset.type,
    frequency: existingMedicine?.frequency || defaultPreset.frequency,
    timings: existingMedicine?.timings || defaultPreset.timings,
    startDate: existingMedicine?.startDate || toLocalDateString(new Date()),
    endDate: existingMedicine?.endDate || '',
    foodInstruction: existingMedicine?.foodInstruction || defaultPreset.foodInstruction,
    instructions: existingMedicine?.instructions || defaultPreset.instructions,
    pillsRemaining:
      existingMedicine?.pillsRemaining !== null && existingMedicine?.pillsRemaining !== undefined
        ? String(existingMedicine.pillsRemaining)
        : '',
    refillThreshold:
      existingMedicine?.refillThreshold !== null && existingMedicine?.refillThreshold !== undefined
        ? String(existingMedicine.refillThreshold)
        : '5',
    prescriptionAttachment: existingMedicine?.prescriptionAttachment || null,
  });

  React.useEffect(() => {
    let active = true;
    if (editMedicineId && !resolvedMedicine) {
      medicineService.getMedicineById(editMedicineId).then((found) => {
        if (active && found) {
          setResolvedMedicine(found);
          setForm({
            name: found.name || '',
            category: found.category || 'Other',
            dosage: found.dosage || '',
            type: found.type || 'Tablet',
            frequency: found.frequency || 'Once daily',
            timings: found.timings || ['08:00'],
            startDate: found.startDate || toLocalDateString(new Date()),
            endDate: found.endDate || '',
            foodInstruction: found.foodInstruction || 'No instruction',
            instructions: found.instructions || '',
            pillsRemaining:
              found.pillsRemaining !== null && found.pillsRemaining !== undefined
                ? String(found.pillsRemaining)
                : '',
            refillThreshold:
              found.refillThreshold !== null && found.refillThreshold !== undefined
                ? String(found.refillThreshold)
                : '5',
            prescriptionAttachment: found.prescriptionAttachment || null,
          });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [editMedicineId, resolvedMedicine]);

  const [customTimeInput, setCustomTimeInput] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmRedSafety, setConfirmRedSafety] = useState(false);

  const safetyEvaluation = React.useMemo(
    () =>
      evaluateMedicationSafety({
        candidateName: form.name,
        candidateCategory: form.category,
        candidateTimings: form.timings,
        activeMedicines: medicines,
        allergiesText: profile?.allergies || '',
        conditionsText: profile?.conditions || '',
        isPregnant,
        editingMedicineId: existingMedicine?.id || null,
      }),
    [
      form.name,
      form.category,
      form.timings,
      medicines,
      profile?.allergies,
      profile?.conditions,
      isPregnant,
      existingMedicine?.id,
    ]
  );

  const handleTestAllergyAlert = () => {
    setForm((prev) => ({
      ...prev,
      name: 'Amoxicillin 500 mg',
      category: 'Other',
      dosage: '500 mg (1 capsule)',
      type: 'Capsule',
      frequency: 'Twice daily',
      timings: ['08:00', '20:00'],
      foodInstruction: 'After food',
      instructions: 'Demo test entry to preview allergy safety guardrail.',
    }));
    setErrors({});
  };

  const handleFillDemoMedicine = () => {
    const unused =
      DEMO_MEDICINE_PRESETS.find(
        (preset) =>
          !medicines.some(
            (m) =>
              m.status === 'Active' &&
              m.name.toLowerCase() === preset.name.toLowerCase()
          )
      ) || DEMO_MEDICINE_PRESETS[0];

    setForm((prev) => ({
      ...prev,
      name: unused.name,
      category: unused.category,
      dosage: unused.dosage,
      type: unused.type,
      frequency: unused.frequency,
      timings: unused.timings,
      startDate: toLocalDateString(new Date()),
      endDate: '',
      foodInstruction: unused.foodInstruction,
      instructions: unused.instructions,
    }));
    setErrors({});
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: null }));
    }
  };

  const handleFrequencyChange = (freq) => {
    const preset = getDefaultTimingsForFrequency(freq);
    setForm((prev) => ({
      ...prev,
      frequency: freq,
      timings: freq === 'Custom' ? prev.timings : preset,
    }));
    if (errors.timings) setErrors((prev) => ({ ...prev, timings: null }));
  };

  const addTiming = (timeValue) => {
    const parsed = parseTime24(timeValue);
    if (!parsed) {
      setErrors((prev) => ({
        ...prev,
        timings: 'Enter time in 24-hour HH:mm format (e.g. 08:30 or 20:00).',
      }));
      return;
    }
    if (form.timings.includes(parsed.normalized)) {
      setCustomTimeInput('');
      return;
    }
    const next = [...form.timings, parsed.normalized].sort();
    updateField('timings', next);
    setCustomTimeInput('');
  };

  const removeTiming = (timeValue) => {
    const next = form.timings.filter((t) => t !== timeValue);
    updateField('timings', next);
  };

  const handleAttachPrescription = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        updateField('prescriptionAttachment', {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/octet-stream',
          size: asset.size || null,
        });
      }
    } catch (err) {
      Alert.alert('Attachment Error', err.message || 'Could not pick prescription file.');
    }
  };

  const commitSave = async () => {
    setConfirmRedSafety(false);
    setSaving(true);
    try {
      const payload = {
        ...form,
        patientId: targetPatientId,
        pillsRemaining: form.pillsRemaining === '' ? null : Number(form.pillsRemaining),
        refillThreshold: form.refillThreshold === '' ? 5 : Number(form.refillThreshold),
      };
      const saved = isEditing
        ? await medicineService.updateMedicine(existingMedicine.id, payload)
        : await medicineService.addMedicine(payload);
      await refreshAll();

      const sched = saved?._schedulingResult;
      let alertTitle = isEditing ? 'Medicine Updated' : 'Medicine Added';
      let alertMsg = `${form.name} has been saved.`;

      if (sched && !sched.permissionGranted && !sched.platformUnsupported) {
        alertTitle = `${alertTitle} (Permissions Needed)`;
        alertMsg = `${form.name} was saved, but reminders could not be scheduled: ${sched.reason}`;
      } else if (sched?.scheduledCount > 0) {
        alertMsg = `${form.name} has been saved and ${sched.scheduledCount} reminder${
          sched.scheduledCount === 1 ? '' : 's'
        } ${isEditing ? 'rescheduled' : 'scheduled'}.`;
      } else if (sched?.reason) {
        alertMsg = `${form.name} has been saved. ${sched.reason}`;
      }

      Alert.alert(alertTitle, alertMsg, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      if (err.validationErrors) {
        setErrors(err.validationErrors);
        Alert.alert('Check Form', 'Please review the highlighted fields.');
      } else {
        Alert.alert('Error', err.message || 'Unable to save medicine.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (safetyEvaluation.level === 'RED') {
      setConfirmRedSafety(true);
      return;
    }
    await commitSave();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Prescription Setup"
        title={isEditing ? 'Edit Medicine' : 'Add Medicine'}
        subtitle={
          paramPatientName && !isEditing
            ? `For ${paramPatientName} • Schedule & timings`
            : 'Dosage, schedule & reminder timings'
        }
        onBack={() => navigation.goBack()}
        rightAction={
          !isEditing ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={handleTestAllergyAlert}
                style={styles.testAlertBtn}
                accessibilityRole="button"
                accessibilityLabel="Test allergy safety guardrail with Amoxicillin"
              >
                <AlertTriangle size={13} color={COLORS.danger} />
                <Text style={styles.testAlertText}>Test Alert</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleFillDemoMedicine}
                style={styles.demoFillBtn}
                accessibilityRole="button"
              >
                <Sparkles size={14} color={COLORS.primary} />
                <Text style={styles.demoFillText}>Fill Demo</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView ref={guideScroll}
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text {...guideTarget(0, styles.sectionTitle)}>Medicine Information</Text>
          <Card style={styles.card}>
            <CustomInput
              label="Medicine Name"
              required
              value={form.name}
              onChangeText={(v) => updateField('name', v)}
              placeholder="e.g. Metformin HCl"
              error={errors.name}
            />

            <ChipSelector
              label="Category"
              options={MEDICINE_CATEGORIES}
              selectedValue={form.category}
              onSelect={(v) => updateField('category', v)}
              horizontal
            />

            <CustomInput
              label="Dosage"
              required
              value={form.dosage}
              onChangeText={(v) => updateField('dosage', v)}
              placeholder="e.g. 500 mg (1 tablet) or 5 ml"
              error={errors.dosage}
            />

            <ChipSelector
              label="Medicine Type"
              required
              options={MEDICINE_TYPES}
              selectedValue={form.type}
              onSelect={(v) => updateField('type', v)}
              error={errors.type}
              style={{ marginBottom: 0 }}
            />
          </Card>

          <Text {...guideTarget(1, styles.sectionTitle)}>Frequency & Custom Timings</Text>
          <Card style={styles.card}>
            <ChipSelector
              label="Frequency"
              required
              options={MEDICINE_FREQUENCIES}
              selectedValue={form.frequency}
              onSelect={handleFrequencyChange}
            />

            <Text style={styles.label}>
              Scheduled Timings <Text style={styles.required}>*</Text>
            </Text>

            <View style={styles.timingsList}>
              {form.timings.map((t) => (
                <View key={t} style={styles.timePill}>
                  <Clock size={14} color={COLORS.primary} />
                  <Text style={styles.timePillText}>{formatTime12h(t)}</Text>
                  <TouchableOpacity
                    onPress={() => removeTiming(t)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <X size={14} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={styles.addTimeRow}>
              <View style={styles.timeInputWrap}>
                <CustomInput
                  value={customTimeInput}
                  onChangeText={setCustomTimeInput}
                  placeholder="Custom HH:mm (e.g. 18:30)"
                  style={{ marginBottom: 0 }}
                />
              </View>
              <TouchableOpacity
                onPress={() => addTiming(customTimeInput)}
                style={styles.addTimeBtn}
                accessibilityRole="button"
                accessibilityLabel="Add scheduled time"
              >
                <Plus size={18} color={COLORS.textInverse} />
                <Text style={styles.addTimeBtnText}>Add</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.quickTimeLabel}>Quick time presets:</Text>
            <View style={styles.quickTimesWrap}>
              {QUICK_TIMES.map((qt) => {
                const alreadyAdded = form.timings.includes(qt);
                return (
                  <TouchableOpacity
                    key={qt}
                    onPress={() => addTiming(qt)}
                    style={[
                      styles.quickTimeChip,
                      alreadyAdded && styles.quickTimeChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickTimeText,
                        alreadyAdded && styles.quickTimeTextActive,
                      ]}
                    >
                      {formatTime12h(qt)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {errors.timings ? (
              <Text style={styles.errorText}>{errors.timings}</Text>
            ) : null}

            <View style={styles.dateRow}>
              <CustomInput
                label="Start Date"
                required
                value={form.startDate}
                onChangeText={(v) => updateField('startDate', v)}
                placeholder="YYYY-MM-DD"
                error={errors.startDate}
                style={styles.dateInput}
              />
              <CustomInput
                label="End Date (Optional)"
                value={form.endDate}
                onChangeText={(v) => updateField('endDate', v)}
                placeholder="YYYY-MM-DD"
                error={errors.endDate}
                style={styles.dateInput}
              />
            </View>
          </Card>

          <Text {...guideTarget(2, styles.sectionTitle)}>Instructions & Prescription</Text>
          <Card style={styles.card}>
            <ChipSelector
              label="Food Instructions"
              options={FOOD_INSTRUCTIONS}
              selectedValue={form.foodInstruction}
              onSelect={(v) => updateField('foodInstruction', v)}
            />

            <CustomInput
              label="Additional Notes"
              value={form.instructions}
              onChangeText={(v) => updateField('instructions', v)}
              placeholder="e.g. Take with a full glass of water"
              multiline
            />

            <View style={styles.dateRow}>
              <CustomInput
                label="Pills / Doses in Stock (Optional)"
                value={form.pillsRemaining}
                onChangeText={(v) => updateField('pillsRemaining', v.replace(/[^0-9]/g, ''))}
                placeholder="e.g. 30"
                keyboardType="numeric"
                style={styles.stockInput}
              />
              <CustomInput
                label="Low-Stock Alert At"
                value={form.refillThreshold}
                onChangeText={(v) => updateField('refillThreshold', v.replace(/[^0-9]/g, ''))}
                placeholder="5"
                keyboardType="numeric"
                style={styles.stockInput}
              />
            </View>

            <Text style={styles.label}>Prescription Attachment (Optional)</Text>
            {form.prescriptionAttachment ? (
              <View style={styles.attachmentBox}>
                <Paperclip size={16} color={COLORS.primary} />
                <Text style={styles.attachmentName} numberOfLines={1}>
                  {form.prescriptionAttachment.name}
                </Text>
                <TouchableOpacity
                  onPress={() => updateField('prescriptionAttachment', null)}
                >
                  <Trash2 size={16} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            ) : (
              <SecondaryButton
                title="Attach Prescription File"
                size="sm"
                icon={<Paperclip size={16} color={COLORS.primary} />}
                onPress={handleAttachPrescription}
              />
            )}
          </Card>

          <MedicationSafetyBanner evaluation={safetyEvaluation} />

          <View {...guideTarget(3, null)}>
            <PrimaryButton
              title={isEditing ? 'Update Medicine' : 'Save Medicine'}
              onPress={handleSave}
              loading={saving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmationDialog
        visible={confirmRedSafety}
        title="Safety Alert Detected — Save Anyway?"
        message={
          safetyEvaluation.alerts
            .filter((a) => a.severity === 'RED')
            .map((a) => `• ${a.title}: ${a.detail}`)
            .join('\n') || 'A critical medication safety alert was detected.'
        }
        confirmLabel="Save Anyway"
        cancelLabel="Review"
        onConfirm={commitSave}
        onCancel={() => setConfirmRedSafety(false)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.sm,
    marginLeft: 2,
  },
  card: {
    marginBottom: SPACING.xl,
  },
  label: {
    ...TYPOGRAPHY.label,
    marginBottom: 8,
  },
  required: {
    color: COLORS.danger,
  },
  timingsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 6,
  },
  timePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  addTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  timeInputWrap: {
    flex: 1,
  },
  addTimeBtn: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addTimeBtnText: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  quickTimeLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  quickTimesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: SPACING.md,
  },
  quickTimeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickTimeChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  quickTimeText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  quickTimeTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
    marginBottom: SPACING.md,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  dateInput: {
    flex: 1,
    marginBottom: 0,
  },
  stockInput: {
    flex: 1,
  },
  attachmentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
  },
  attachmentName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  demoFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  demoFillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testAlertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.pinkBorder,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  testAlertText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.danger,
  },
}));
