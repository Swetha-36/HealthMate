import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Building2,
  CalendarClock,
  Clock,
  CreditCard,
  Video,
  XCircle,
} from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { appointmentService } from '../../services/appointmentService';
import { formatTime12h, parseLocalDate } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';

function getDoctorInitials(name) {
  if (!name) return 'DR';
  const cleaned = name.replace(/^Dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AppointmentCard({
  appointment,
  onPress,
  onJoinVideo,
  onReschedule,
  onCancel,
}) {
  const dateObj = parseLocalDate(appointment.date);
  const dayNum = dateObj ? String(dateObj.getDate()).padStart(2, '0') : '--';
  const monthText = dateObj
    ? dateObj.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
    : '';

  const isVideo = appointment.consultationType === 'Video';
  const videoStatus = appointmentService.isVideoJoinEligible(appointment);
  const paymentStatus = appointment.paymentStatus || 'Pending';

  const paymentTone =
    paymentStatus === 'Paid'
      ? 'success'
      : paymentStatus === 'Refunded'
        ? 'neutral'
        : paymentStatus === 'Cancelled'
          ? 'danger'
          : 'warning';

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Appointment with ${appointment.doctorName} on ${appointment.date}`}
      style={styles.card}
    >
      <View style={styles.topSection}>
        {/* Left Date Column */}
        <View style={styles.dateBox}>
          <Text style={styles.dateMonth}>{monthText}</Text>
          <Text style={styles.dateDay}>{dayNum}</Text>
        </View>

        {/* Main Content */}
        <View style={styles.content}>
          <View style={styles.headerRow}>
            <View style={styles.doctorRow}>
              {appointment.doctorPhotoUrl ? (
                <Image
                  source={{ uri: appointment.doctorPhotoUrl }}
                  style={styles.doctorAvatarImg}
                />
              ) : (
                <View style={styles.doctorAvatar}>
                  <Text style={styles.doctorInitials}>
                    {getDoctorInitials(appointment.doctorName)}
                  </Text>
                </View>
              )}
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

          {/* Consultation Type + Payment Status + Booking ID */}
          <View style={styles.pillsRow}>
            <View
              style={[
                styles.typeBadge,
                isVideo ? styles.typeBadgeVideo : styles.typeBadgeInPerson,
              ]}
            >
              {isVideo ? (
                <Video size={12} color={COLORS.secondaryDark} />
              ) : (
                <Building2 size={12} color={COLORS.primary} />
              )}
              <Text
                style={[
                  styles.typeBadgeText,
                  isVideo && { color: COLORS.secondaryDark },
                ]}
              >
                {isVideo ? 'Video Consultation' : 'In-Person'}
              </Text>
            </View>

            <StatusBadge
              label={paymentStatus}
              tone={paymentTone}
              style={styles.paymentBadge}
            />

            {appointment.bookingCode ? (
              <Text style={styles.bookingCode}>#{appointment.bookingCode}</Text>
            ) : null}
          </View>

          {appointment.reason ? (
            <Text style={styles.reason} numberOfLines={2}>
              {appointment.reason}
            </Text>
          ) : null}

          <View style={styles.footerRow}>
            <View style={styles.metaItem}>
              {isVideo ? (
                <Video size={ICON_SIZES.xs} color={COLORS.textMuted} />
              ) : (
                <Building2 size={ICON_SIZES.xs} color={COLORS.textMuted} />
              )}
              <Text style={styles.metaText} numberOfLines={1}>
                {appointment.hospitalName}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Clock size={ICON_SIZES.xs} color={COLORS.primary} />
              <Text style={styles.timeText}>{formatTime12h(appointment.time)}</Text>
            </View>
          </View>

          {typeof appointment.fee === 'number' && appointment.fee > 0 ? (
            <View style={styles.feeRow}>
              <CreditCard size={12} color={COLORS.textMuted} />
              <Text style={styles.feeText}>Consultation Fee: ${appointment.fee}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Action Bar for Upcoming Appointments */}
      {appointment.status === 'Upcoming' &&
      (videoStatus.eligible || onReschedule || onCancel) ? (
        <View style={styles.actionsBar}>
          {videoStatus.eligible && onJoinVideo ? (
            <TouchableOpacity
              onPress={() => onJoinVideo(appointment)}
              accessibilityRole="button"
              accessibilityLabel={videoStatus.label || 'Join Video Consultation'}
              style={[
                styles.joinVideoBtn,
                videoStatus.windowStatus === 'early' && styles.joinVideoBtnEarly,
              ]}
            >
              <Video
                size={15}
                color={
                  videoStatus.windowStatus === 'early'
                    ? COLORS.primary
                    : COLORS.textInverse
                }
              />
              <Text
                style={[
                  styles.joinVideoText,
                  videoStatus.windowStatus === 'early' && styles.joinVideoTextEarly,
                ]}
              >
                {videoStatus.windowStatus === 'ready'
                  ? 'Join Video Consultation'
                  : 'Waiting Room'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {onReschedule ? (
            <TouchableOpacity
              onPress={() => onReschedule(appointment)}
              accessibilityRole="button"
              accessibilityLabel="Reschedule appointment"
              style={styles.secondaryActionBtn}
            >
              <CalendarClock size={14} color={COLORS.primary} />
              <Text style={styles.secondaryActionText}>Reschedule</Text>
            </TouchableOpacity>
          ) : null}

          {onCancel ? (
            <TouchableOpacity
              onPress={() => onCancel(appointment)}
              accessibilityRole="button"
              accessibilityLabel="Cancel appointment"
              style={styles.cancelActionBtn}
            >
              <XCircle size={14} color={COLORS.danger} />
              <Text style={styles.cancelActionText}>Cancel</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  topSection: {
    flexDirection: 'row',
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
  doctorAvatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceSubtle,
  },
  doctorAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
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
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  typeBadgeInPerson: {
    backgroundColor: COLORS.primarySoft,
  },
  typeBadgeVideo: {
    backgroundColor: COLORS.secondaryLight,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  paymentBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  bookingCode: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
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
    marginTop: SPACING.sm,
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
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  feeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  actionsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  joinVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  joinVideoBtnEarly: {
    backgroundColor: COLORS.primaryLight,
  },
  joinVideoText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  joinVideoTextEarly: {
    color: COLORS.primary,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  cancelActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  cancelActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
});
