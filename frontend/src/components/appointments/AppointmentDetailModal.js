import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Building2,
  Calendar,
  CalendarClock,
  Clock,
  CreditCard,
  Edit3,
  FileText,
  Hash,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { appointmentService } from '../../services/appointmentService';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import StatusBadge from '../common/StatusBadge';
import DoctorAvatar from './DoctorAvatar';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';

export default function AppointmentDetailModal({
  visible,
  appointment,
  onClose,
  onEdit,
  onReschedule,
  onJoinVideo,
  onOpenChat,
  onMarkCompleted,
  onMarkCancelled,
  onDelete,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  useRegisterOverlayBlocker(Boolean(visible && appointment), 'appt_detail_modal');
  if (!appointment) return null;

  const isVideo = appointment.consultationType === 'Video';
  const videoStatus = appointmentService.isVideoJoinEligible(appointment);
  const policyCheck = appointmentService.canModifyByPolicy(appointment);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.headerRow}>
            <View style={styles.badgesLeft}>
              <StatusBadge label={appointment.status} showDot />
              <StatusBadge
                label={isVideo ? 'Video Consultation' : 'In-Person'}
                tone={isVideo ? 'sage' : 'success'}
              />
            </View>
            <View style={styles.headerActions}>
              {onEdit && appointment.status === 'Upcoming' ? (
                <TouchableOpacity onPress={onEdit} style={styles.editBtn}>
                  <Edit3 size={ICON_SIZES.sm} color={COLORS.primary} />
                  <Text style={styles.editText}>Edit</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.doctorRow}>
              <DoctorAvatar
                doctorId={appointment.doctorId}
                name={appointment.doctorName}
                photoUrl={appointment.doctorPhotoUrl}

                size={48}

                style={styles.doctorModalAvatar}
              />
              <View style={styles.doctorMeta}>
                <Text style={TYPOGRAPHY.h2}>{appointment.doctorName}</Text>
                {appointment.specialty ? (
                  <Text style={styles.specialty}>{appointment.specialty}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.infoBox}>
              {appointment.bookingCode ? (
                <View style={styles.infoItem}>
                  <Hash size={16} color={COLORS.primary} />
                  <Text style={styles.infoText}>
                    Booking ID: {appointment.bookingCode}
                  </Text>
                </View>
              ) : null}

              <View style={styles.infoItem}>
                <Building2 size={16} color={COLORS.primary} />
                <Text style={styles.infoText}>{appointment.hospitalName}</Text>
              </View>

              {appointment.hospitalAddress ? (
                <View style={styles.infoItem}>
                  <MapPin size={16} color={COLORS.textSecondary} />
                  <Text style={styles.infoText}>{appointment.hospitalAddress}</Text>
                </View>
              ) : null}

              <View style={styles.infoItem}>
                <Calendar size={16} color={COLORS.primary} />
                <Text style={styles.infoText}>
                  {formatDisplayDate(appointment.date)}
                </Text>
              </View>

              <View style={styles.infoItem}>
                <Clock size={16} color={COLORS.secondaryDark} />
                <Text style={styles.infoText}>{formatTime12h(appointment.time)}</Text>
              </View>

              <View style={styles.infoItem}>
                <CreditCard size={16} color={COLORS.primary} />
                <Text style={styles.infoText}>
                  Payment: {appointment.paymentStatus || 'Pending'}
                  {typeof appointment.fee === 'number' && appointment.fee > 0
                    ? ` ($${appointment.fee})`
                    : ''}
                </Text>
              </View>

              <View style={styles.infoItem}>
                <FileText size={16} color={COLORS.textSecondary} />
                <Text style={styles.infoText}>{appointment.reason}</Text>
              </View>
            </View>

            {appointment.notes ? (
              <View style={styles.notesWrap}>
                <Text style={TYPOGRAPHY.label}>Visit Notes</Text>
                <Text style={styles.notesText}>{appointment.notes}</Text>
              </View>
            ) : null}

            {appointment.status === 'Upcoming' ? (
              <View style={styles.policyBox}>
                <ShieldCheck size={15} color={COLORS.primary} />
                <Text style={styles.policyText}>
                  {policyCheck.allowed
                    ? 'Booking policy: Free reschedule or cancellation up to 2 hours before your appointment.'
                    : policyCheck.reason}
                </Text>
              </View>
            ) : null}

            {appointment.status === 'Upcoming' ? (
              <View style={styles.actionGroup}>
                {videoStatus.eligible && onJoinVideo ? (
                  <PrimaryButton
                    title={videoStatus.label || 'Join Video Consultation'}
                    icon={<Video size={17} color={COLORS.textInverse} />}
                    onPress={onJoinVideo}
                  />
                ) : null}

                {onOpenChat ? (
                  <SecondaryButton
                    title="Message Doctor"
                    variant="soft"
                    icon={<MessageSquare size={16} color={COLORS.primary} />}
                    onPress={onOpenChat}
                  />
                ) : null}

                {onReschedule ? (
                  <SecondaryButton
                    title="Reschedule Appointment"
                    icon={<CalendarClock size={16} color={COLORS.primary} />}
                    onPress={onReschedule}
                  />
                ) : null}

                <SecondaryButton
                  title="Mark Visit Completed"
                  variant="soft"
                  onPress={onMarkCompleted}
                />
                <SecondaryButton
                  title="Cancel Appointment"
                  variant="outlineDanger"
                  onPress={onMarkCancelled}
                />
              </View>
            ) : null}

            <SecondaryButton
              title="Delete Record"
              variant="ghost"
              onPress={onDelete}
              textStyle={{ color: COLORS.danger }}
              style={styles.deleteBtn}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '88%',
    ...SHADOWS.elevated,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  editText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  doctorModalAvatar: {
    marginRight: SPACING.md,
  },
  doctorMeta: {
    flex: 1,
  },
  specialty: {
    fontSize: 13,
    color: COLORS.secondaryDark,
    fontWeight: '600',
    marginTop: 2,
  },
  infoBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: 12,
    marginBottom: SPACING.lg,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  notesWrap: {
    marginBottom: SPACING.lg,
  },
  notesText: {
    ...TYPOGRAPHY.body,
    marginTop: 4,
  },
  policyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.lg,
  },
  policyText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.secondaryDark,
    lineHeight: 17,
  },
  actionGroup: {
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  deleteBtn: {
    marginTop: SPACING.xs,
  },
}));
