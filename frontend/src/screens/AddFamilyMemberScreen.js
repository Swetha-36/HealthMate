import React, { useEffect, useMemo, useState } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, ShieldCheck, Trash2 } from 'lucide-react-native';
import { BLOOD_GROUPS, GENDERS, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  FAMILY_RELATIONSHIPS,
  FAMILY_ROLES,
  familyService,
  PERMISSION_SCOPES,
} from '../services/familyService';
import { calculateAge } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import ProfileAvatar from '../components/profile/ProfileAvatar';
import FamilyPermissionRow from '../components/family/FamilyPermissionRow';

export default function AddFamilyMemberScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { familySnapshot, refreshAll } = useAppData();
  const editMemberId = route?.params?.memberId || null;
  const existingMember = useMemo(
    () => (familySnapshot?.members || []).find((m) => m.id === editMemberId) || null,
    [familySnapshot, editMemberId]
  );
  const isEditing = Boolean(existingMember);
  const isPrimarySelf = existingMember?.patientId === 'patient_primary';

  const [form, setForm] = useState({
    fullName: '',
    relationship: 'Mother',
    role: 'Dependent',
    dateOfBirth: '',
    gender: 'Female',
    phone: '',
    email: '',
    photoUri: null,
    bloodGroup: 'O+',
    height: '',
    weight: '',
    address: '',
    allergies: '',
    conditions: '',
    emergencyInstructions: '',
    emergencyContactName: '',
    emergencyContactRelation: 'Family Caregiver',
    emergencyContactPhone: '',
  });

  // Explicit opt-in defaults: do NOT auto-grant sensitive medical record access
  const [permissions, setPermissions] = useState({
    consentGranted: true,
    viewProfile: true,
    viewEmergencyCard: true,
    viewMedicines: false,
    manageMedicines: false,
    viewAlerts: false,
    viewMedicalRecords: false,
  });

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function hydrateEdit() {
      if (!existingMember) return;
      const allProfiles = await familyService.getAllPatientProfiles();
      const raw = allProfiles.find((p) => p.id === existingMember.patientId) || existingMember.profile;
      if (!active || !raw) return;

      setForm({
        fullName: raw.fullName || '',
        relationship: existingMember.relationship || 'Other',
        role: existingMember.role || 'Member',
        dateOfBirth: raw.dateOfBirth || '',
        gender: raw.gender || 'Female',
        phone: raw.phone || '',
        email: raw.email || '',
        photoUri: raw.photoUri || null,
        bloodGroup: raw.bloodGroup || 'O+',
        height: raw.height ? String(raw.height) : '',
        weight: raw.weight ? String(raw.weight) : '',
        address: raw.address || '',
        allergies: raw.allergies || '',
        conditions: raw.conditions || '',
        emergencyInstructions: raw.emergencyInstructions || '',
        emergencyContactName: raw.emergencyContactName || '',
        emergencyContactRelation: raw.emergencyContactRelation || '',
        emergencyContactPhone: raw.emergencyContactPhone || '',
      });
    }
    hydrateEdit();
    return () => {
      active = false;
    };
  }, [existingMember]);

  const computedAge = useMemo(() => calculateAge(form.dateOfBirth), [form.dateOfBirth]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: null }));
    }
  };

  const togglePermission = (scopeKey, value) => {
    setPermissions((prev) => {
      const next = { ...prev, [scopeKey]: value };
      if (scopeKey === 'manageMedicines' && value) next.viewMedicines = true;
      if (scopeKey === 'viewMedicines' && !value) next.manageMedicines = false;
      return next;
    });
  };

  const handlePickPhoto = async (source) => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera Permission Needed', 'Allow camera access to take a profile photo.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.75,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          updateField('photoUri', res.assets[0].uri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Photo Library Permission Needed',
            'Allow photo library access to select a photo.'
          );
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.75,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          updateField('photoUri', res.assets[0].uri);
        }
      }
    } catch (err) {
      Alert.alert('Photo Error', err.message || 'Could not select image.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (isEditing) {
        await familyService.updateFamilyMember(existingMember.id, form);
      } else {
        await familyService.addFamilyMember(form, permissions);
      }
      await refreshAll();
      Alert.alert(
        isEditing ? 'Member Updated' : 'Family Member Added',
        `${form.fullName} has been saved with a dedicated patient profile.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      if (err.validationErrors) {
        setErrors(err.validationErrors);
        Alert.alert('Check Required Fields', 'Please fix the highlighted inputs.');
      } else {
        Alert.alert('Save Failed', err.message || 'Unable to save family member.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title={isEditing ? 'Edit Family Member' : 'Add Family Member'}
        subtitle="Dedicated patient profile • Mandatory fields marked *"
        onBack={() => navigation.goBack()}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Photo Picker */}
          <Card style={styles.photoCard}>
            <ProfileAvatar uri={form.photoUri} name={form.fullName} size={74} />
            <View style={styles.photoActions}>
              <Text style={TYPOGRAPHY.h3}>Profile Photo</Text>
              <View style={styles.photoBtnRow}>
                <TouchableOpacity
                  onPress={() => handlePickPhoto('library')}
                  style={styles.photoBtn}
                >
                  <ImagePlus size={14} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Choose Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handlePickPhoto('camera')}
                  style={styles.photoBtn}
                >
                  <Camera size={14} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Camera</Text>
                </TouchableOpacity>
                {form.photoUri ? (
                  <TouchableOpacity
                    onPress={() => updateField('photoUri', null)}
                    style={[styles.photoBtn, styles.removePhotoBtn]}
                  >
                    <Trash2 size={14} color={COLORS.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </Card>

          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Family Role & Identity</Text>

            <CustomInput
              label="Full Name"
              required
              value={form.fullName}
              onChangeText={(v) => updateField('fullName', v)}
              placeholder="e.g. Martha Vance"
              error={errors.fullName}
            />

            {!isPrimarySelf ? (
              <>
                <ChipSelector
                  label="Relationship *"
                  options={FAMILY_RELATIONSHIPS.filter((r) => r !== 'Self')}
                  value={form.relationship}
                  onChange={(v) => updateField('relationship', v)}
                />
                {errors.relationship ? (
                  <Text style={styles.errText}>{errors.relationship}</Text>
                ) : null}

                <ChipSelector
                  label="Family Role *"
                  options={FAMILY_ROLES}
                  value={form.role}
                  onChange={(v) => updateField('role', v)}
                />
                {errors.role ? <Text style={styles.errText}>{errors.role}</Text> : null}
              </>
            ) : null}

            <CustomInput
              label="Date of Birth (YYYY-MM-DD)"
              required
              value={form.dateOfBirth}
              onChangeText={(v) => updateField('dateOfBirth', v)}
              placeholder="1958-04-12"
              error={errors.dateOfBirth}
              helper={
                computedAge !== null
                  ? `Calculated Age: ${computedAge} years`
                  : 'Enter birth date to auto-calculate age'
              }
            />

            <ChipSelector
              label="Gender *"
              options={GENDERS}
              value={form.gender}
              onChange={(v) => updateField('gender', v)}
            />
            {errors.gender ? <Text style={styles.errText}>{errors.gender}</Text> : null}
          </Card>

          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Contact & Physical Info</Text>

            <CustomInput
              label="Phone Number"
              required
              value={form.phone}
              onChangeText={(v) => updateField('phone', v)}
              keyboardType="phone-pad"
              placeholder="+1 (555) 234-5678"
              error={errors.phone}
            />

            <CustomInput
              label="Email Address"
              value={form.email}
              onChangeText={(v) => updateField('email', v)}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Optional patient email"
              error={errors.email}
            />

            <View style={styles.rowTwo}>
              <View style={styles.half}>
                <CustomInput
                  label="Height (cm)"
                  value={form.height}
                  onChangeText={(v) => updateField('height', v)}
                  keyboardType="numeric"
                  placeholder="168"
                  error={errors.height}
                />
              </View>
              <View style={styles.half}>
                <CustomInput
                  label="Weight (kg)"
                  value={form.weight}
                  onChangeText={(v) => updateField('weight', v)}
                  keyboardType="numeric"
                  placeholder="68"
                  error={errors.weight}
                />
              </View>
            </View>

            <CustomInput
              label="Home Address"
              value={form.address}
              onChangeText={(v) => updateField('address', v)}
              multiline
              placeholder="Street, apartment, city"
            />
          </Card>

          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Medical & Emergency Details</Text>

            <ChipSelector
              label="Blood Group *"
              options={BLOOD_GROUPS}
              value={form.bloodGroup}
              onChange={(v) => updateField('bloodGroup', v)}
            />
            {errors.bloodGroup ? <Text style={styles.errText}>{errors.bloodGroup}</Text> : null}

            <CustomInput
              label="Known Allergies"
              value={form.allergies}
              onChangeText={(v) => updateField('allergies', v)}
              placeholder="e.g. Penicillin, Aspirin (or None)"
            />

            <CustomInput
              label="Existing Conditions"
              value={form.conditions}
              onChangeText={(v) => updateField('conditions', v)}
              placeholder="e.g. Hypertension, Type 2 Diabetes"
            />

            <CustomInput
              label="Emergency Instructions"
              value={form.emergencyInstructions}
              onChangeText={(v) => updateField('emergencyInstructions', v)}
              multiline
              placeholder="Important instructions for responders"
            />

            <CustomInput
              label="Emergency Contact Name"
              required
              value={form.emergencyContactName}
              onChangeText={(v) => updateField('emergencyContactName', v)}
              placeholder="Full name"
              error={errors.emergencyContactName}
            />

            <CustomInput
              label="Emergency Contact Relation"
              value={form.emergencyContactRelation}
              onChangeText={(v) => updateField('emergencyContactRelation', v)}
              placeholder="e.g. Spouse, Son, Daughter"
            />

            <CustomInput
              label="Emergency Contact Phone"
              required
              value={form.emergencyContactPhone}
              onChangeText={(v) => updateField('emergencyContactPhone', v)}
              keyboardType="phone-pad"
              placeholder="+1 (555) 234-8910"
              error={errors.emergencyContactPhone}
            />
          </Card>

          {!isEditing ? (
            <Card style={styles.sectionCard}>
              <View style={styles.consentHeader}>
                <ShieldCheck size={18} color={COLORS.primary} />
                <Text style={styles.sectionTitleNoMargin}>Explicit Patient Access Consent</Text>
              </View>
              <Text style={styles.consentHelp}>
                Being a family admin does not automatically grant access to medicines or clinical
                records. Choose only the scopes this patient authorizes:
              </Text>

              {PERMISSION_SCOPES.map((scope, idx) => (
                <FamilyPermissionRow
                  key={scope.key}
                  scope={scope}
                  value={permissions[scope.key]}
                  onValueChange={(v) => togglePermission(scope.key, v)}
                  isLast={idx === PERMISSION_SCOPES.length - 1}
                />
              ))}
            </Card>
          ) : null}

          <PrimaryButton
            title={isEditing ? 'Save Member Profile' : 'Create Member Profile'}
            loading={saving}
            onPress={handleSave}
          />
        </ScrollView>
      </KeyboardAvoidingView>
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
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
    gap: SPACING.lg,
  },
  photoActions: {
    flex: 1,
  },
  photoBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  removePhotoBtn: {
    backgroundColor: COLORS.dangerBg,
  },
  photoBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  sectionCard: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    marginBottom: SPACING.md,
  },
  sectionTitleNoMargin: {
    ...TYPOGRAPHY.h2,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  half: {
    flex: 1,
  },
  errText: {
    fontSize: 12,
    color: COLORS.danger,
    marginTop: -6,
    marginBottom: SPACING.md,
  },
  consentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  consentHelp: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 17,
    marginBottom: SPACING.sm,
  },
}));
