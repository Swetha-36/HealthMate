import React, { useMemo, useState } from 'react';
import { Alert, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  CARETAKER_ARRANGEMENTS,
  CARETAKER_CATEGORIES,
  caretakerService,
} from '../services/caretakerService';

const START_TIMES = ['07:00 AM', '09:00 AM', '02:00 PM', '08:00 PM'];
const DURATIONS = ['4 hours', '8 hours', '12 hours', '30 days'];

function defaultTomorrowDate() {
  return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
}

export default function CaretakerBookingScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, familySnapshot } = useAppData();
  const caretaker = route?.params?.caretaker;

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

  const categoryChoices = useMemo(() => {
    if (caretaker?.categories?.length) return caretaker.categories;
    return CARETAKER_CATEGORIES.filter((c) => c !== 'All');
  }, [caretaker]);

  const [selectedMemberId, setSelectedMemberId] = useState('self');
  const [category, setCategory] = useState(categoryChoices[0] || 'Elderly Caretakers');
  const [arrangement, setArrangement] = useState('Daily');
  const [bookingDate, setBookingDate] = useState(defaultTomorrowDate);
  const [startTime, setStartTime] = useState(START_TIMES[1]);
  const [durationLabel, setDurationLabel] = useState(DURATIONS[1]);
  const [serviceAddress, setServiceAddress] = useState(
    profile?.address || '420 Oak Avenue, Springfield'
  );
  const [careInstructions, setCareInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  if (!caretaker) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AppHeader title="Book Caretaker" onBack={() => navigation.goBack()} />
        <View style={styles.emptyWrap}>
          <Text style={TYPOGRAPHY.body}>Please pick a verified caretaker first.</Text>
          <PrimaryButton
            title="Browse Caretakers"
            onPress={() => navigation.replace('CaretakerDirectory')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const rateMap = {
    Hourly: caretaker.pricing?.hourly || 350,
    Daily: caretaker.pricing?.daily || 1700,
    'Night-Shift': caretaker.pricing?.nightShift || 1500,
    Monthly: caretaker.pricing?.monthly || 32000,
  };
  const estimatedFee = rateMap[arrangement] ?? 1700;

  const handleConfirm = async () => {
    if (!serviceAddress.trim() || !bookingDate.trim()) {
      Alert.alert('Missing Fields', 'Booking date and home address are required.');
      return;
    }
    const memberObj = memberOptions.find((m) => m.value === selectedMemberId);
    setSubmitting(true);
    try {
      const created = await caretakerService.bookCaretaker({
        caretakerId: caretaker.id,
        patientId: selectedMemberId === 'self' ? profile?.id || 'patient_primary' : selectedMemberId,
        patientName: memberObj?.label || profile?.name || 'Patient',
        category,
        arrangement,
        bookingDate: bookingDate.trim(),
        startTime,
        durationLabel,
        serviceAddress: serviceAddress.trim(),
        careInstructions: careInstructions.trim(),
      });
      setConfirmation(created);
    } catch (err) {
      Alert.alert('Booking Failed', err?.message || 'Could not submit caretaker booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="HOME CARE REQUEST"
        title="Book Home Caretaker"
        subtitle={caretaker.fullName}
        onBack={() => navigation.goBack()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {confirmation ? (
          <Card variant="tinted" style={styles.confirmCard}>
            <View style={styles.confirmHeader}>
              <ShieldCheck size={28} color={COLORS.primary} />
              <Text style={TYPOGRAPHY.h2}>Request Sent to Caretaker</Text>
            </View>
            <StatusBadge label={`Code: ${confirmation.bookingCode}`} tone="mint" showDot />
            <Text style={TYPOGRAPHY.body}>
              Caretaker: {confirmation.caretakerName}{'\n'}
              Patient: {confirmation.patientName}{'\n'}
              Service: {confirmation.category} ({confirmation.arrangement}){'\n'}
              Schedule: {confirmation.bookingDate} at {confirmation.startTime} ({confirmation.durationLabel}){'\n'}
              Estimated Fee: ₹{confirmation.price}
            </Text>
            <PrimaryButton
              title="Back to Caretakers & Bookings"
              onPress={() => navigation.replace('CaretakerDirectory')}
            />
          </Card>
        ) : (
          <>
            <Card variant="tinted" style={styles.summaryCard}>
              <Text style={TYPOGRAPHY.h3}>{caretaker.fullName}</Text>
              <Text style={styles.qual}>{caretaker.qualifications}</Text>
              <Text style={TYPOGRAPHY.caption}>{caretaker.scopeNote}</Text>
            </Card>

            <ChipSelector
              label="Book For (Patient or Family Member)"
              options={memberOptions}
              selectedValue={selectedMemberId}
              onSelect={setSelectedMemberId}
            />

            <ChipSelector
              label="Care Category"
              horizontal
              options={categoryChoices}
              selectedValue={category}
              onSelect={setCategory}
            />

            <ChipSelector
              label="Arrangement Type"
              options={CARETAKER_ARRANGEMENTS}
              selectedValue={arrangement}
              onSelect={setArrangement}
            />

            <CustomInput
              label="Start Date (YYYY-MM-DD)"
              required
              value={bookingDate}
              onChangeText={setBookingDate}
            />

            <ChipSelector
              label="Start Time"
              horizontal
              options={START_TIMES}
              selectedValue={startTime}
              onSelect={setStartTime}
            />

            <ChipSelector
              label="Shift Duration"
              options={DURATIONS}
              selectedValue={durationLabel}
              onSelect={setDurationLabel}
            />

            <CustomInput
              label="Home Service Address"
              required
              value={serviceAddress}
              onChangeText={setServiceAddress}
              multiline
            />

            <CustomInput
              label="Daily Living Care Instructions (Optional)"
              value={careInstructions}
              onChangeText={setCareInstructions}
              placeholder="Meal assistance, wheelchair support, walker reminders..."
              multiline
            />

            <View style={styles.btnRow}>
              <SecondaryButton
                title="Back"
                onPress={() => navigation.goBack()}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={`Confirm Request · ₹${estimatedFee}`}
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
    content: { padding: SPACING.lg, paddingBottom: 40 },
    emptyWrap: { padding: SPACING.xl, gap: SPACING.md },
    summaryCard: { marginBottom: SPACING.lg, gap: 4 },
    qual: { ...TYPOGRAPHY.bodyMedium, color: COLORS.primary },
    confirmCard: { gap: SPACING.md },
    confirmHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    btnRow: { flexDirection: 'row', gap: SPACING.md, marginTop: SPACING.sm },
  })
);
