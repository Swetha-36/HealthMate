import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Droplet, Lock, Pill, ShieldCheck } from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';
import ProfileAvatar from '../profile/ProfileAvatar';

export default function FamilyMemberCard({ item, onPress }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const {
    profile,
    relationship,
    role,
    accessFlags,
    activeMedicines = [],
    todaySchedule = [],
    adherence,
    alerts = [],
  } = item;

  const takenCount = todaySchedule.filter((d) => d.displayStatus === 'Taken').length;
  const totalToday = todaySchedule.length;
  const missedCount = alerts.filter((a) => a.type === 'MISSED').length;
  const pendingCount = alerts.filter((a) => a.type === 'DUE' || a.type === 'SNOOZED').length;

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        <ProfileAvatar
          uri={profile?.photoUri}
          name={profile?.fullName}
          size={50}
        />

        <View style={styles.infoCol}>
          <View style={styles.nameLine}>
            <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
              {profile?.fullName || 'Family Member'}
            </Text>
            <View style={styles.rolePill}>
              <Text style={styles.roleText}>{role}</Text>
            </View>
          </View>

          <Text style={styles.metaText} numberOfLines={1}>
            {relationship}
            {accessFlags.viewProfile && profile?.age !== null && profile?.age !== undefined
              ? ` • ${profile.age} yrs`
              : ''}
            {accessFlags.viewProfile && profile?.gender ? ` • ${profile.gender}` : ''}
          </Text>
        </View>

        {accessFlags.viewEmergencyCard && profile?.bloodGroup ? (
          <View style={styles.bloodBadge}>
            <Droplet size={12} color={COLORS.danger} />
            <Text style={styles.bloodText}>{profile.bloodGroup}</Text>
          </View>
        ) : null}

        <ChevronRight size={ICON_SIZES.md} color={COLORS.textMuted} />
      </View>

      <View style={styles.divider} />

      {accessFlags.viewMedicines ? (
        <View style={styles.metricsRow}>
          <View style={styles.metricPill}>
            <Pill size={13} color={COLORS.primary} />
            <Text style={styles.metricText}>
              {activeMedicines.length} active • {takenCount}/{totalToday} taken today
            </Text>
          </View>

          {adherence ? (
            <StatusBadge
              label={`${adherence.adherencePercentage}% wk`}
              tone={adherence.adherencePercentage >= 80 ? 'success' : 'warning'}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.restrictedBox}>
          <Lock size={14} color={COLORS.warningText} />
          <Text style={styles.restrictedText}>
            Medicine schedule restricted by patient consent
          </Text>
        </View>
      )}

      <View style={styles.footerRow}>
        <View style={styles.permSummary}>
          <ShieldCheck size={13} color={COLORS.primary} />
          <Text style={styles.permText}>
            {accessFlags.grantedScopesCount}/{accessFlags.totalScopesCount} access scopes
            {accessFlags.manageMedicines ? ' • Caregiver edit' : ' • View scoped'}
          </Text>
        </View>

        {missedCount > 0 ? (
          <StatusBadge label={`${missedCount} Missed`} tone="danger" showDot />
        ) : pendingCount > 0 ? (
          <StatusBadge label={`${pendingCount} Pending`} tone="warning" showDot />
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
    padding: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  rolePill: {
    backgroundColor: COLORS.navySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  roleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navySecondary,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    marginTop: 3,
  },
  bloodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  bloodText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    flex: 1,
  },
  metricText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.secondaryDark,
  },
  restrictedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  restrictedText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.warningText,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm + 2,
    gap: 8,
  },
  permSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  permText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
}));
