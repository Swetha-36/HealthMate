import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Building2, Calendar, Clock, Edit3, FileText, Stethoscope, X } from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';

export default function AppointmentDetailModal({
  visible,
  appointment,
  onClose,
  onEdit,
  onMarkCompleted,
  onMarkCancelled,
  onDelete,
}) {
  if (!appointment) return null;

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
            <StatusBadge label={appointment.status} showDot />
            <View style={styles.headerActions}>
              {onEdit ? (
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
              <View style={styles.iconBox}>
                <Stethoscope size={22} color={COLORS.primary} />
              </View>
              <View style={styles.doctorMeta}>
                <Text style={TYPOGRAPHY.h2}>{appointment.doctorName}</Text>
                {appointment.specialty ? (
                  <Text style={styles.specialty}>{appointment.specialty}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.infoBox}>
              <View style={styles.infoItem}>
                <Building2 size={16} color={COLORS.primary} />
                <Text style={styles.infoText}>{appointment.hospitalName}</Text>
              </View>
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
              <View style={styles.actionGroup}>
                <PrimaryButton
                  title="Mark Visit Completed"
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 45, 41, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '85%',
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
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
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
  actionGroup: {
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  deleteBtn: {
    marginTop: SPACING.xs,
  },
});
