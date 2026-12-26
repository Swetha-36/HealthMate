import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Activity, MapPin, Phone, Sparkles, User } from 'lucide-react-native';
import { BLOOD_GROUPS, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { DEMO_CREDENTIALS, DEMO_PROFILE_TEMPLATE } from '../../constants/demoData';
import { useAppData } from '../../hooks/useAppData';
import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient';
import { STORAGE_KEYS, storageService } from '../../services/storageService';
import Button from '../../components/common/Button';
import InputField from '../../components/common/InputField';
import ChipSelector from '../../components/common/ChipSelector';
import SelectField from '../../components/common/SelectField';
import DateField from '../../components/common/DateField';
import FormSection from '../../components/onboarding/FormSection';
import {
  ageFromDateOfBirth,
  profileCompletion,
  validatePatientDetails,
} from '../../utils/onboardingValidation';

const GENDER_OPTIONS = ['Male', 'Female', 'Other', 'Prefer not to say'];
const RELATIONSHIPS = ['Parent', 'Spouse', 'Child', 'Sibling', 'Friend', 'Guardian', 'Other'];

function Unit({ label }) {
  const styles = useStyles();
  return <Text style={styles.unit}>{label}</Text>;
}

function sanitizeDecimal(value) {
  const cleaned = value.replace(/[^\d.]/g, '');
  const [whole, ...fraction] = cleaned.split('.');
  if (!fraction.length) return whole;
  return `${whole}.${fraction.join('')}`;
}

function buildDefaultPatientForm(routeFullName = '') {
  return {
    fullName: routeFullName || DEMO_PROFILE_TEMPLATE.fullName,
    dateOfBirth: DEMO_PROFILE_TEMPLATE.dateOfBirth,
    age: ageFromDateOfBirth(DEMO_PROFILE_TEMPLATE.dateOfBirth),
    gender: DEMO_PROFILE_TEMPLATE.gender,
    bloodGroup: DEMO_PROFILE_TEMPLATE.bloodGroup,
    weight: DEMO_PROFILE_TEMPLATE.weight,
    height: DEMO_PROFILE_TEMPLATE.height,
    systolic: '124',
    diastolic: '78',
    address: DEMO_PROFILE_TEMPLATE.address,
    ec1Name: DEMO_PROFILE_TEMPLATE.emergencyContactName,
    ec1Relationship: 'Child',
    ec1Phone: DEMO_PROFILE_TEMPLATE.emergencyContactPhone,
    ec2Name: '',
    ec2Relationship: '',
    ec2Phone: '',
  };
}

export default function PatientDetailsScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { signIn, refreshAll } = useAppData();
  const [form, setForm] = useState(() => buildDefaultPatientForm(route.params?.fullName || ''));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const completion = profileCompletion(form);

  const update = (key, value) => {
    setSubmitError('');
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'dateOfBirth') {
        const age = ageFromDateOfBirth(value);
        if (age) next.age = age;
      }
      return next;
    });
    setErrors((current) => ({
      ...current,
      [key]: undefined,
      ...(key === 'dateOfBirth' ? { age: undefined } : {}),
    }));
  };

  const onSave = async () => {
    const result = validatePatientDetails(form);
    setErrors(result.errors);
    if (!result.isValid) {
      setSubmitError('Review the highlighted fields before continuing.');
      return;
    }

    try {
      if (isRemoteEnabled()) {
        if (!getAuthToken()) {
          navigation.navigate('Login');
          return;
        }
        await apiRequest(API_ENDPOINTS.PROFILE, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            dateOfBirth: form.dateOfBirth.trim(),
            gender: form.gender,
            bloodGroup: form.bloodGroup,
            height: String(form.height || '').trim(),
            weight: String(form.weight || '').trim(),
            address: form.address.trim(),
            emergencyContactName: form.ec1Name.trim(),
            emergencyContactRelation: form.ec1Relationship.trim(),
            emergencyContactPhone: form.ec1Phone.trim(),
          }),
        });
        await storageService.setItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, true);
        await refreshAll();
      } else {
        await signIn({
          email: DEMO_CREDENTIALS.email,
          password: DEMO_CREDENTIALS.password,
          rememberMe: true,
        });
      }
    } catch (err) {
      setSubmitError(err?.message || 'Unable to save your health profile.');
      return;
    }

    navigation.reset({
      index: 0,
      routes: [
        {
          name: 'OnboardingHome',
          params: {
            profile: {
              ...form,
              fullName: form.fullName.trim(),
              address: form.address.trim(),
            },
          },
        },
      ],
    });
  };

  const fillDemoDetails = () => {
    setForm({
      fullName: DEMO_PROFILE_TEMPLATE.fullName,
      dateOfBirth: DEMO_PROFILE_TEMPLATE.dateOfBirth,
      age: ageFromDateOfBirth(DEMO_PROFILE_TEMPLATE.dateOfBirth),
      gender: DEMO_PROFILE_TEMPLATE.gender,
      bloodGroup: DEMO_PROFILE_TEMPLATE.bloodGroup,
      weight: DEMO_PROFILE_TEMPLATE.weight,
      height: DEMO_PROFILE_TEMPLATE.height,
      systolic: '124',
      diastolic: '78',
      address: DEMO_PROFILE_TEMPLATE.address,
      ec1Name: DEMO_PROFILE_TEMPLATE.emergencyContactName,
      ec1Relationship: 'Child',
      ec1Phone: DEMO_PROFILE_TEMPLATE.emergencyContactPhone,
      ec2Name: '',
      ec2Relationship: '',
      ec2Phone: '',
    });
    setErrors({});
    setSubmitError('');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.kicker}>HealthMate</Text>
          <Text style={styles.title}>Complete Your Health Profile</Text>
          <Text style={styles.subtitle}>
            Help us personalize your healthcare experience by providing your basic details.
          </Text>

          <View style={styles.demoRow}>
            <Button
              title="Fill Demo Sample Data"
              variant="soft"
              size="sm"
              icon={<Sparkles size={15} color={COLORS.primary} />}
              onPress={fillDemoDetails}
              style={styles.demoHalfBtn}
            />
            <Button
              title="Skip to Dashboard"
              variant="outline"
              size="sm"
              onPress={async () => {
                try {
                  if (isRemoteEnabled()) {
                    if (!getAuthToken()) {
                      navigation.navigate('Login');
                      return;
                    }
                    await storageService.setItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, true);
                    await refreshAll();
                  } else {
                    await signIn({
                      email: DEMO_CREDENTIALS.email,
                      password: DEMO_CREDENTIALS.password,
                      rememberMe: true,
                    });
                  }
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'MainTabs' }],
                  });
                } catch (err) {
                  setSubmitError(err?.message || 'Unable to continue to dashboard.');
                }
              }}
              style={styles.demoHalfBtn}
            />
          </View>

          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressLabel}>Profile completion</Text>
              <Text style={styles.progressValue}>{completion}%</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${completion}%` }]} />
            </View>
          </View>

          <FormSection icon={<User size={18} color={COLORS.primary} />} title="Personal Information">
            <InputField
              label="Full name"
              required
              value={form.fullName}
              onChangeText={(value) => update('fullName', value)}
              placeholder="Your full name"
              autoCapitalize="words"
              error={errors.fullName}
            />
            <DateField
              label="Date of birth"
              required
              value={form.dateOfBirth}
              onChange={(value) => update('dateOfBirth', value)}
              error={errors.dateOfBirth}
              placeholder="Select date of birth"
            />
            <InputField
              label="Age"
              required
              value={form.age}
              onChangeText={(value) => update('age', value.replace(/[^\d]/g, ''))}
              placeholder="Years"
              keyboardType="number-pad"
              error={errors.age}
              helperText={
                form.dateOfBirth ? 'Filled from your date of birth. You can adjust it.' : undefined
              }
            />
            <ChipSelector
              label="Gender"
              required
              options={GENDER_OPTIONS}
              selectedValue={form.gender}
              onSelect={(value) => update('gender', value)}
              error={errors.gender}
            />
            <SelectField
              label="Blood group"
              required
              value={form.bloodGroup}
              placeholder="Select blood group"
              options={BLOOD_GROUPS}
              onSelect={(value) => update('bloodGroup', value)}
              error={errors.bloodGroup}
            />
          </FormSection>

          <FormSection
            icon={<Activity size={18} color={COLORS.primary} />}
            title="Physical Information"
          >
            <InputField
              label="Weight"
              required
              value={form.weight}
              onChangeText={(value) => update('weight', sanitizeDecimal(value))}
              placeholder="0"
              keyboardType="decimal-pad"
              error={errors.weight}
              rightElement={<Unit label="kg" />}
            />
            <InputField
              label="Height"
              required
              value={form.height}
              onChangeText={(value) => update('height', sanitizeDecimal(value))}
              placeholder="0"
              keyboardType="decimal-pad"
              error={errors.height}
              rightElement={<Unit label="cm" />}
            />
            <Text style={styles.bpLabel}>
              Blood pressure (mmHg) <Text style={styles.required}>*</Text>
            </Text>
            <View style={styles.bpRow}>
              <InputField
                style={styles.bpField}
                label="Systolic"
                required
                value={form.systolic}
                onChangeText={(value) => update('systolic', value.replace(/[^\d]/g, ''))}
                placeholder="120"
                keyboardType="number-pad"
                error={errors.systolic}
              />
              <InputField
                style={styles.bpField}
                label="Diastolic"
                required
                value={form.diastolic}
                onChangeText={(value) => update('diastolic', value.replace(/[^\d]/g, ''))}
                placeholder="80"
                keyboardType="number-pad"
                error={errors.diastolic}
              />
            </View>
          </FormSection>

          <FormSection icon={<MapPin size={18} color={COLORS.primary} />} title="Address Information">
            <InputField
              label="Address"
              required
              value={form.address}
              onChangeText={(value) => update('address', value)}
              placeholder="Street, city, and postal code"
              multiline
              error={errors.address}
            />
          </FormSection>

          <FormSection
            icon={<Phone size={18} color={COLORS.primary} />}
            title="Emergency Contacts"
            subtitle="Contact 1 is required. Contact 2 is optional."
          >
            <Text style={styles.contactLabel}>Emergency contact 1</Text>
            <InputField
              label="Full name"
              required
              value={form.ec1Name}
              onChangeText={(value) => update('ec1Name', value)}
              placeholder="Contact name"
              autoCapitalize="words"
              error={errors.ec1Name}
            />
            <SelectField
              label="Relationship"
              required
              value={form.ec1Relationship}
              placeholder="Select relationship"
              options={RELATIONSHIPS}
              onSelect={(value) => update('ec1Relationship', value)}
              error={errors.ec1Relationship}
            />
            <InputField
              label="Phone number"
              required
              value={form.ec1Phone}
              onChangeText={(value) => update('ec1Phone', value)}
              placeholder="Phone number"
              keyboardType="phone-pad"
              error={errors.ec1Phone}
            />

            <Text style={styles.contactLabel}>Emergency contact 2</Text>
            <InputField
              label="Full name"
              value={form.ec2Name}
              onChangeText={(value) => update('ec2Name', value)}
              placeholder="Contact name"
              autoCapitalize="words"
              error={errors.ec2Name}
            />
            <SelectField
              label="Relationship"
              value={form.ec2Relationship}
              placeholder="Select relationship"
              options={RELATIONSHIPS}
              onSelect={(value) => update('ec2Relationship', value)}
              error={errors.ec2Relationship}
            />
            <InputField
              label="Phone number"
              value={form.ec2Phone}
              onChangeText={(value) => update('ec2Phone', value)}
              placeholder="Phone number"
              keyboardType="phone-pad"
              error={errors.ec2Phone}
            />
          </FormSection>
        </ScrollView>

        <View style={styles.footer}>
          {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}
          <Button title="Save & Continue" onPress={onSave} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  kicker: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primary,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  title: {
    ...TYPOGRAPHY.h1,
    marginTop: SPACING.xs,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
  },
  demoRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  demoHalfBtn: {
    flex: 1,
  },
  progressCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  progressLabel: {
    ...TYPOGRAPHY.bodyMedium,
  },
  progressValue: {
    color: COLORS.secondaryDark,
    fontWeight: '700',
  },
  track: {
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: COLORS.secondaryFill,
    borderRadius: RADIUS.full,
  },
  bpLabel: {
    ...TYPOGRAPHY.label,
    marginBottom: SPACING.sm,
  },
  required: {
    color: COLORS.danger,
  },
  bpRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  bpField: {
    flex: 1,
  },
  unit: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  contactLabel: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  submitError: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
}));
