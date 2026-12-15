import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, HeartPulse } from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { getGreeting } from '../../utils/dateUtils';
import ProfileAvatar from '../profile/ProfileAvatar';

export default function DashboardHeader({
  profile,
  unreadCount = 0,
  onPressNotifications,
  onPressProfile,
}) {
  const firstName = profile?.fullName
    ? profile.fullName.trim().split(/\s+/)[0]
    : 'Eleanor';
  const greeting = getGreeting();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.wordmarkRow}>
          <View style={styles.mark}>
            <HeartPulse size={ICON_SIZES.sm + 1} color={COLORS.textInverse} />
          </View>
          <Text style={styles.wordmark}>MediConnect</Text>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={onPressNotifications}
            style={styles.iconBtn}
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

      <View style={styles.greetingBlock}>
        <Text style={TYPOGRAPHY.greeting}>
          {greeting}, {firstName}
        </Text>
        <Text style={styles.subtitle}>Your health, organized in one place.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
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
  greetingBlock: {
    marginTop: 2,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: 3,
  },
});
