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
import { Calendar, Plus, X } from 'lucide-react-native';
import {
  APPOINTMENT_STATUSES,
  COLORS,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { appointmentService } from '../services/appointmentService';
import { addDays, toLocalDateString } from '../utils/dateUtils';
import ScreenHeader from '../components/common/ScreenHeader';
import AppointmentCard from '../components/appointments/AppointmentCard';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import EmptyState from '../components/common/EmptyState';
import InputField from '../components/common/InputField';
import Button from '../components/common/Button';
import ConfirmModal from '../components/common/ConfirmModal';

const TABS = [...APPOINTMENT_STATUSES, 'All'];

export default function AppointmentsScreen({ route, navigation }) {
  const { appointments, refreshAll } = useAppData();

  const [statusFilter, setStatusFilter] = useState('Upcoming');
  const [addVisible, setAddVisible] = useState(false);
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

  useEffect(() => {
    if (route?.params?.openAdd) {
      const frame = requestAnimationFrame(() => {
        setAddVisible(true);
        navigation.setParams({ openAdd: false });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [route?.params?.openAdd, navigation]);

  const filteredAppointments = useMemo(() => {
    if (statusFilter === 'All') return appointments;
    return appointments.filter((a) => a.status === statusFilter);
  }, [appointments, statusFilter]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: null }));
  };

  const resetForm = () => {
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

  const handleCreate = async () => {
    setSaving(true);
    try {
      await appointmentService.addAppointment(form);
      await refreshAll();
      setAddVisible(false);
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
      <ScreenHeader
        title="Appointments"
        subtitle="Manage doctor visits & follow-ups"
        rightAction={
          <TouchableOpacity
            onPress={() => setAddVisible(true)}
            style={styles.addBtn}
            accessibilityRole="button"
          >
            <Plus size={18} color={COLORS.textInverse} />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.container}>
        <View style={styles.tabsRow}>
          {TABS.map((tab) => {
            const active = tab === statusFilter;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setStatusFilter(tab)}
                style={[styles.tabChip, active && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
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
              icon={<Calendar size={24} color={COLORS.primary} />}
              title={`No ${statusFilter.toLowerCase()} appointments`}
              message="Manually add doctor visits, clinic follow-ups, and checkup reminders."
              actionTitle="Add Appointment"
              onAction={() => setAddVisible(true)}
            />
          }
        />
      </View>

      {/* Add Appointment Modal */}
      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>Add Appointment</Text>
              <TouchableOpacity
                onPress={() => {
                  setAddVisible(false);
                  resetForm();
                }}
                style={styles.closeBtn}
              >
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <InputField
                label="Doctor Name"
                required
                value={form.doctorName}
                onChangeText={(v) => updateField('doctorName', v)}
                placeholder="e.g. Dr. Helena Carter"
                error={errors.doctorName}
              />

              <InputField
                label="Specialty (Optional)"
                value={form.specialty}
                onChangeText={(v) => updateField('specialty', v)}
                placeholder="e.g. Cardiology, General Medicine"
              />

              <InputField
                label="Hospital / Clinic Name"
                required
                value={form.hospitalName}
                onChangeText={(v) => updateField('hospitalName', v)}
                placeholder="e.g. St. Jude Medical Center"
                error={errors.hospitalName}
              />

              <View style={styles.twoCol}>
                <InputField
                  label="Date"
                  required
                  value={form.date}
                  onChangeText={(v) => updateField('date', v)}
                  placeholder="YYYY-MM-DD"
                  error={errors.date}
                  style={styles.colInput}
                />
                <InputField
                  label="Time (24h)"
                  required
                  value={form.time}
                  onChangeText={(v) => updateField('time', v)}
                  placeholder="HH:mm"
                  error={errors.time}
                  style={styles.colInput}
                />
              </View>

              <InputField
                label="Reason for Appointment"
                required
                value={form.reason}
                onChangeText={(v) => updateField('reason', v)}
                placeholder="e.g. Follow-up blood pressure check"
                error={errors.reason}
              />

              <InputField
                label="Notes (Optional)"
                value={form.notes}
                onChangeText={(v) => updateField('notes', v)}
                placeholder="Documents to bring or fasting instructions"
                multiline
              />

              <Button
                title="Save Appointment"
                onPress={handleCreate}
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
        onMarkCompleted={() =>
          handleStatusChange(selectedAppt.id, 'Completed')
        }
        onMarkCancelled={() =>
          handleStatusChange(selectedAppt.id, 'Cancelled')
        }
        onDelete={() => setDeleteApptId(selectedAppt.id)}
      />

      <ConfirmModal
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  addBtnText: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '600',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 42, 53, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '90%',
    ...SHADOWS.elevated,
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
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  colInput: {
    flex: 1,
  },
});
