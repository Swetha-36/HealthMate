import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, HeartPulse, Stethoscope } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { COLORS, ICON_SIZES, LAYER_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { getGreeting } from '../../utils/dateUtils';
import { DASHBOARD_HERO_DOCTOR } from '../../utils/doctorMedia';
import ProfileAvatar from '../profile/ProfileAvatar';

export default function DashboardHeader({
  profile,
  unreadCount = 0,
  onPressNotifications,
  onPressProfile,
}) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const depthEnabled = isVisualDepthEnabled();

  const firstName = profile?.fullName
    ? profile.fullName.trim().split(/\s+/)[0]
    : 'Eleanor';
  const greeting = getGreeting();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.wordmarkRow}>
          <View style={[styles.mark, depthEnabled && LAYER_STYLES.btnPrimary]}>
            <HeartPulse size={ICON_SIZES.sm + 1} color={COLORS.textInverse} />
          </View>
          <Text style={styles.wordmark}>MediConnect</Text>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={onPressNotifications}
            style={[styles.iconBtn, depthEnabled && styles.iconBtnDepth]}
            accessibilityRole="button"
            accessibilityLabel={`Notifications, ${unreadCount} unread`}
          >
            <Bell size={ICON_SIZES.md} color={COLORS.textPrimary} />
            {unreadCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onPressProfile}
            accessibilityRole="button"
            accessibilityLabel="Open patient profile"
          >
            <ProfileAvatar
              uri={profile?.photoUri}
              name={profile?.fullName}
              size={40}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.heroCard, depthEnabled && styles.heroCardDepth]}>
        <View style={styles.heroCopy}>
          <Text style={TYPOGRAPHY.greeting}>
            {greeting}, {firstName}
          </Text>
          <Text style={styles.subtitle}>Your health, organized in one place.</Text>
        </View>

        <View style={styles.heroAvatarHalo} pointerEvents="none">
          {!heroImgFailed ? (
            <Image
              source={DASHBOARD_HERO_DOCTOR}
              style={styles.heroDoctorImage}
              resizeMode="cover"
              onError={() => setHeroImgFailed(true)}
              accessibilityLabel="Friendly female doctor avatar"
            />
          ) : (
            <View style={styles.heroAvatarFallback}>
              <Stethoscope size={28} color={COLORS.primary} />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mark: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: -0.3,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  iconBtnDepth: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.surface,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.depthMintRim,
    ...SHADOWS.tileRaised,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    color: COLORS.textInverse,
    fontSize: 10,
    fontWeight: '700',
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  heroCardDepth: {
    borderTopColor: COLORS.depthHighlight,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.depthMintRim,
    ...SHADOWS.tileRaised,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: 4,
  },
  heroAvatarHalo: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 2,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    flexShrink: 0,
  },
  heroDoctorImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primaryLight,
  },
  heroAvatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
