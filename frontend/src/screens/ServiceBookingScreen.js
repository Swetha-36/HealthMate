import React, { useMemo, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FileCheck2, ShieldCheck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { healthcareServicesService } from '../services/healthcareServicesService';

const TIME_SLOTS = ['09:00 AM', '11:30 AM', '02:30 PM', '05:30 PM', '07:30 PM'];
const DURATIONS = ['1 session', '3 sessions', '7 days', 'Monthly plan'];
const PAYMENT_MODES = ['Pay on Visit', 'Pay Online (Demo)'];

function defaultTomorrowDate() {
  return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
}

export default function ServiceBookingScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, familySnapshot } = useAppData();
  const service = route?.params?.service;

  const memberOptions = useMemo(() => {
    const base = [{ label: profile?.name || 'Myself', value: 'self' }];
    const fam = Array.isArray(familySnapshot?.members) ? familySnapshot.members : [];
    fam.forEach((m) => {
      if (m?.id && m?.name) {
        base.push({ label: `${m.name} (${m.relation || 'Family'})`, value: m.id });
      }
    });
    return base;
  }, [profile, familySnapshot]);

  const [selectedMemberId, setSelectedMemberId] = useState('self');
  const [scheduledDate, setScheduledDate] = useState(defaultTomorrowDate);
  const [scheduledTime, setScheduledTime] = useState(TIME_SLOTS[0]);
  const [durationLabel, setDurationLabel] = useState(DURATIONS[0]);
  const [serviceAddress, setServiceAddress] = useState(profile?.address || '420 Oak Avenue, Springfield');
  const [prescriptionReference, setPrescriptionReference] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_MODES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  if (!service) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AppHeader title="Book Service" onBack={() => navigation.goBack()} />
        <View style={styles.emptyWrap}>
          <Text style={TYPOGRAPHY.body}>Please pick a service from the Medical Services Directory first.</Text>
          <PrimaryButton title="Go to Services" onPress={() => navigation.replace('ServicesDirectory')} />
        </View>
      </SafeAreaView>
    );
  }

  const handleConfirm = async () => {
    if (!serviceAddress.trim()) {
      Alert.alert('Address Required', 'Please provide the home or clinic visit address.');
      return;
    }
    if (service.requiresPrescription && !prescriptionReference.trim()) {
      Alert.alert(
        'Prescription Required',
        'Clinical procedures like IV therapy, injections, or prescription medicines require a valid doctor prescription reference.'
      );
      return;
    }

    const memberObj = memberOptions.find((m) => m.value === selectedMemberId);
    setSubmitting(true);
    try {
      const booking = await healthcareServicesService.bookService({
        serviceId: service.id,
        patientId: selectedMemberId === 'self' ? profile?.id || 'patient_primary' : selectedMemberId,
        patientName: memberObj?.label || profile?.name || 'Patient',
        familyMemberId: selectedMemberId === 'self' ? null : selectedMemberId,
        scheduledDate: scheduledDate.trim(),
        scheduledTime,
        durationLabel,
        serviceAddress: serviceAddress.trim(),
        prescriptionReference: prescriptionReference.trim(),
        clinicalNotes: clinicalNotes.trim(),
        paymentMethod,
      });
      setConfirmation(booking);
    } catch (err) {
      Alert.alert('Booking Failed', err?.message || 'Unable to create service booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline={service.category}
        title="Book Healthcare Service"
        subtitle={service.name}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {confirmation ? (
          <Card variant="tinted" style={styles.confirmCard}>
            <View style={styles.confirmHeader}>
              <ShieldCheck size={28} color={COLORS.primary} />
              <Text style={TYPOGRAPHY.h2}>Booking Confirmed</Text>
            </View>
            <StatusBadge label={`Code: ${confirmation.bookingCode}`} tone="success" showDot />
            <Text style={TYPOGRAPHY.bodyLarge}>{confirmation.serviceName}</Text>
            <Text style={TYPOGRAPHY.body}>
              Patient: {confirmation.patientName}{'\n'}
              Schedule: {confirmation.scheduledDate} at {confirmation.scheduledTime}{'\n'}
              Duration: {confirmation.durationLabel}{'\n'}
              Address: {confirmation.serviceAddress}{'\n'}
              Fee: ₹{confirmation.amount} ({confirmation.paymentStatus})
            </Text>
            <View style={styles.btnRow}>
              <PrimaryButton
                title="View Bookings"
                onPress={() => navigation.replace('ServicesDirectory')}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ) : (
          <>
            <Card variant="tinted" style={styles.summaryCard}>
              <Text style={TYPOGRAPHY.h3}>{service.name}</Text>
              <Text style={styles.providerText}>
                {service.provider?.displayName} · {service.provider?.qualifications}
              </Text>
              <Text style={styles.feeLine}>
                Fee: ₹{service.price} / {service.pricingUnit || 'session'}
              </Text>
              {service.requiresPrescription ? (
                <View style={styles.rxBanner}>
                  <FileCheck2 size={16} color={COLORS.info} />
                  <Text style={styles.rxText}>
                    Qualified clinician service: valid doctor prescription reference required.
                  </Text>
                </View>
              ) : null}
            </Card>

            <ChipSelector
              label="Booking For (Patient / Family)"
              options={memberOptions}
              selectedValue={selectedMemberId}
              onSelect={setSelectedMemberId}
            />

            <CustomInput
              label="Preferred Date (YYYY-MM-DD)"
              required
              value={scheduledDate}
              onChangeText={setScheduledDate}
              placeholder="2026-04-20"
            />

            <ChipSelector
              label="Preferred Time Slot"
              horizontal
              options={TIME_SLOTS}
              selectedValue={scheduledTime}
              onSelect={setScheduledTime}
            />

            <ChipSelector
              label="Duration / Plan"
              options={DURATIONS}
              selectedValue={durationLabel}
              onSelect={setDurationLabel}
            />

            <CustomInput
              label="Home / Service Address"
              required
              value={serviceAddress}
              onChangeText={setServiceAddress}
              placeholder="Full address with apartment and landmark"
              multiline
            />

            <CustomInput
              label={
                service.requiresPrescription
                  ? 'Doctor Prescription Reference / Order ID'
                  : 'Prescription / Medical Note (Optional)'
              }
              required={Boolean(service.requiresPrescription)}
              value={prescriptionReference}
              onChangeText={setPrescriptionReference}
              placeholder="e.g., RX-2026-4412 by Dr. Chen"
            />

            <CustomInput
              label="Special Clinical Instructions (Optional)"
              value={clinicalNotes}
              onChangeText={setClinicalNotes}
              placeholder="Allergies, mobility support, test fasting status..."
              multiline
            />

            <ChipSelector
              label="Payment Option"
              options={PAYMENT_MODES}
              selectedValue={paymentMethod}
              onSelect={setPaymentMethod}
            />

            <View style={styles.btnRow}>
              <SecondaryButton
                title="Cancel"
                onPress={() => navigation.goBack()}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={`Confirm · ₹${service.price}`}
                loading={submitting}
                onPress={handleConfirm}
                style={{ flex: 2 }}
              />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.lg, paddingBottom: 40 },
    emptyWrap: { padding: SPACING.xl, gap: SPACING.md },
    summaryCard: { marginBottom: SPACING.lg, gap: 6 },
    providerText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.primary },
    feeLine: { ...TYPOGRAPHY.h3, color: COLORS.textPrimary },
    rxBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.infoBg,
      padding: SPACING.sm,
      borderRadius: 8,
      marginTop: 6,
    },
    rxText: { ...TYPOGRAPHY.caption, color: COLORS.infoText, flex: 1 },
    confirmCard: { gap: SPACING.md },
    confirmHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    btnRow: { flexDirection: 'row', gap: SPACING.md, marginTop: SPACING.sm },
  })
);
