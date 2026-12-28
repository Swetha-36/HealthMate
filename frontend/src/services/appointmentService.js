import {
  API_ENDPOINTS,
  PAYMENT_GATEWAY_CONFIG,
  apiRequest,
  isRemoteEnabled,
} from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { combineDateAndTime } from '../utils/dateUtils';
import { validateAppointmentForm, validateBookingInput } from '../utils/validators';
import { notificationService } from './notificationService';
import { authSessionService } from './authSessionService';

const BOOKING_POLICY_MIN_HOURS = 2;

function generateBookingCode() {
  const year = new Date().getFullYear();
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `MC-${year}-${suffix}`;
}

export const appointmentService = {
  async getAppointments() {
    if (isRemoteEnabled()) {
      const [res, pedRes, childcareLocal] = await Promise.all([
        apiRequest(API_ENDPOINTS.APPOINTMENTS),
        apiRequest(API_ENDPOINTS.CHILDCARE_APPOINTMENTS).catch(() => ({ appointments: [] })),
        storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []),
      ]);
      const remoteList = Array.isArray(res) ? res : res?.appointments || [];
      const remotePed = Array.isArray(pedRes?.appointments) ? pedRes.appointments : [];
      const localPed = Array.isArray(childcareLocal) ? childcareLocal : [];
      return [...remoteList, ...remotePed, ...localPed];
    }
    const list = await storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []);
    return Array.isArray(list) ? list : [];
  },

  async getDoctorAppointments(doctorId) {
    const session = await authSessionService.requireAuthorizedRole('doctor');
    const targetDoctorId = doctorId || session.doctorId;
    if (session.doctorId !== targetDoctorId) {
      const err = new Error('Forbidden: Cannot view another clinician’s schedule.');
      err.code = 'FORBIDDEN';
      throw err;
    }

    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.DOCTOR_PORTAL_APPOINTMENTS(targetDoctorId));
      return Array.isArray(res) ? res : res?.appointments || [];
    }

    const all = await this.getAppointments();
    return this.sortAppointments(
      all.filter((a) => a.doctorId === targetDoctorId)
    );
  },

  async checkSlotConflict(doctorId, date, time, excludeAppointmentId = null) {
    if (!doctorId || !date || !time) return false;
    const existing = await this.getAppointments();
    return existing.some(
      (appt) =>
        appt.id !== excludeAppointmentId &&
        appt.status !== 'Cancelled' &&
        appt.doctorId === doctorId &&
        appt.date === date &&
        appt.time === time
    );
  },

  async bookAppointment(input) {
    const session = await authSessionService.getSession();
    if (!session?.authenticated) {
      throw new Error('Please sign in to book an appointment.');
    }

    const validation = validateBookingInput(input);
    if (!validation.isValid) {
      const err = new Error('Please complete all required booking details.');
      err.validationErrors = validation.errors;
      throw err;
    }

    if (isRemoteEnabled()) {
      if (String(input.doctorId || '').startsWith('doc_ped_')) {
        try {
          const res = await apiRequest(API_ENDPOINTS.CHILDCARE_APPOINTMENTS, {
            method: 'POST',
            body: JSON.stringify({
              doctorId: input.doctorId,
              date: input.date.trim(),
              time: input.time.trim(),
              consultationType: input.consultationType,
              reason: input.reason?.trim() || '',
              notes: input.notes?.trim() || '',
            }),
          });
          return res?.appointment || res;
        } catch (err) {
          if (err?.statusCode !== 404) throw err;
          // Pediatric catalog specialist is device-local; store cleanly in CHILDCARE_APPOINTMENTS
          const existingLocal = await storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []);
          const localList = Array.isArray(existingLocal) ? existingLocal : [];
          const hasPedConflict = localList.some(
            (appt) =>
              appt.status !== 'Cancelled' &&
              appt.doctorId === input.doctorId &&
              appt.date === input.date.trim() &&
              appt.time === input.time.trim()
          );
          if (hasPedConflict) {
            const conflictErr = new Error(
              'This time slot was just booked and is no longer available. Please choose another slot.'
            );
            conflictErr.code = 'SLOT_ALREADY_BOOKED';
            throw conflictErr;
          }
          const now = new Date().toISOString();
          const bookingCode = generateBookingCode();
          const consultationType = input.consultationType;
          const fee = Number(input.fee || 0);
          const payNow = input.paymentMode === 'PAY_NOW';
          const localAppt = {
            id: createEntityId('ped_appt'),
            bookingCode,
            patientId: session.userId || 'patient_primary',
            patientName: input.patientName || session.displayName || 'Patient',
            doctorId: input.doctorId,
            doctorName: input.doctorName.trim(),
            doctorPhotoUrl: input.doctorPhotoUrl || null,
            specialty: (input.specialty || '').trim(),
            hospitalId: input.hospitalId || null,
            hospitalName:
              consultationType === 'Video'
                ? input.hospitalName?.trim() || 'MediConnect Telehealth'
                : input.hospitalName.trim(),
            hospitalAddress: (input.hospitalAddress || '').trim(),
            consultationType,
            date: input.date.trim(),
            time: input.time.trim(),
            reason: input.reason.trim(),
            notes: (input.notes || '').trim(),
            fee,
            currency: input.currency || 'USD',
            paymentStatus: payNow
              ? 'Paid'
              : consultationType === 'In-Person'
                ? 'Pay at Clinic'
                : 'Pending',
            paymentMethod: input.paymentMethod || (payNow ? 'Card (Demo Checkout)' : 'Pay at Clinic'),
            videoRoomId: consultationType === 'Video' ? `mc-room-${bookingCode.toLowerCase()}` : null,
            policyNote: 'Saved locally on device for Pediatric Childcare catalog preview.',
            status: 'Upcoming',
            isChildcareLocal: true,
            notificationId: null,
            createdAt: now,
            updatedAt: now,
          };
          await storageService.setItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, [localAppt, ...localList]);
          return localAppt;
        }
      }
      const res = await apiRequest(API_ENDPOINTS.APPOINTMENTS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.appointment || res;
    }

    const hasConflict = await this.checkSlotConflict(
      input.doctorId,
      input.date.trim(),
      input.time.trim()
    );
    if (hasConflict) {
      const err = new Error(
        'This time slot was just booked and is no longer available. Please choose another slot.'
      );
      err.code = 'SLOT_ALREADY_BOOKED';
      throw err;
    }

    const now = new Date().toISOString();
    const id = createEntityId('appt');
    const bookingCode = generateBookingCode();
    const consultationType = input.consultationType;
    const fee = Number(input.fee || 0);
    const payNow = input.paymentMode === 'PAY_NOW';

    const paymentStatus = payNow
      ? 'Paid'
      : consultationType === 'In-Person'
        ? 'Pay at Clinic'
        : 'Pending';

    const paymentRecord = {
      id: createEntityId('pay'),
      appointmentId: id,
      bookingCode,
      amount: fee,
      currency: input.currency || 'USD',
      method: input.paymentMethod || (payNow ? 'Card (Demo Checkout)' : 'Pay at Clinic'),
      status: paymentStatus,
      gatewayConfigured: PAYMENT_GATEWAY_CONFIG.configured,
      transactionRef: payNow ? `TXN-${Date.now().toString().slice(-6)}` : null,
      createdAt: now,
    };

    const appointment = {
      id,
      bookingCode,
      patientId: session.userId || 'patient_primary',
      patientName: input.patientName || session.displayName || 'Patient',
      doctorId: input.doctorId,
      doctorName: input.doctorName.trim(),
      doctorPhotoUrl: input.doctorPhotoUrl || null,
      specialty: (input.specialty || '').trim(),
      hospitalId: input.hospitalId || null,
      hospitalName:
        consultationType === 'Video'
          ? input.hospitalName?.trim() || 'MediConnect Telehealth'
          : input.hospitalName.trim(),
      hospitalAddress: (input.hospitalAddress || '').trim(),
      consultationType, // 'In-Person' | 'Video'
      date: input.date.trim(),
      time: input.time.trim(),
      reason: input.reason.trim(),
      notes: (input.notes || '').trim(),
      fee,
      currency: input.currency || 'USD',
      paymentStatus,
      paymentMethod: paymentRecord.method,
      paymentId: paymentRecord.id,
      transactionRef: paymentRecord.transactionRef,
      videoRoomId: consultationType === 'Video' ? `mc-room-${bookingCode.toLowerCase()}` : null,
      policyNote: 'Free reschedule or cancellation up to 2 hours before scheduled time.',
      status: 'Upcoming',
      notificationId: null,
      createdAt: now,
      updatedAt: now,
    };

    const notifId = await notificationService.scheduleAppointmentReminder(appointment);
    appointment.notificationId = notifId;

    await notificationService.addNotification({
      type: 'APPOINTMENT_REMINDER',
      title: `${consultationType} Appointment Confirmed`,
      body: `${appointment.doctorName} on ${appointment.date} at ${appointment.time} (${bookingCode})`,
      relatedId: appointment.id,
    });

    const [existingAppts, existingPayments] = await Promise.all([
      this.getAppointments(),
      storageService.getItem(STORAGE_KEYS.PAYMENTS, []),
    ]);

    await Promise.all([
      storageService.setItem(STORAGE_KEYS.APPOINTMENTS, [appointment, ...existingAppts]),
      storageService.setItem(STORAGE_KEYS.PAYMENTS, [
        paymentRecord,
        ...(Array.isArray(existingPayments) ? existingPayments : []),
      ]),
    ]);

    return appointment;
  },

  async addAppointment(input) {
    const validation = validateAppointmentForm(input);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    if (input.doctorId) {
      const conflict = await this.checkSlotConflict(
        input.doctorId,
        input.date.trim(),
        input.time.trim()
      );
      if (conflict) {
        const err = new Error('This time slot is already booked.');
        err.code = 'SLOT_ALREADY_BOOKED';
        throw err;
      }
    }

    const now = new Date().toISOString();
    const bookingCode = generateBookingCode();
    const consultationType = input.consultationType === 'Video' ? 'Video' : 'In-Person';
    const appointment = {
      id: createEntityId('appt'),
      bookingCode,
      patientId: input.patientId || 'patient_primary',
      doctorId: input.doctorId || null,
      doctorName: input.doctorName.trim(),
      specialty: (input.specialty || '').trim(),
      hospitalName:
        consultationType === 'Video'
          ? (input.hospitalName || 'MediConnect Telehealth').trim()
          : input.hospitalName.trim(),
      hospitalAddress: (input.hospitalAddress || '').trim(),
      consultationType,
      date: input.date.trim(),
      time: input.time.trim(),
      reason: input.reason.trim(),
      notes: (input.notes || '').trim(),
      fee: Number(input.fee || 0),
      paymentStatus: input.paymentStatus || (consultationType === 'In-Person' ? 'Pay at Clinic' : 'Pending'),
      videoRoomId: consultationType === 'Video' ? `mc-room-${bookingCode.toLowerCase()}` : null,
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

    if (current.doctorId) {
      const conflict = await this.checkSlotConflict(
        current.doctorId,
        input.date.trim(),
        input.time.trim(),
        id
      );
      if (conflict) {
        const err = new Error('Target slot is already booked. Please choose another time.');
        err.code = 'SLOT_ALREADY_BOOKED';
        throw err;
      }
    }

    if (current.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }

    const updatedAppt = {
      ...current,
      doctorName: input.doctorName.trim(),
      specialty: (input.specialty || '').trim(),
      hospitalName: input.hospitalName.trim(),
      consultationType: input.consultationType || current.consultationType || 'In-Person',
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

  canModifyByPolicy(appointment) {
    if (!appointment || appointment.status !== 'Upcoming') {
      return {
        allowed: false,
        reason: 'Only upcoming appointments can be rescheduled or cancelled.',
      };
    }
    const apptDate = combineDateAndTime(appointment.date, appointment.time);
    if (!apptDate) return { allowed: true, reason: null };

    const hoursRemaining = (apptDate.getTime() - Date.now()) / (1000 * 60 * 60);
    if (hoursRemaining < 0) {
      return { allowed: true, reason: null };
    }
    if (hoursRemaining < BOOKING_POLICY_MIN_HOURS) {
      return {
        allowed: false,
        withinLockWindow: true,
        reason: `Booking policy: Rescheduling or free cancellation requires at least ${BOOKING_POLICY_MIN_HOURS} hours notice before the appointment.`,
      };
    }
    return { allowed: true, reason: null };
  },

  async rescheduleAppointment(id, { date, time, reason, notes, bypassPolicy = false }) {
    if (isRemoteEnabled()) {
      if (String(id || '').startsWith('pappt_')) {
        return apiRequest(API_ENDPOINTS.CHILDCARE_APPOINTMENT_RESCHEDULE(id), {
          method: 'POST',
          body: JSON.stringify({ date, time }),
        });
      }
      const localPed = await storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []);
      if (Array.isArray(localPed) && localPed.some((a) => a.id === id)) {
        const current = localPed.find((a) => a.id === id);
        if (!bypassPolicy) {
          const policy = this.canModifyByPolicy(current);
          if (!policy.allowed) throw new Error(policy.reason);
        }
        const conflict = localPed.some(
          (a) => a.id !== id && a.status !== 'Cancelled' && a.doctorId === current.doctorId && a.date === date && a.time === time
        );
        if (conflict) {
          const err = new Error('Selected slot is already booked. Please choose another slot.');
          err.code = 'SLOT_ALREADY_BOOKED';
          throw err;
        }
        const updatedAppt = {
          ...current,
          date,
          time,
          reason: reason !== undefined ? reason.trim() : current.reason,
          notes: notes !== undefined ? notes.trim() : current.notes,
          rescheduledAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await storageService.setItem(
          STORAGE_KEYS.CHILDCARE_APPOINTMENTS,
          localPed.map((a) => (a.id === id ? updatedAppt : a))
        );
        return updatedAppt;
      }
      const res = await apiRequest(API_ENDPOINTS.APPOINTMENT_RESCHEDULE(id), {
        method: 'POST',
        body: JSON.stringify({ date, time, reason, notes }),
      });
      return res?.appointment || res;
    }

    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (!current) throw new Error('Appointment not found');

    if (!bypassPolicy) {
      const policy = this.canModifyByPolicy(current);
      if (!policy.allowed) {
        throw new Error(policy.reason);
      }
    }

    if (current.doctorId) {
      const conflict = await this.checkSlotConflict(current.doctorId, date, time, id);
      if (conflict) {
        const err = new Error('Selected slot is already booked. Please choose another slot.');
        err.code = 'SLOT_ALREADY_BOOKED';
        throw err;
      }
    }

    if (current.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }

    const updatedAppt = {
      ...current,
      date,
      time,
      reason: reason !== undefined ? reason.trim() : current.reason,
      notes: notes !== undefined ? notes.trim() : current.notes,
      rescheduledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    updatedAppt.notificationId = await notificationService.scheduleAppointmentReminder(updatedAppt);

    const nextList = existing.map((a) => (a.id === id ? updatedAppt : a));
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, nextList);

    await notificationService.addNotification({
      type: 'APPOINTMENT_REMINDER',
      title: `Appointment Rescheduled: ${updatedAppt.doctorName}`,
      body: `New slot: ${updatedAppt.date} at ${updatedAppt.time}`,
      relatedId: updatedAppt.id,
    });

    return updatedAppt;
  },

  async cancelAppointment(id, cancelReason = 'Cancelled by patient', { bypassPolicy = false } = {}) {
    if (isRemoteEnabled()) {
      if (String(id || '').startsWith('pappt_')) {
        return apiRequest(API_ENDPOINTS.CHILDCARE_APPOINTMENT_CANCEL(id), {
          method: 'POST',
          body: JSON.stringify({ reason: cancelReason }),
        });
      }
      const localPed = await storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []);
      if (Array.isArray(localPed) && localPed.some((a) => a.id === id)) {
        const current = localPed.find((a) => a.id === id);
        if (!bypassPolicy) {
          const policy = this.canModifyByPolicy(current);
          if (!policy.allowed) throw new Error(policy.reason);
        }
        const updated = localPed.map((a) =>
          a.id === id
            ? {
                ...a,
                status: 'Cancelled',
                cancelReason: cancelReason || 'Cancelled by patient',
                cancelledAt: new Date().toISOString(),
                paymentStatus: a.paymentStatus === 'Paid' ? 'Refunded' : 'Cancelled',
                updatedAt: new Date().toISOString(),
              }
            : a
        );
        await storageService.setItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, updated);
        return updated.find((a) => a.id === id);
      }
      const res = await apiRequest(API_ENDPOINTS.APPOINTMENT_CANCEL(id), {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      return res?.appointment || res;
    }

    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (!current) throw new Error('Appointment not found');

    if (!bypassPolicy) {
      const policy = this.canModifyByPolicy(current);
      if (!policy.allowed) {
        throw new Error(policy.reason);
      }
    }

    if (current.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }

    const nextPaymentStatus =
      current.paymentStatus === 'Paid' ? 'Refunded' : 'Cancelled';

    const updated = existing.map((a) =>
      a.id === id
        ? {
            ...a,
            status: 'Cancelled',
            cancelReason: cancelReason || 'Cancelled by patient',
            cancelledAt: new Date().toISOString(),
            paymentStatus: nextPaymentStatus,
            notificationId: null,
            updatedAt: new Date().toISOString(),
          }
        : a
    );

    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, updated);

    await notificationService.addNotification({
      type: 'APPOINTMENT_REMINDER',
      title: `Appointment Cancelled: ${current.doctorName}`,
      body: `Slot ${current.date} at ${current.time} released.${nextPaymentStatus === 'Refunded' ? ' Refund initiated.' : ''}`,
      relatedId: current.id,
    });

    return updated.find((a) => a.id === id);
  },

  async updateAppointmentStatus(id, status) {
    if (isRemoteEnabled()) {
      const localPed = await storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []);
      if (Array.isArray(localPed) && localPed.some((a) => a.id === id)) {
        const updated = localPed.map((a) =>
          a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a
        );
        await storageService.setItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, updated);
        return updated.find((a) => a.id === id);
      }
    }
    if (isRemoteEnabled() && status === 'Completed') {
      const res = await apiRequest(API_ENDPOINTS.APPOINTMENT_COMPLETE(id), { method: 'POST' });
      return res?.appointment || res;
    }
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
    const localPed = await storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []);
    if (Array.isArray(localPed) && localPed.some((a) => a.id === id)) {
      const updatedPed = localPed.filter((a) => a.id !== id);
      await storageService.setItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, updatedPed);
      return this.getAppointments();
    }
    const existing = await this.getAppointments();
    const current = existing.find((a) => a.id === id);
    if (current?.notificationId) {
      await notificationService.cancelScheduledNotifications([current.notificationId]);
    }
    const updated = existing.filter((a) => a.id !== id);
    await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, updated);
    return updated;
  },

  isVideoJoinEligible(appointment) {
    if (!appointment || appointment.consultationType !== 'Video') {
      return { eligible: false, windowStatus: 'not_video', label: null };
    }
    if (appointment.status !== 'Upcoming') {
      return { eligible: false, windowStatus: 'inactive', label: null };
    }

    const dt = combineDateAndTime(appointment.date, appointment.time);
    if (!dt) {
      return { eligible: true, windowStatus: 'ready', label: 'Join Video Consultation' };
    }

    const diffMins = (dt.getTime() - Date.now()) / 60000;
    if (diffMins <= 30 && diffMins >= -90) {
      return {
        eligible: true,
        windowStatus: 'ready',
        label: 'Join Video Consultation',
      };
    }
    if (diffMins > 30) {
      return {
        eligible: true,
        windowStatus: 'early',
        label: 'Waiting Room / Pre-Check',
      };
    }
    return {
      eligible: false,
      windowStatus: 'expired',
      label: 'Session Window Closed',
    };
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
