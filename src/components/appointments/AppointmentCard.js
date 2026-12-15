import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Building2, Clock } from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatTime12h, parseLocalDate } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';

function getDoctorInitials(name) {
  if (!name) return 'DR';
  const cleaned = name.replace(/^Dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AppointmentCard({ appointment, onPress }) {
  const dateObj = parseLocalDate(appointment.date);
  const dayNum = dateObj ? String(dateObj.getDate()).padStart(2, '0') : '--';
  const monthText = dateObj
    ? dateObj.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
    : '';

  return (
    <TouchableOpacity
      activeOpacity={0.84}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Appointment with ${appointment.doctorName} on ${appointment.date}`}
      style={styles.card}
    >
      {/* Left Date Column */}
      <View style={styles.dateBox}>
        <Text style={styles.dateMonth}>{monthText}</Text>
        <Text style={styles.dateDay}>{dayNum}</Text>
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.doctorRow}>
            <View style={styles.doctorAvatar}>
              <Text style={styles.doctorInitials}>
                {getDoctorInitials(appointment.doctorName)}
              </Text>
            </View>
            <View style={styles.doctorMeta}>
              <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
                {appointment.doctorName}
              </Text>
              {appointment.specialty ? (
                <Text style={styles.specialty} numberOfLines={1}>
                  {appointment.specialty}
                </Text>
              ) : null}
            </View>
          </View>
          <StatusBadge label={appointment.status} showDot />
        </View>

        {appointment.reason ? (
          <Text style={styles.reason} numberOfLines={2}>
            {appointment.reason}
          </Text>
        ) : null}

        <View style={styles.footerRow}>
          <View style={styles.metaItem}>
            <Building2 size={ICON_SIZES.xs} color={COLORS.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>
              {appointment.hospitalName}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Clock size={ICON_SIZES.xs} color={COLORS.primary} />
            <Text style={styles.timeText}>{formatTime12h(appointment.time)}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  dateBox: {
    width: 54,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
    marginRight: SPACING.md,
    alignSelf: 'flex-start',
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },
  dateDay: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  doctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  doctorAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorInitials: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  doctorMeta: {
    flex: 1,
  },
  specialty: {
    fontSize: 12,
    color: COLORS.secondaryDark,
    fontWeight: '600',
  },
  reason: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    marginTop: SPACING.sm,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    flexShrink: 1,
  },
  timeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
