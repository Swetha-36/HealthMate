import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { combineDateAndTime } from '../utils/dateUtils';
import { validateAppointmentForm } from '../utils/validators';
import { notificationService } from './notificationService';

export const appointmentService = {
  async getAppointments() {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.APPOINTMENTS);
    }
    const list = await storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []);
    return Array.isArray(list) ? list : [];
  },

  async addAppointment(input) {
    const validation = validateAppointmentForm(input);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    const now = new Date().toISOString();
    const appointment = {
      id: createEntityId('appt'),
      doctorName: input.doctorName.trim(),
      specialty: (input.specialty || '').trim(),
      hospitalName: input.hospitalName.trim(),
      date: input.date.trim(),
      time: input.time.trim(),
      reason: input.reason.trim(),
      notes: (input.notes || '').trim(),
      status: 'Upcoming',
      notificationId: null,
      createdAt: now,
      updatedAt: now,
    };

    const notifId = await notificationService.scheduleAppointmentReminder(appointment);
    appointment.notificationId = notifId;

    await notificationService.addNotification({
      type: 'APPOINTMENT_REMINDER',
      title: `Appointment Added: ${appointment.doctorName}`,
      body: `${appointment.hospitalName} on ${appointment.date} at ${appointment.time}`,
      relatedId: appointment.id,
    });

    const existing = await this.getAppointments();
    const updated = [appointment, ...existing];
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, updated);
    return appointment;
  },

  async updateAppointment(id, input) {
    const validation = validateAppointmentForm(input);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (!current) throw new Error('Appointment not found');

    if (current.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }

    const updatedAppt = {
      ...current,
      doctorName: input.doctorName.trim(),
      specialty: (input.specialty || '').trim(),
      hospitalName: input.hospitalName.trim(),
      date: input.date.trim(),
      time: input.time.trim(),
      reason: input.reason.trim(),
      notes: (input.notes || '').trim(),
      notificationId: null,
      updatedAt: new Date().toISOString(),
    };

    if (updatedAppt.status === 'Upcoming') {
      updatedAppt.notificationId = await notificationService.scheduleAppointmentReminder(updatedAppt);
    }

    const nextList = existing.map((a) => (a.id === id ? updatedAppt : a));
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, nextList);
    return updatedAppt;
  },

  async updateAppointmentStatus(id, status) {
    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (!current) throw new Error('Appointment not found');

    if (status !== 'Upcoming' && current.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }

    const updated = existing.map((a) =>
      a.id === id
        ? {
            ...a,
            status,
            notificationId: status === 'Upcoming' ? a.notificationId : null,
            updatedAt: new Date().toISOString(),
          }
        : a
    );
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, updated);
    return updated.find((a) => a.id === id);
  },

  async deleteAppointment(id) {
    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (current?.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }
    const updated = existing.filter((a) => a.id !== id);
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, updated);
    return updated;
  },

  sortAppointments(list) {
    return [...list].sort((a, b) => {
      const dtA = combineDateAndTime(a.date, a.time) || new Date(0);
      const dtB = combineDateAndTime(b.date, b.time) || new Date(0);
      if (a.status === 'Upcoming' && b.status !== 'Upcoming') return -1;
      if (a.status !== 'Upcoming' && b.status === 'Upcoming') return 1;
      if (a.status === 'Upcoming') return dtA - dtB;
      return dtB - dtA;
    });
  },
};
