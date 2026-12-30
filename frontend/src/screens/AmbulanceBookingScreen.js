import { isRemoteEnabled } from '../services/apiClient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, MapPin, ShieldAlert, Truck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { locationService } from '../services/locationService';
import {
  ambulanceBookingService,
  SCHEDULED_AMBULANCE_TYPES,
} from '../services/providerAdminService';

function defaultPickupTimeLabel() {
  return `${new Date(Date.now() + 3600000).toISOString().slice(0, 10)} 10:30 AM`;
}

export default function AmbulanceBookingScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, authSession, session } = useAppData();
  const crew = authSession?.role === 'ambulance_staff';
  const demo = session?.isDemo && !isRemoteEnabled();
  const operator = crew || demo;

  const [tab, setTab] = useState(crew ? 'bookings' : 'book'); // 'book' | 'bookings'
  const [ambulanceType, setAmbulanceType] = useState(SCHEDULED_AMBULANCE_TYPES[0]);
  const [pickupAddress, setPickupAddress] = useState(
    profile?.address || (demo ? '420 Oak Avenue, Springfield' : '')
  );
  const [destinationAddress, setDestinationAddress] = useState((demo ? 'St. Jude Regional Hospital' : ''));
  const [scheduledAt, setScheduledAt] = useState(defaultPickupTimeLabel);
  const [contactPhone, setContactPhone] = useState(profile?.phone || (demo ? '+1 (555) 234-9000' : ''));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState([]);

  const loadBookings = useCallback(async () => {
    return ambulanceBookingService.listBookings();
  }, []);

  useEffect(() => {
    let active = true;
    loadBookings()
      .then((list) => {
        if (!active) return;
        setBookings(list);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadBookings]);

  const handleUseGpsPickup = async () => {
    const res = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (res?.ok && res.location?.label) {
      setPickupAddress(res.location.label);
    } else {
      Alert.alert('GPS Unavailable', res?.error || 'Enter pickup address manually.');
    }
  };

  const handleBook = async () => {
    if (!pickupAddress.trim() || !destinationAddress.trim() || !contactPhone.trim()) {
      Alert.alert(
        'Missing Fields',
        'Pickup address, destination hospital/address, and contact phone are required.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const created = await ambulanceBookingService.createBooking({
        ambulanceType,
        pickupAddress: pickupAddress.trim(),
        destinationAddress: destinationAddress.trim(),
        scheduledAt: scheduledAt.trim(),
        contactPhone: contactPhone.trim(),
        notes: notes.trim(),
      });
      const list = await loadBookings();
      setBookings(list);
      setTab('bookings');
      Alert.alert(
        'Ambulance Request Sent',
        `Booking ${created.bookingCode} is awaiting ambulance operator confirmation.`
      );
    } catch (err) {
      Alert.alert('Booking Failed', err?.message || 'Could not submit ambulance request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOperatorAction = async (bookingId, action) => {
    try {
      await ambulanceBookingService.performAction(bookingId, action);
    } catch (err) {
      Alert.alert('Booking update failed', err.message);
    }
    const list = await loadBookings();
    setBookings(list);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="MEDICAL TRANSPORT"
        title="Ambulance Services"
        subtitle="BLS, ALS, ICU & inter-hospital transport"
        onBack={() => navigation.goBack()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Card style={styles.emergencyCard}>
          <View style={styles.emergencyHeader}>
            <AlertTriangle size={20} color={COLORS.danger} />
            <Text style={TYPOGRAPHY.h3}>Critical Life-Threatening Emergency?</Text>
          </View>
          <Text style={TYPOGRAPHY.caption}>
            Direct emergency calls remain independent of scheduled transport bookings.
          </Text>
          <View style={styles.rowGap}>
            <SecondaryButton
              size="sm"
              variant="outlineDanger"
              title="Live Emergency SOS"
              onPress={() => navigation.navigate('EmergencySos')}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        <View style={styles.tabRow}>
          {!crew && <TouchableOpacity
            style={[styles.tabBtn, tab === 'book' && styles.tabBtnActive]}
            onPress={() => setTab('book')}
          >
            <Text style={[styles.tabText, tab === 'book' && styles.tabTextActive]}>
              Request Transport
            </Text>
          </TouchableOpacity>}
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'bookings' && styles.tabBtnActive]}
            onPress={() => setTab('bookings')}
          >
            <Text style={[styles.tabText, tab === 'bookings' && styles.tabTextActive]}>
              Requests & Dispatch ({bookings.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'book' ? (
          <Card>
            <ChipSelector
              label="Ambulance Type"
              options={SCHEDULED_AMBULANCE_TYPES}
              selectedValue={ambulanceType}
              onSelect={setAmbulanceType}
            />

            <View style={styles.gpsRow}>
              <Text style={TYPOGRAPHY.label}>Pickup Location *</Text>
              <SecondaryButton
                title="Detect GPS"
                size="sm"
                variant="soft"
                icon={<MapPin size={14} color={COLORS.primary} />}
                onPress={handleUseGpsPickup}
              />
            </View>
            <CustomInput
              value={pickupAddress}
              onChangeText={setPickupAddress}
              placeholder="House / Ward / Landmark"
              multiline
            />

            <CustomInput
              label="Destination Hospital or Address"
              required
              value={destinationAddress}
              onChangeText={setDestinationAddress}
              placeholder="Target hospital or receiving clinic"
            />

            <CustomInput
              label="Pickup Date & Time"
              required
              value={scheduledAt}
              onChangeText={setScheduledAt}
            />

            <CustomInput
              label="Emergency Contact Phone"
              required
              keyboardType="phone-pad"
              value={contactPhone}
              onChangeText={setContactPhone}
            />

            <CustomInput
              label="Patient Support Requirements (Optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Stretcher, oxygen flow, wheelchair ramp, paramedic..."
              multiline
            />

            <View style={styles.noticeRow}>
              <ShieldAlert size={16} color={COLORS.warning} />
              <Text style={styles.noticeText}>
                Bookings stay in Requested status and are never marked Dispatched until an operator explicitly accepts.
              </Text>
            </View>

            <PrimaryButton
              title="Submit Ambulance Request"
              loading={submitting}
              onPress={handleBook}
              icon={<Truck size={16} color={COLORS.textInverse} />}
            />
          </Card>
        ) : loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={<Truck size={24} color={COLORS.primary} />}
            title="No ambulance bookings yet"
            message="Submit an ambulance transport request or open Live Emergency SOS."
            actionTitle={crew ? undefined : 'Request Transport'}
            onAction={() => setTab('book')}
          />
        ) : (
          bookings.map((b) => (
            <Card key={b.id} style={styles.bookingCard}>
              <View style={styles.gpsRow}>
                <Text style={TYPOGRAPHY.overline}>{b.bookingCode}</Text>
                <StatusBadge
                  label={b.status === 'Requested' ? 'Requested · Awaiting acceptance' : b.status}
                  tone={b.dispatchedConfirmed ? 'success' : 'warning'}
                  showDot
                />
              </View>
              <Text style={TYPOGRAPHY.h3}>{b.ambulanceType}</Text>
              <Text style={TYPOGRAPHY.body}>
                {crew && !b.ambulanceId
                  ? 'Addresses are available to the assigned crew after acceptance.'
                  : `Pickup: ${b.pickupAddress}\nDestination: ${b.destinationAddress}`}
              </Text>
              <Text style={TYPOGRAPHY.caption}>
                Scheduled: {b.scheduledAt} · Est. Fee: ₹{b.estimatedFee}
              </Text>

              <View style={styles.actionWrap}>
                {b.status === 'Requested' ? (
                  <>
                    {operator && <PrimaryButton
                      title="Operator: Accept Dispatch"
                      size="sm"
                      onPress={() => handleOperatorAction(b.id, 'accept')}
                    />}
                    {!crew && <SecondaryButton
                      title="Cancel"
                      size="sm"
                      variant="outlineDanger"
                      onPress={() => handleOperatorAction(b.id, 'cancel')}
                    />}
                  </>
                ) : null}
                {operator && b.status === 'Accepted' ? (
                  <PrimaryButton
                    title="Mark En Route"
                    size="sm"
                    onPress={() => handleOperatorAction(b.id, 'en-route')}
                  />
                ) : null}
                {operator && b.status === 'En Route' ? (
                  <PrimaryButton
                    title="Mark Picked Up"
                    size="sm"
                    onPress={() => handleOperatorAction(b.id, 'picked-up')}
                  />
                ) : null}
                {operator && b.status === 'Picked Up' ? (
                  <PrimaryButton
                    title="Mark Completed"
                    size="sm"
                    onPress={() => handleOperatorAction(b.id, 'complete')}
                  />
                ) : null}
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
    emergencyCard: {
      backgroundColor: COLORS.dangerBg,
      borderColor: COLORS.pinkBorder,
      gap: 8,
    },
    emergencyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowGap: { flexDirection: 'row', gap: SPACING.sm },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: RADIUS.md,
      padding: 4,
    },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, alignItems: 'center' },
    tabBtnActive: { backgroundColor: COLORS.surface },
    tabText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.textMuted },
    tabTextActive: { color: COLORS.primary },
    gpsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    noticeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.warningBg,
      padding: SPACING.sm,
      borderRadius: RADIUS.sm,
      marginBottom: SPACING.md,
    },
    noticeText: { ...TYPOGRAPHY.caption, color: COLORS.warningText, flex: 1 },
    bookingCard: { gap: 6 },
    actionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  })
);
