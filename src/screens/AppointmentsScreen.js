import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Calendar, Plus, Sparkles, X } from 'lucide-react-native';
import { getDemoAppointmentPreset } from '../constants/demoData';
import {
  COLORS,
  ICON_SIZES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { appointmentService } from '../services/appointmentService';
import { addDays, formatDisplayDate, toLocalDateString } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import AppointmentCard from '../components/appointments/AppointmentCard';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import CalendarPicker from '../components/appointments/CalendarPicker';
import EmptyState from '../components/common/EmptyState';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import ConfirmationDialog from '../components/common/ConfirmationDialog';

const TABS = [
  { key: 'Upcoming', label: 'Upcoming' },
  { key: 'Completed', label: 'Past' },
  { key: 'Cancelled', label: 'Cancelled' },
  { key: 'All', label: 'All' },
];

export default function AppointmentsScreen({ route, navigation }) {
  const { appointments, refreshAll } = useAppData();

  const [statusFilter, setStatusFilter] = useState('Upcoming');
  const [showCalendarFilter, setShowCalendarFilter] = useState(false);
  const [selectedFilterDate, setSelectedFilterDate] = useState(null);

  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [deleteApptId, setDeleteApptId] = useState(null);

  const [form, setForm] = useState({
    doctorName: '',
    specialty: '',
    hospitalName: '',
    date: addDays(toLocalDateString(new Date()), 2),
    time: '10:00',
    reason: '',
    notes: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const openEditForm = React.useCallback((appt) => {
    setEditingId(appt.id);
    setForm({
      doctorName: appt.doctorName || '',
      specialty: appt.specialty || '',
      hospitalName: appt.hospitalName || '',
      date: appt.date || toLocalDateString(new Date()),
      time: appt.time || '10:00',
      reason: appt.reason || '',
      notes: appt.notes || '',
    });
    setErrors({});
    setSelectedAppt(null);
    setFormVisible(true);
  }, []);

  useEffect(() => {
    if (route?.params?.openAdd) {
      const frame = requestAnimationFrame(() => {
        setEditingId(null);
        setFormVisible(true);
        navigation.setParams({ openAdd: false });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (route?.params?.editAppointmentId) {
      const target = appointments.find(
        (a) => a.id === route.params.editAppointmentId
      );
      if (target) {
        const frame = requestAnimationFrame(() => {
          openEditForm(target);
          navigation.setParams({ editAppointmentId: null });
        });
        return () => cancelAnimationFrame(frame);
      }
    }
  }, [route?.params?.openAdd, route?.params?.editAppointmentId, appointments, navigation, openEditForm]);

  const markedDates = useMemo(
    () => appointments.map((a) => a.date).filter(Boolean),
    [appointments]
  );

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (selectedFilterDate && a.date !== selectedFilterDate) return false;
      return true;
    });
  }, [appointments, statusFilter, selectedFilterDate]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: null }));
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      doctorName: '',
      specialty: '',
      hospitalName: '',
      date: addDays(toLocalDateString(new Date()), 2),
      time: '10:00',
      reason: '',
      notes: '',
    });
    setErrors({});
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editingId) {
        await appointmentService.updateAppointment(editingId, form);
      } else {
        await appointmentService.addAppointment(form);
      }
      await refreshAll();
      setFormVisible(false);
      resetForm();
    } catch (err) {
      if (err.validationErrors) {
        setErrors(err.validationErrors);
      } else {
        Alert.alert('Error', err.message || 'Unable to save appointment.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    await appointmentService.updateAppointmentStatus(id, status);
    setSelectedAppt(null);
    await refreshAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteApptId) return;
    await appointmentService.deleteAppointment(deleteApptId);
    setDeleteApptId(null);
    setSelectedAppt(null);
    await refreshAll();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Appointments"
        subtitle="Doctor visits & follow-ups"
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => setShowCalendarFilter((v) => !v)}
              style={[
                styles.calToggleBtn,
                showCalendarFilter && styles.calToggleBtnActive,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Toggle calendar filter"
            >
              <Calendar
                size={ICON_SIZES.sm + 2}
                color={showCalendarFilter ? COLORS.textInverse : COLORS.primary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                resetForm();
                setFormVisible(true);
              }}
              style={styles.addBtn}
              accessibilityRole="button"
            >
              <Plus size={ICON_SIZES.sm + 1} color={COLORS.textInverse} />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.container}>
        <View style={styles.topControls}>
          <View style={styles.segmentWrap}>
            {TABS.map((tab) => {
              const active = tab.key === statusFilter;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setStatusFilter(tab.key)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {showCalendarFilter ? (
            <CalendarPicker
              selectedDate={selectedFilterDate}
              markedDates={markedDates}
              onSelectDate={(d) =>
                setSelectedFilterDate((prev) => (prev === d ? null : d))
              }
              style={styles.calendarCard}
            />
          ) : null}

          {selectedFilterDate ? (
            <View style={styles.dateFilterBar}>
              <Text style={styles.dateFilterText}>
                Filtered by {formatDisplayDate(selectedFilterDate)}
              </Text>
              <TouchableOpacity onPress={() => setSelectedFilterDate(null)}>
                <Text style={styles.clearFilterText}>Clear</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <FlatList
          data={filteredAppointments}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <AppointmentCard
              appointment={item}
              onPress={() => setSelectedAppt(item)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<Calendar size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No matching appointments"
              message={
                selectedFilterDate
                  ? 'No appointments scheduled on the selected calendar date.'
                  : 'Add doctor visits manually to keep track of dates, clinics, and reasons.'
              }
              actionTitle="Add Appointment"
              onAction={() => {
                resetForm();
                if (selectedFilterDate) {
                  updateField('date', selectedFilterDate);
                }
                setFormVisible(true);
              }}
            />
          }
        />
      </View>

      {/* Add / Edit Appointment Modal */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>
                {editingId ? 'Edit Appointment' : 'New Appointment'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {!editingId ? (
                  <TouchableOpacity
                    onPress={() => {
                      setForm(getDemoAppointmentPreset());
                      setErrors({});
                    }}
                    style={styles.demoFillBtn}
                  >
                    <Sparkles size={14} color={COLORS.primary} />
                    <Text style={styles.demoFillText}>Fill Demo</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => {
                    setFormVisible(false);
                    resetForm();
                  }}
                  style={styles.closeBtn}
                >
                  <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <CustomInput
                label="Doctor Name"
                required
                value={form.doctorName}
                onChangeText={(v) => updateField('doctorName', v)}
                placeholder="e.g. Dr. Helena Carter"
                error={errors.doctorName}
              />

              <CustomInput
                label="Specialty (Optional)"
                value={form.specialty}
                onChangeText={(v) => updateField('specialty', v)}
                placeholder="e.g. Cardiology, Internal Medicine"
              />

              <CustomInput
                label="Hospital / Clinic Name"
                required
                value={form.hospitalName}
                onChangeText={(v) => updateField('hospitalName', v)}
                placeholder="e.g. St. Jude Medical Center"
                error={errors.hospitalName}
              />

              <Text style={styles.calPickLabel}>Select Date from Calendar</Text>
              <CalendarPicker
                selectedDate={form.date}
                markedDates={markedDates}
                onSelectDate={(d) => updateField('date', d)}
                style={styles.modalCalendar}
              />

              <View style={styles.twoCol}>
                <CustomInput
                  label="Date (YYYY-MM-DD)"
                  required
                  value={form.date}
                  onChangeText={(v) => updateField('date', v)}
                  placeholder="YYYY-MM-DD"
                  error={errors.date}
                  style={styles.colInput}
                />
                <CustomInput
                  label="Time (24h HH:mm)"
                  required
                  value={form.time}
                  onChangeText={(v) => updateField('time', v)}
                  placeholder="HH:mm"
                  error={errors.time}
                  style={styles.colInput}
                />
              </View>

              <CustomInput
                label="Visit Reason"
                required
                value={form.reason}
                onChangeText={(v) => updateField('reason', v)}
                placeholder="e.g. Quarterly HbA1c & blood pressure check"
                error={errors.reason}
              />

              <CustomInput
                label="Notes (Optional)"
                value={form.notes}
                onChangeText={(v) => updateField('notes', v)}
                placeholder="Documents to bring or preparation instructions"
                multiline
              />

              <PrimaryButton
                title={editingId ? 'Update Appointment' : 'Save Appointment'}
                onPress={handleSave}
                loading={saving}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <AppointmentDetailModal
        visible={Boolean(selectedAppt)}
        appointment={selectedAppt}
        onClose={() => setSelectedAppt(null)}
        onEdit={() => openEditForm(selectedAppt)}
        onMarkCompleted={() =>
          handleStatusChange(selectedAppt.id, 'Completed')
        }
        onMarkCancelled={() =>
          handleStatusChange(selectedAppt.id, 'Cancelled')
        }
        onDelete={() => setDeleteApptId(selectedAppt.id)}
      />

      <ConfirmationDialog
        visible={Boolean(deleteApptId)}
        title="Delete Appointment?"
        message="Are you sure you want to delete this appointment record?"
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteApptId(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calToggleBtnActive: {
    backgroundColor: COLORS.primary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  addBtnText: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '600',
  },
  topControls: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: SPACING.sm,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textInverse,
  },
  calendarCard: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  dateFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  dateFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  clearFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 45, 41, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '92%',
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
  modalHeader: {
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
  calPickLabel: {
    ...TYPOGRAPHY.label,
    marginBottom: 8,
  },
  modalCalendar: {
    marginBottom: SPACING.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  colInput: {
    flex: 1,
  },
  demoFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  demoFillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
