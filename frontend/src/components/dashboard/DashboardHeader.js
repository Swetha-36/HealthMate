import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell, HeartPulse } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import ProfileAvatar from '../profile/ProfileAvatar';
import ServicesMenuButton from '../services/ServicesMenuButton';

export default function DashboardHeader({
  profile,
  unreadCount = 0,
  onPressMenu,
  onPressNotifications,
  onPressProfile,
  careModeToggle = null,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.wordmarkRow}>
          {onPressMenu ? <ServicesMenuButton onPress={onPressMenu} /> : null}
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
              size={44}
            />
          </TouchableOpacity>
        </View>
      </View>

      {careModeToggle ? <View style={styles.toggleRow}>{careModeToggle}</View> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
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
    maxWidth: 1160, width: '100%', alignSelf: 'center',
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
    backgroundColor: COLORS.primaryFill,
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
  toggleRow: {
    marginTop: SPACING.sm + 2,
    maxWidth: 1160,
    width: '100%',
    alignSelf: 'center',
  },
  iconBtn: {
    width: 44,
    height: 44,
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
    backgroundColor: COLORS.dangerFill,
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
}));
