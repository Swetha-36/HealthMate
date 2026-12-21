import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  MapPin,
  ShieldCheck,
  Stethoscope,
  Video,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { doctorService } from '../services/doctorService';
import { appointmentService } from '../services/appointmentService';
import { PAYMENT_GATEWAY_CONFIG } from '../services/apiClient';
import { formatDisplayDate, formatTime12h, toLocalDateString } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import CalendarPicker from '../components/appointments/CalendarPicker';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import EmptyState from '../components/common/EmptyState';

const STEPS = [
  { num: 1, label: 'Type' },
  { num: 2, label: 'Date' },
  { num: 3, label: 'Slot' },
  { num: 4, label: 'Summary' },
  { num: 5, label: 'Confirm' },
];

export default function BookAppointmentScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const {
    doctorId,
    preferredConsultationType = 'In-Person',
    preselectedDate = null,
    preselectedTime = null,
    rescheduleAppointmentId = null,
  } = route.params || {};

  const { profile, appointments, refreshAll } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const existingToReschedule = useMemo(
    () =>
      rescheduleAppointmentId
        ? appointments.find((a) => a.id === rescheduleAppointmentId)
        : null,
    [appointments, rescheduleAppointmentId]
  );

  const effectiveDoctorId = doctorId || existingToReschedule?.doctorId;
  const isReschedule = Boolean(existingToReschedule);

  const [doctor, setDoctor] = useState(null);
  const [loadingDoctor, setLoadingDoctor] = useState(true);

  const [step, setStep] = useState(isReschedule ? 2 : 1);
  const [consultationType, setConsultationType] = useState(
    existingToReschedule?.consultationType ||
      (preferredConsultationType === 'Video' ? 'Video' : 'In-Person')
  );
  const [selectedDate, setSelectedDate] = useState(
    preselectedDate || existingToReschedule?.date || toLocalDateString(new Date())
  );
  const [selectedTime, setSelectedTime] = useState(preselectedTime || '');
  const [reason, setReason] = useState(existingToReschedule?.reason || '');
  const [notes, setNotes] = useState(existingToReschedule?.notes || '');
  const [paymentMode, setPaymentMode] = useState('PAY_NOW'); // 'PAY_NOW' | 'PAY_AT_CLINIC'
  const [paymentMethod, setPaymentMethod] = useState('Card');

  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedAppt, setConfirmedAppt] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    let active = true;
    if (!effectiveDoctorId) {
      Promise.resolve().then(() => {
        if (active) setLoadingDoctor(false);
      });
      return () => {
        active = false;
      };
    }
    doctorService.getDoctorById(effectiveDoctorId).then((doc) => {
      if (!active) return;
      setDoctor(doc);
      if (doc && !isReschedule) {
        const validType = doc.consultationTypes?.includes(consultationType)
          ? consultationType
          : doc.consultationTypes?.[0] || 'In-Person';
        setConsultationType(validType);
        setReason((prev) =>
          prev && prev.trim().length > 0
            ? prev
            : `${doc.diseasesTreated?.[0] || doc.specialization} consultation & follow-up`
        );
        setNotes((prev) =>
          prev && prev.trim().length > 0
            ? prev
            : 'Pre-filled consultation notes. Please bring recent readings or prescriptions.'
        );
      }
      setLoadingDoctor(false);
    });
    return () => {
      active = false;
    };
  }, [effectiveDoctorId, isReschedule, consultationType]);

  const loadSlots = useCallback(async () => {
    if (!doctor || !selectedDate) return;
    setLoadingSlots(true);
    try {
      const list = await doctorService.getAvailableSlotsForDoctor(
        doctor.id,
        selectedDate,
        consultationType
      );
      setSlots(list);
      if (selectedTime) {
        const stillAvailable = list.some((s) => s.time === selectedTime && s.available);
        if (!stillAvailable) setSelectedTime('');
      }
    } finally {
      setLoadingSlots(false);
    }
  }, [doctor, selectedDate, consultationType, selectedTime]);

  useEffect(() => {
    let active = true;
    if (!doctor || !selectedDate) return undefined;
    doctorService
      .getAvailableSlotsForDoctor(doctor.id, selectedDate, consultationType)
      .then((list) => {
        if (!active) return;
        setSlots(list);
        setSelectedTime((prev) => {
          if (prev && list.some((s) => s.time === prev && s.available)) {
            return prev;
          }
          const firstOpen = list.find((s) => s.available);
          return firstOpen ? firstOpen.time : '';
        });
        setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [doctor, selectedDate, consultationType]);

  const activeFee = useMemo(() => {
    if (!doctor) return existingToReschedule?.fee || 0;
    return consultationType === 'Video'
      ? (doctor.videoFee ?? doctor.inPersonFee ?? 0)
      : (doctor.inPersonFee ?? 0);
  }, [doctor, consultationType, existingToReschedule]);

  const disabledWeekdays = useMemo(() => {
    if (!doctor?.workingDays) return [];
    const allowed = new Set(doctor.workingDays);
    return [0, 1, 2, 3, 4, 5, 6].filter((d) => !allowed.has(d));
  }, [doctor]);

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1 && !consultationType) {
      setErrorMsg('Please select a consultation type.');
      return;
    }
    if (step === 2 && !selectedDate) {
      setErrorMsg('Please pick a preferred date.');
      return;
    }
    if (step === 3) {
      if (!selectedTime) {
        setErrorMsg('Please choose an available time slot.');
        return;
      }
      if (!reason || reason.trim().length < 3) {
        setErrorMsg('Please enter your symptoms or visit reason (at least 3 characters).');
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handleConfirmBooking = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      let result;
      if (isReschedule && existingToReschedule) {
        result = await appointmentService.rescheduleAppointment(
          existingToReschedule.id,
          {
            date: selectedDate,
            time: selectedTime,
            reason,
            notes,
          }
        );
      } else {
        result = await appointmentService.bookAppointment({
          doctorId: doctor.id,
          doctorName: doctor.fullName,
          doctorPhotoUrl: doctor.photoUrl,
          specialty: doctor.specialization,
          hospitalId: doctor.hospitalId,
          hospitalName: doctor.hospitalName,
          hospitalAddress: doctor.hospitalAddress,
          consultationType,
          date: selectedDate,
          time: selectedTime,
          reason,
          notes,
          fee: activeFee,
          currency: doctor.currency || 'USD',
          paymentMode:
            consultationType === 'Video' ? 'PAY_NOW' : paymentMode,
          paymentMethod:
            paymentMode === 'PAY_AT_CLINIC' && consultationType === 'In-Person'
              ? 'Pay at Clinic'
              : `${paymentMethod} (${PAYMENT_GATEWAY_CONFIG.configured ? 'Live' : 'Demo'})`,
          patientName: profile?.fullName || 'Patient',
        });
      }

      await refreshAll();
      setConfirmedAppt(result);
    } catch (err) {
      if (err.code === 'SLOT_ALREADY_BOOKED') {
        setErrorMsg(err.message);
        setStep(3);
        await loadSlots();
      } else {
        Alert.alert('Booking Failed', err.message || 'Could not complete booking.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDoctor) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader
          title={isReschedule ? 'Reschedule Appointment' : 'Book Appointment'}
          onBack={() => navigation.goBack()}
        />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!doctor) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Book Appointment" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <EmptyState
            icon={<Stethoscope size={24} color={COLORS.primary} />}
            title="Clinician unavailable"
            message="Please select a doctor from the directory to schedule an appointment."
            actionTitle="Back to Directory"
            onAction={() => navigation.goBack()}
          />
        </View>
      </SafeAreaView>
    );
  }

  // Confirmation View after successful booking
  if (confirmedAppt) {
    const isVideo = confirmedAppt.consultationType === 'Video';
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader
          title="Booking Confirmed"
          subtitle={`Booking ID: ${confirmedAppt.bookingCode}`}
        />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            isWide && styles.scrollContentWide,
          ]}
        >
          <View style={styles.confirmCard}>
            <View style={styles.successCircle}>
              <CheckCircle2 size={36} color={COLORS.primary} />
            </View>
            <Text style={styles.confirmTitle}>
              {isReschedule ? 'Appointment Rescheduled' : 'Appointment Confirmed!'}
            </Text>
            <Text style={styles.confirmSub}>
              A confirmation and reminder have been saved for your visit.
            </Text>

            <View style={styles.bookingIdPill}>
              <Text style={styles.bookingIdLabel}>BOOKING ID</Text>
              <Text style={styles.bookingIdValue}>{confirmedAppt.bookingCode}</Text>
            </View>

            <View style={styles.confirmDoctorRow}>
              <DoctorAvatar
                doctorId={confirmedAppt.doctorId}
                name={confirmedAppt.doctorName}
                photoUrl={confirmedAppt.doctorPhotoUrl}

                size={46}

              />
              <View style={styles.confirmDoctorMeta}>
                <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
                  {confirmedAppt.doctorName}
                </Text>
                <Text style={styles.confirmDoctorSub} numberOfLines={1}>
                  {confirmedAppt.specialty}
                </Text>
              </View>
            </View>

            <View style={styles.summaryBox}>
              <SummaryRow label="Doctor" value={confirmedAppt.doctorName} />
              <SummaryRow label="Specialization" value={confirmedAppt.specialty} />
              <SummaryRow
                label="Consultation Type"
                value={
                  isVideo ? 'Video Consultation' : 'In-Person Consultation'
                }
              />
              <SummaryRow
                label="Date & Time"
                value={`${formatDisplayDate(confirmedAppt.date)} • ${formatTime12h(confirmedAppt.time)}`}
              />
              <SummaryRow
                label={isVideo ? 'Telehealth Room' : 'Hospital / Clinic'}
                value={confirmedAppt.hospitalName}
              />
              <SummaryRow
                label="Payment Status"
                value={`${confirmedAppt.paymentStatus} ($${confirmedAppt.fee})`}
              />
            </View>

            <View style={styles.confirmActions}>
              {isVideo ? (
                <PrimaryButton
                  title="Open Video Waiting Room"
                  icon={<Video size={17} color={COLORS.textInverse} />}
                  onPress={() =>
                    navigation.replace('VideoConsultation', {
                      appointmentId: confirmedAppt.id,
                      role: 'patient',
                    })
                  }
                />
              ) : null}

              <SecondaryButton
                title="View in My Appointments"
                variant={isVideo ? 'outline' : 'soft'}
                onPress={() =>
                  navigation.navigate('MainTabs', {
                    screen: 'Appointments',
                    params: { initialSection: 'myAppointments' },
                  })
                }
              />

              <SecondaryButton
                title="Done"
                variant="ghost"
                onPress={() => navigation.goBack()}
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const supportsInPerson = doctor.consultationTypes?.includes('In-Person');
  const supportsVideo = doctor.consultationTypes?.includes('Video');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title={isReschedule ? 'Reschedule Visit' : 'Book Appointment'}
        subtitle={`${doctor.fullName} • ${doctor.specialization}`}
        onBack={() => (step > (isReschedule ? 2 : 1) ? setStep((s) => s - 1) : navigation.goBack())}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Selected Doctor Banner */}
        <View style={styles.doctorBannerCard}>
          <DoctorAvatar
            doctorId={doctor.id}
            name={doctor.fullName}
            photoUrl={doctor.photoUrl}
            size={48}
            fallbackColor={doctor.avatarTone || COLORS.primaryFill}
          />
          <View style={styles.doctorBannerMeta}>
            <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
              {doctor.fullName}
            </Text>
            <Text style={styles.doctorBannerSub} numberOfLines={1}>
              {doctor.specialization} • {doctor.hospitalName}
            </Text>
          </View>
        </View>

        {/* 5-Step Progress Indicator */}
        <View style={styles.stepper}>
          {STEPS.map((item) => {
            const active = item.num === step;
            const completed = item.num < step;
            const disabledStep = isReschedule && item.num === 1;
            return (
              <TouchableOpacity
                key={item.num}
                disabled={disabledStep || item.num > step}
                onPress={() => setStep(item.num)}
                style={styles.stepItem}
              >
                <View
                  style={[
                    styles.stepCircle,
                    active && styles.stepCircleActive,
                    completed && styles.stepCircleDone,
                  ]}
                >
                  <Text
                    style={[
                      styles.stepNum,
                      (active || completed) && styles.stepNumActive,
                    ]}
                  >
                    {item.num}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    active && styles.stepLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Info size={16} color={COLORS.danger} />
            <Text style={styles.errorBannerText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* STEP 1: Consultation Type */}
        {step === 1 ? (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Step 1: Choose Consultation Type</Text>
            <Text style={styles.stepSub}>
              Select how you would like to consult with {doctor.fullName}.
            </Text>

            <TouchableOpacity
              disabled={!supportsInPerson}
              onPress={() => setConsultationType('In-Person')}
              style={[
                styles.typeOption,
                consultationType === 'In-Person' && styles.typeOptionSelected,
                !supportsInPerson && styles.typeOptionDisabled,
              ]}
            >
              <View style={styles.typeIconBox}>
                <Building2 size={22} color={COLORS.primary} />
              </View>
              <View style={styles.typeBody}>
                <Text style={TYPOGRAPHY.h3}>In-Person Appointment</Text>
                <Text style={styles.typeDesc}>
                  Visit {doctor.hospitalName} ({doctor.area || doctor.city})
                </Text>
                <Text style={styles.typeMeta}>
                  {supportsInPerson
                    ? `Fee: $${doctor.inPersonFee} • Pay online or at clinic`
                    : 'Not offered by this doctor'}
                </Text>
              </View>
              <View
                style={[
                  styles.radioOuter,
                  consultationType === 'In-Person' && styles.radioOuterActive,
                ]}
              >
                {consultationType === 'In-Person' ? (
                  <View style={styles.radioInner} />
                ) : null}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!supportsVideo}
              onPress={() => {
                setConsultationType('Video');
                setPaymentMode('PAY_NOW');
              }}
              style={[
                styles.typeOption,
                consultationType === 'Video' && styles.typeOptionSelected,
                !supportsVideo && styles.typeOptionDisabled,
              ]}
            >
              <View style={[styles.typeIconBox, { backgroundColor: COLORS.secondaryLight }]}>
                <Video size={22} color={COLORS.secondaryDark} />
              </View>
              <View style={styles.typeBody}>
                <Text style={TYPOGRAPHY.h3}>Video Consultation</Text>
                <Text style={styles.typeDesc}>
                  Consult from home with secure waiting room & audio/video controls
                </Text>
                <Text style={styles.typeMeta}>
                  {supportsVideo
                    ? `Fee: $${doctor.videoFee ?? doctor.inPersonFee} • Pre-paid online`
                    : 'Clinic visit only for this specialty'}
                </Text>
              </View>
              <View
                style={[
                  styles.radioOuter,
                  consultationType === 'Video' && styles.radioOuterActive,
                ]}
              >
                {consultationType === 'Video' ? (
                  <View style={styles.radioInner} />
                ) : null}
              </View>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* STEP 2: Interactive Calendar */}
        {step === 2 ? (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Step 2: Select Preferred Date</Text>
            <Text style={styles.stepSub}>
              Available working days for {doctor.fullName} ({consultationType}).
            </Text>
            <CalendarPicker
              selectedDate={selectedDate}
              minDate={toLocalDateString(new Date())}
              disabledWeekdays={disabledWeekdays}
              disabledDates={doctor.unavailableDates || []}
              onSelectDate={(d) => {
                setSelectedDate(d);
                setSelectedTime('');
              }}
            />
            <View style={styles.selectedDateBar}>
              <Calendar size={16} color={COLORS.primary} />
              <Text style={styles.selectedDateText}>
                Selected: {formatDisplayDate(selectedDate)}
              </Text>
            </View>
          </View>
        ) : null}

        {/* STEP 3: Available Time Slots & Reason */}
        {step === 3 ? (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Step 3: Choose Time Slot & Reason</Text>
            <Text style={styles.stepSub}>
              Live availability for {formatDisplayDate(selectedDate)} ({consultationType}). Already booked slots are locked to prevent double-booking.
            </Text>

            {loadingSlots ? (
              <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 20 }} />
            ) : slots.length === 0 ? (
              <EmptyState
                icon={<Clock size={22} color={COLORS.primary} />}
                title="No slots on this date"
                message="Please pick another date from the calendar."
                actionTitle="Change Date"
                onAction={() => setStep(2)}
              />
            ) : (
              <View style={styles.slotsGrid}>
                {slots.map((slot) => {
                  const isSelected = selectedTime === slot.time;
                  return (
                    <TouchableOpacity
                      key={slot.time}
                      disabled={!slot.available}
                      onPress={() => setSelectedTime(slot.time)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected, disabled: !slot.available }}
                      style={[
                        styles.slotChip,
                        isSelected && styles.slotChipSelected,
                        !slot.available && styles.slotChipDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.slotChipText,
                          isSelected && styles.slotChipTextSelected,
                          !slot.available && styles.slotChipTextDisabled,
                        ]}
                      >
                        {slot.label}
                      </Text>
                      {slot.booked ? (
                        <Text style={styles.slotBookedBadge}>Booked</Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View style={styles.reasonFields}>
              <CustomInput
                label="Symptoms or Visit Reason"
                required
                value={reason}
                onChangeText={setReason}
                placeholder="e.g. Follow-up on blood sugar & medication dosage"
              />
              <CustomInput
                label="Additional Notes for Doctor (Optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Allergies, recent lab readings, or questions"
                multiline
              />
            </View>
          </View>
        ) : null}

        {/* STEP 4: Appointment Summary */}
        {step === 4 ? (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Step 4: Appointment Summary</Text>
            <Text style={styles.stepSub}>
              Please review your consultation details carefully before confirming.
            </Text>

            <View style={styles.confirmDoctorRow}>
              <DoctorAvatar
                doctorId={confirmedAppt.doctorId}
                name={confirmedAppt.doctorName}
                photoUrl={confirmedAppt.doctorPhotoUrl}

                size={46}

              />
              <View style={styles.confirmDoctorMeta}>
                <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
                  {confirmedAppt.doctorName}
                </Text>
                <Text style={styles.confirmDoctorSub} numberOfLines={1}>
                  {confirmedAppt.specialty}
                </Text>
              </View>
            </View>

            <View style={styles.summaryBox}>
              <SummaryRow label="Doctor" value={doctor.fullName} />
              <SummaryRow label="Specialization" value={doctor.specialization} />
              <SummaryRow
                label="Consultation Type"
                value={
                  consultationType === 'Video'
                    ? 'Video Consultation'
                    : 'In-Person Appointment'
                }
              />
              <SummaryRow
                label="Date"
                value={formatDisplayDate(selectedDate)}
              />
              <SummaryRow
                label="Time"
                value={formatTime12h(selectedTime)}
              />
              <SummaryRow label="Consultation Fee" value={`$${activeFee}`} />
              {consultationType === 'In-Person' ? (
                <>
                  <SummaryRow label="Hospital / Clinic" value={doctor.hospitalName} />
                  <SummaryRow label="Clinic Address" value={doctor.hospitalAddress} />
                </>
              ) : (
                <SummaryRow
                  label="Video Room"
                  value="Encrypted Waiting Room (link active before call)"
                />
              )}
              <SummaryRow label="Reason" value={reason} />
            </View>

            <View style={styles.policyNotice}>
              <ShieldCheck size={16} color={COLORS.primary} />
              <Text style={styles.policyNoticeText}>
                Booking Policy: Free rescheduling or cancellation up to 2 hours before the appointment time.
              </Text>
            </View>
          </View>
        ) : null}

        {/* STEP 5: Payment & Final Confirmation */}
        {step === 5 ? (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Step 5: Confirm & Payment</Text>
            <Text style={styles.stepSub}>
              {isReschedule
                ? 'Confirm your new appointment date and time.'
                : 'Choose how you would like to settle the consultation fee.'}
            </Text>

            {!isReschedule ? (
              <>
                {!PAYMENT_GATEWAY_CONFIG.configured ? (
                  <View style={styles.demoGatewayBanner}>
                    <Info size={16} color={COLORS.warningText} />
                    <Text style={styles.demoGatewayText}>
                      Payment gateway not configured: payment selection below records demo payment status locally until Stripe/Razorpay checkout is connected.
                    </Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  onPress={() => setPaymentMode('PAY_NOW')}
                  style={[
                    styles.payOption,
                    paymentMode === 'PAY_NOW' && styles.payOptionSelected,
                  ]}
                >
                  <CreditCard size={20} color={COLORS.primary} />
                  <View style={styles.payOptionBody}>
                    <Text style={TYPOGRAPHY.h3}>Pay Now (${activeFee})</Text>
                    <Text style={styles.payOptionSub}>
                      Card, Digital Wallet, or Insurance Copay
                    </Text>
                  </View>
                </TouchableOpacity>

                {paymentMode === 'PAY_NOW' ? (
                  <View style={styles.methodChips}>
                    {['Card', 'UPI / Wallet', 'Insurance Copay'].map((m) => (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setPaymentMethod(m)}
                        style={[
                          styles.methodChip,
                          paymentMethod === m && styles.methodChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.methodChipText,
                            paymentMethod === m && styles.methodChipTextActive,
                          ]}
                        >
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}

                {consultationType === 'In-Person' ? (
                  <TouchableOpacity
                    onPress={() => setPaymentMode('PAY_AT_CLINIC')}
                    style={[
                      styles.payOption,
                      paymentMode === 'PAY_AT_CLINIC' && styles.payOptionSelected,
                    ]}
                  >
                    <MapPin size={20} color={COLORS.secondaryDark} />
                    <View style={styles.payOptionBody}>
                      <Text style={TYPOGRAPHY.h3}>Pay at Clinic (${activeFee})</Text>
                      <Text style={styles.payOptionSub}>
                        Pay at {doctor.hospitalName} reception desk
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : null}

            <View style={styles.finalSummaryStrip}>
              <Text style={styles.finalSummaryLabel}>Total Due</Text>
              <Text style={styles.finalSummaryAmt}>
                {isReschedule ? 'No Extra Charge' : `$${activeFee}`}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Navigation Buttons */}
        <View style={styles.navActions}>
          {step > (isReschedule ? 2 : 1) ? (
            <SecondaryButton
              title="Back"
              onPress={() => setStep((s) => s - 1)}
              style={styles.navBtn}
            />
          ) : null}

          {step < 5 ? (
            <PrimaryButton
              title="Continue"
              onPress={handleNext}
              style={styles.navBtnWide}
            />
          ) : (
            <PrimaryButton
              title={isReschedule ? 'Confirm Reschedule' : 'Confirm & Book'}
              onPress={handleConfirmBooking}
              loading={submitting}
              style={styles.navBtnWide}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value }) {
  const styles = useStyles();
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value || '—'}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  scrollContentWide: {
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  doctorBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.subtle,
  },
  doctorBannerMeta: {
    flex: 1,
  },
  doctorBannerSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  stepItem: {
    alignItems: 'center',
    flex: 1,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.primaryFill,
  },
  stepCircleDone: {
    backgroundColor: COLORS.secondaryDark,
  },
  stepNum: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  stepNumActive: {
    color: COLORS.textInverse,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 4,
  },
  stepLabelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  stepCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  stepTitle: {
    ...TYPOGRAPHY.h2,
  },
  stepSub: {
    ...TYPOGRAPHY.body,
    marginTop: -6,
  },
  typeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.background,
  },
  typeOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  typeOptionDisabled: {
    opacity: 0.45,
  },
  typeIconBox: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBody: {
    flex: 1,
  },
  typeDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  typeMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 4,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: COLORS.primary,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: COLORS.primaryFill,
  },
  selectedDateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  selectedDateText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1.25,
    borderColor: COLORS.border,
    alignItems: 'center',
    minWidth: 94,
  },
  slotChipSelected: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  slotChipDisabled: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.borderLight,
    opacity: 0.6,
  },
  slotChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  slotChipTextSelected: {
    color: COLORS.textInverse,
  },
  slotChipTextDisabled: {
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  slotBookedBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.danger,
    marginTop: 2,
  },
  reasonFields: {
    marginTop: SPACING.sm,
  },
  summaryBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingBottom: 8,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'right',
    flex: 1,
  },
  policyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  policyNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.secondaryDark,
    lineHeight: 17,
  },
  demoGatewayBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  demoGatewayText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.warningText,
    lineHeight: 17,
  },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.background,
  },
  payOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  payOptionBody: {
    flex: 1,
  },
  payOptionSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  methodChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  methodChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  methodChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  methodChipTextActive: {
    color: COLORS.textInverse,
  },
  finalSummaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  finalSummaryLabel: {
    ...TYPOGRAPHY.label,
  },
  finalSummaryAmt: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
  },
  navActions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  navBtn: {
    flex: 1,
  },
  navBtnWide: {
    flex: 2,
  },
  confirmCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  confirmTitle: {
    ...TYPOGRAPHY.h1,
    textAlign: 'center',
  },
  confirmSub: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.lg,
  },
  bookingIdPill: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  bookingIdLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
  },
  bookingIdValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 2,
  },
  confirmDoctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    width: '100%',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  confirmDoctorMeta: {
    flex: 1,
  },
  confirmDoctorSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  confirmActions: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
}));
