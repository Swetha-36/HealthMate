import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, HeartPulse } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { getGreeting } from '../../utils/dateUtils';
import Avatar from '../profile/Avatar';

export default function DashboardHeader({
  profile,
  unreadCount = 0,
  onPressNotifications,
  onPressProfile,
}) {
  const firstName = profile?.fullName ? profile.fullName.trim().split(/\s+/)[0] : 'Patient';
  const greeting = getGreeting();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logoMark}>
            <HeartPulse size={20} color={COLORS.textInverse} />
          </View>
          <View>
            <Text style={styles.brandTitle}>MediConnect</Text>
            <Text style={styles.brandTag}>Patient Care</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={onPressNotifications}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={`Notifications, ${unreadCount} unread`}
          >
            <Bell size={21} color={COLORS.textPrimary} />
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
            <Avatar uri={profile?.photoUri} name={profile?.fullName} size={42} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.greetingWrap}>
        <Text style={TYPOGRAPHY.hero}>
          {greeting}, {firstName}
        </Text>
        <Text style={styles.subtitle}>
          Stay on track with your daily medicines and upcoming care.
        </Text>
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: -0.2,
  },
  brandTag: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.secondaryDark,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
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
  greetingWrap: {
    marginTop: 2,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: 4,
  },
});
