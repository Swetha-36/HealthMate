import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Baby, ChevronRight, Sparkles } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { isFemaleGender, isMaleGender } from '../../utils/pregnancyEngine';
import { profileService } from '../../services/profileService';
import { pregnancyService } from '../../services/pregnancyService';
import { useAppData } from '../../hooks/useAppData';
import ConfirmationDialog from '../common/ConfirmationDialog';
import PrimaryButton from '../common/PrimaryButton';
import PregnancySetupModal from './PregnancySetupModal';

const QUICK_GENDERS = ['Female', 'Male', 'Prefer not to say'];

export default function PregnancyProfileCard({ navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { profile, pregnancyProfile, refreshAll, refreshPregnancyProfile } = useAppData();

  const [setupVisible, setSetupVisible] = useState(false);
  const [confirmOffVisible, setConfirmOffVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  // Strict female-only gate: render NOTHING for male profiles.
  if (isMaleGender(profile?.gender)) {
    return null;
  }

  const handleQuickGender = async (gender) => {
    if (!profile) return;
    setSaving(true);
    try {
      await profileService.saveProfile({ ...profile, gender }, { notifyChange: false });
      await refreshAll();
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not update gender.');
    } finally {
      setSaving(false);
    }
  };

  // Unset gender: show unobtrusive optional selector (no pregnancy toggle yet).
  if (!isFemaleGender(profile?.gender)) {
    return (
      <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
        <Text style={styles.unsetTitle}>Optional Profile Detail: Gender</Text>
        <Text style={styles.unsetSub}>
          Set your gender to personalize care features tailored to you.
        </Text>
        <View style={styles.genderRow}>
          {QUICK_GENDERS.map((g) => (
            <TouchableOpacity
              key={g}
              disabled={saving}
              onPress={() => handleQuickGender(g)}
              style={styles.genderPill}
              accessibilityRole="button"
              accessibilityLabel={`Set gender to ${g}`}
            >
              <Text style={styles.genderPillText}>{g}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  const isActive = Boolean(pregnancyProfile?.isActive);

  const handleToggle = (nextVal) => {
    if (nextVal) {
      setSetupVisible(true);
    } else {
      setConfirmOffVisible(true);
    }
  };

  const handleSaveSetup = async (payload) => {
    setSaving(true);
    try {
      await pregnancyService.saveProfile(payload);
      await refreshPregnancyProfile();
      setSetupVisible(false);
    } catch (err) {
      Alert.alert('Could Not Activate', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    setSaving(true);
    try {
      await pregnancyService.saveProfile({
        isActive: false,
        rhStatus: pregnancyProfile?.rhStatus || 'Not sure',
        isHighRisk: Boolean(pregnancyProfile?.isHighRisk),
      });
      await refreshPregnancyProfile();
      setConfirmOffVisible(false);
    } catch (err) {
      Alert.alert('Could Not Update', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <View style={[styles.card, isActive && styles.cardActive, depthEnabled && LAYER_STYLES.card]}>
        <View style={styles.topRow}>
          <View style={[styles.iconBox, depthEnabled && LAYER_STYLES.tileMint]}>
            <Baby size={19} color={COLORS.primary} />
          </View>
          <View style={styles.metaCol}>
            <Text style={TYPOGRAPHY.h3}>I am pregnant</Text>
            <Text style={styles.subText}>
              {isActive
                ? `Week ${pregnancyProfile.currentWeek} • ${pregnancyProfile.trimesterLabel}`
                : 'Enable 42-week maternity tracking & care guide'}
            </Text>
          </View>
          <Switch
            value={isActive}
            onValueChange={handleToggle}
            accessibilityLabel="I am pregnant toggle"
            trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
            thumbColor={COLORS.primary}
          />
        </View>

        {isActive ? (
          <View style={styles.activeBody}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryText}>
                {pregnancyProfile.daysRemaining} days to EDD ({pregnancyProfile.eddDate || '—'})
              </Text>
              <TouchableOpacity
                onPress={() => setSetupVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit gestational week and details"
              >
                <Text style={styles.editLink}>Edit Week</Text>
              </TouchableOpacity>
            </View>
            <PrimaryButton
              title="Open Maternity Care Hub"
              size="sm"
              icon={<Sparkles size={15} color={COLORS.textInverse} />}
              onPress={() => navigation.navigate('PregnancyCareHub')}
            />
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => setSetupVisible(true)}
            style={styles.setupHintRow}
            accessibilityRole="button"
          >
            <Text style={styles.setupHintText}>Set gestational week, due date & reminders</Text>
            <ChevronRight size={15} color={COLORS.primary} />
          </TouchableOpacity>
        )}
      </View>

      <PregnancySetupModal
        visible={setupVisible}
        initialProfile={pregnancyProfile}
        saving={saving}
        onClose={() => setSetupVisible(false)}
        onSave={handleSaveSetup}
      />

      <ConfirmationDialog
        visible={confirmOffVisible}
        title="Turn off Pregnancy Mode?"
        message="Your logged history will be safely archived."
        confirmLabel="Turn Off"
        confirmVariant="primary"
        loading={saving}
        onCancel={() => setConfirmOffVisible(false)}
        onConfirm={handleDeactivate}
      />
    </>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.mintBorder,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaCol: {
    flex: 1,
    minWidth: 0,
  },
  subText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  activeBody: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.mintBorder,
    gap: SPACING.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  summaryText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  editLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  setupHintRow: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  setupHintText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  unsetTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  unsetSub: {
    ...TYPOGRAPHY.caption,
    marginTop: 3,
    marginBottom: SPACING.sm,
  },
  genderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genderPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  genderPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
}));
