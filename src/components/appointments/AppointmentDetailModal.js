import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Building2, Calendar, Clock, FileText, Stethoscope, X } from 'lucide-react-native';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import Badge from '../common/Badge';
import Button from '../common/Button';

export default function AppointmentDetailModal({
  visible,
  appointment,
  onClose,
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
          <View style={styles.headerRow}>
            <Badge label={appointment.status} />
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.doctorRow}>
              <View style={styles.iconCircle}>
                <Stethoscope size={24} color={COLORS.primary} />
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
                <Text style={TYPOGRAPHY.label}>Notes</Text>
                <Text style={styles.notesText}>{appointment.notes}</Text>
              </View>
            ) : null}

            {appointment.status === 'Upcoming' ? (
              <View style={styles.actionGroup}>
                <Button
                  title="Mark as Completed"
                  variant="secondary"
                  onPress={onMarkCompleted}
                />
                <Button
                  title="Cancel Appointment"
                  variant="outlineDanger"
                  onPress={onMarkCancelled}
                />
              </View>
            ) : null}

            <Button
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
    backgroundColor: 'rgba(22, 42, 53, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '85%',
    ...SHADOWS.elevated,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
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
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primarySoft,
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
