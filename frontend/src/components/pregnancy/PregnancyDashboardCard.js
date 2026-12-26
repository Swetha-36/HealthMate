import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { ArrowRight, Baby, Sparkles } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { WEEKLY_MILESTONES_42 } from '../../constants/pregnancyClinicalData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { isFemaleGender } from '../../utils/pregnancyEngine';
import { pregnancyService } from '../../services/pregnancyService';
import { useAppData } from '../../hooks/useAppData';
import CareSurface from '../common/CareSurface';
import PregnancySetupModal from './PregnancySetupModal';

export default function PregnancyDashboardCard({ navigation }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { profile, pregnancyProfile, refreshPregnancyProfile } = useAppData();

  const [setupVisible, setSetupVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  // Strict female-only gate: zero pregnancy UI rendered for male or unset profiles on Home.
  if (!isFemaleGender(profile?.gender)) {
    return null;
  }

  const isActive = Boolean(pregnancyProfile?.isActive);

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

  if (isActive) {
    const week = pregnancyProfile.currentWeek || 12;
    const progressPct = Math.min(100, Math.round((week / 40) * 100));
    const milestone = WEEKLY_MILESTONES_42[week] || WEEKLY_MILESTONES_42[12];

    return (
      <View style={[styles.heroWrap, depthEnabled && LAYER_STYLES.overview]}>
        <CareSurface variant="home" radius={RADIUS.lg} />
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <Baby size={14} color={COLORS.tealOnDark} />
            <Text style={styles.heroBadgeText}>
              {pregnancyProfile.trimesterLabel.toUpperCase()}
            </Text>
          </View>
          <View style={styles.eddPill}>
            <Text style={styles.eddText}>{pregnancyProfile.daysRemaining}d to EDD</Text>
          </View>
        </View>

        <Text style={styles.heroTitle}>
          Week {week} {week <= 40 ? 'of 40' : '(Post-Term)'}
        </Text>
        <Text style={styles.heroSub}>
          Baby size: {milestone.size} • {milestone.milestone}
        </Text>

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progressPct}%` }]} />
        </View>

        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => navigation.navigate('PregnancyCareHub')}
          accessibilityRole="button"
          accessibilityLabel="Open Pregnancy Care & Maternity Hub"
          style={styles.heroBtn}
        >
          <Sparkles size={14} color={COLORS.navyDark} />
          <Text style={styles.heroBtnText}>Open Care Hub</Text>
          <ArrowRight size={14} color={COLORS.navyDark} />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      <View style={[styles.inviteCard, depthEnabled && LAYER_STYLES.card]}>
        <View style={[styles.inviteIcon, depthEnabled && LAYER_STYLES.tileMint]}>
          <Baby size={18} color={COLORS.primary} />
        </View>
        <View style={styles.inviteBody}>
          <Text style={styles.inviteTitle}>I am pregnant</Text>
          <Text style={styles.inviteSub} numberOfLines={2}>
            Turn on 42-week maternity milestones, visits & triage
          </Text>
        </View>
        <Switch
          value={false}
          onValueChange={(val) => {
            if (val) setSetupVisible(true);
          }}
          accessibilityLabel="Turn on Pregnancy Care Mode"
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <PregnancySetupModal
        visible={setupVisible}
        initialProfile={pregnancyProfile}
        saving={saving}
        onClose={() => setSetupVisible(false)}
        onSave={handleSaveSetup}
      />
    </>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  heroWrap: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    overflow: 'hidden',
    position: 'relative',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.tealOnDark,
  },
  eddPill: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  eddText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textOnDark,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textOnDark,
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12.5,
    color: COLORS.textMutedOnDark,
    lineHeight: 18,
    marginTop: 4,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.navyMuted,
    marginTop: SPACING.md,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: COLORS.tealProgress,
  },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.selectedTime,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    minHeight: 38,
  },
  heroBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  inviteCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  inviteIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteBody: {
    flex: 1,
    minWidth: 0,
  },
  inviteTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  inviteSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
}));
