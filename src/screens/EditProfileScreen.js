import { useGuidedSections } from '../hooks/useGuidedSections';
import React, { useMemo, useState } from 'react';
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
import { Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { DEMO_PROFILE_TEMPLATE } from '../constants/demoData';
import { BLOOD_GROUPS, GENDERS, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { profileService } from '../services/profileService';
import { calculateAge } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import CustomInput from '../components/common/CustomInput';
import ChipSelector from '../components/common/ChipSelector';
import PrimaryButton from '../components/common/PrimaryButton';
import Card from '../components/common/Card';
import ProfileAvatar from '../components/profile/ProfileAvatar';

export default function EditProfileScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { scroll: guideScroll, target: guideTarget } = useGuidedSections('EditProfile');
  const { profile, refreshAll } = useAppData();

  const [form, setForm] = useState({
    id: profile?.id || 'patient_primary',
    fullName: profile?.fullName || DEMO_PROFILE_TEMPLATE.fullName,
    dateOfBirth: profile?.dateOfBirth || DEMO_PROFILE_TEMPLATE.dateOfBirth,
    gender: profile?.gender || DEMO_PROFILE_TEMPLATE.gender,
    phone: profile?.phone || DEMO_PROFILE_TEMPLATE.phone,
    email: profile?.email || DEMO_PROFILE_TEMPLATE.email,
    photoUri: profile?.photoUri || null,
    bloodGroup: profile?.bloodGroup || DEMO_PROFILE_TEMPLATE.bloodGroup,
    height: profile?.height ? String(profile.height) : DEMO_PROFILE_TEMPLATE.height,
    weight: profile?.weight ? String(profile.weight) : DEMO_PROFILE_TEMPLATE.weight,
    address: profile?.address || DEMO_PROFILE_TEMPLATE.address,
    emergencyContactName:
      profile?.emergencyContactName || DEMO_PROFILE_TEMPLATE.emergencyContactName,
    emergencyContactRelation:
      profile?.emergencyContactRelation || DEMO_PROFILE_TEMPLATE.emergencyContactRelation,
    emergencyContactPhone:
      profile?.emergencyContactPhone || DEMO_PROFILE_TEMPLATE.emergencyContactPhone,
    allergies: profile?.allergies || DEMO_PROFILE_TEMPLATE.allergies,
    conditions: profile?.conditions || DEMO_PROFILE_TEMPLATE.conditions,
    emergencyInstructions:
      profile?.emergencyInstructions || DEMO_PROFILE_TEMPLATE.emergencyInstructions,
  });

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const computedAge = useMemo(() => calculateAge(form.dateOfBirth), [form.dateOfBirth]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: null }));
    }
  };

  const handlePickPhoto = async (source) => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Camera Permission Needed',
            'Please allow camera access to take a profile photo.'
          );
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
            'Please allow photo library access to choose a profile image.'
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
      Alert.alert('Photo Error', err.message || 'Could not select profile image.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await profileService.saveProfile(form);
      await refreshAll();
      Alert.alert('Profile Saved', 'Your medical profile has been updated.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      if (err.validationErrors) {
        setErrors(err.validationErrors);
        Alert.alert('Check Form Fields', 'Please correct the highlighted fields.');
      } else {
        Alert.alert('Save Failed', err.message || 'Unable to save profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Edit Patient Profile"
        subtitle="Mandatory fields are marked with *"
        onBack={() => navigation.goBack()}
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
          <Card style={styles.photoCard}>
            <ProfileAvatar uri={form.photoUri} name={form.fullName} size={78} />
            <View style={styles.photoActions}>
              <Text style={TYPOGRAPHY.h3}>Profile Photo</Text>
              <Text style={styles.photoHint}>
                Displayed on your dashboard and Emergency Medical Card.
              </Text>
              <View style={styles.photoBtnRow}>
                <TouchableOpacity
                  onPress={() => handlePickPhoto('library')}
                  style={styles.photoBtn}
                >
                  <ImagePlus size={15} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Gallery</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handlePickPhoto('camera')}
                  style={styles.photoBtn}
                >
                  <Camera size={15} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Camera</Text>
                </TouchableOpacity>
                {form.photoUri ? (
                  <TouchableOpacity
                    onPress={() => updateField('photoUri', null)}
                    style={[styles.photoBtn, styles.removePhotoBtn]}
                  >
                    <Trash2 size={15} color={COLORS.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </Card>

          <Text {...guideTarget(0, styles.sectionHeading)}>Personal Information</Text>
          <Card style={styles.sectionCard}>
            <CustomInput
              label="Full Name"
              required
              value={form.fullName}
              onChangeText={(v) => updateField('fullName', v)}
              placeholder="e.g. Eleanor Vance"
              error={errors.fullName}
            />

            <CustomInput
              label="Date of Birth"
              required
              value={form.dateOfBirth}
              onChangeText={(v) => updateField('dateOfBirth', v)}
              placeholder="YYYY-MM-DD"
              helperText={
                computedAge !== null
                  ? `Calculated Age: ${computedAge} years`
                  : 'Use YYYY-MM-DD format (e.g. 1958-04-12)'
              }
              error={errors.dateOfBirth}
            />

            <ChipSelector
              label="Gender"
              required
              options={GENDERS}
              selectedValue={form.gender}
              onSelect={(v) => updateField('gender', v)}
              error={errors.gender}
            />

            <CustomInput
              label="Phone Number"
              required
              value={form.phone}
              onChangeText={(v) => updateField('phone', v)}
              placeholder="+1 (555) 123-4567"
              keyboardType="phone-pad"
              error={errors.phone}
            />

            <CustomInput
              label="Email Address"
              value={form.email}
              onChangeText={(v) => updateField('email', v)}
              placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.email}
            />

            <CustomInput
              label="Address"
              value={form.address}
              onChangeText={(v) => updateField('address', v)}
              placeholder="Street, Apt, City"
              multiline
              style={{ marginBottom: 0 }}
            />
          </Card>

          <Text {...guideTarget(1, styles.sectionHeading)}>Clinical Details</Text>
          <Card style={styles.sectionCard}>
            <ChipSelector
              label="Blood Group"
              required
              options={BLOOD_GROUPS}
              selectedValue={form.bloodGroup}
              onSelect={(v) => updateField('bloodGroup', v)}
              error={errors.bloodGroup}
            />

            <View style={styles.twoCol}>
              <CustomInput
                label="Height (cm)"
                value={form.height}
                onChangeText={(v) => updateField('height', v)}
                placeholder="162"
                keyboardType="numeric"
                error={errors.height}
                style={styles.colInput}
              />
              <CustomInput
                label="Weight (kg)"
                value={form.weight}
                onChangeText={(v) => updateField('weight', v)}
                placeholder="66"
                keyboardType="numeric"
                error={errors.weight}
                style={styles.colInput}
              />
            </View>

            <CustomInput
              label="Known Allergies"
              value={form.allergies}
              onChangeText={(v) => updateField('allergies', v)}
              placeholder="e.g. Penicillin, Sulfa drugs"
              multiline
            />

            <CustomInput
              label="Existing Medical Conditions"
              value={form.conditions}
              onChangeText={(v) => updateField('conditions', v)}
              placeholder="e.g. Type 2 Diabetes, Hypertension"
              multiline
            />

            <CustomInput
              label="Emergency Medical Instructions"
              value={form.emergencyInstructions}
              onChangeText={(v) => updateField('emergencyInstructions', v)}
              placeholder="Important instructions shown on your Emergency Card"
              multiline
              style={{ marginBottom: 0 }}
            />
          </Card>

          <Text {...guideTarget(2, styles.sectionHeading)}>Emergency Contact</Text>
          <Card style={styles.sectionCard}>
            <CustomInput
              label="Emergency Contact Name"
              required
              value={form.emergencyContactName}
              onChangeText={(v) => updateField('emergencyContactName', v)}
              placeholder="e.g. David Vance"
              error={errors.emergencyContactName}
            />

            <CustomInput
              label="Relationship"
              value={form.emergencyContactRelation}
              onChangeText={(v) => updateField('emergencyContactRelation', v)}
              placeholder="e.g. Son, Spouse, Caregiver"
            />

            <CustomInput
              label="Emergency Contact Phone"
              required
              value={form.emergencyContactPhone}
              onChangeText={(v) => updateField('emergencyContactPhone', v)}
              placeholder="+1 (555) 234-8910"
              keyboardType="phone-pad"
              error={errors.emergencyContactPhone}
              style={{ marginBottom: 0 }}
            />
          </Card>

          <PrimaryButton
            title="Save Patient Profile"
            onPress={handleSave}
            loading={saving}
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
    marginBottom: SPACING.xl,
  },
  photoActions: {
    flex: 1,
    marginLeft: SPACING.lg,
  },
  photoHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: SPACING.sm,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  sectionHeading: {
    ...TYPOGRAPHY.overline,
    marginBottom: SPACING.sm,
    marginLeft: 4,
  },
  sectionCard: {
    marginBottom: SPACING.xl,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  colInput: {
    flex: 1,
  },
}));
