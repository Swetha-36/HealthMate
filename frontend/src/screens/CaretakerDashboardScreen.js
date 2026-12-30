import { useAppData } from '../hooks/useAppData';
import { isRemoteEnabled } from '../services/apiClient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { UserCheck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { caretakerService } from '../services/caretakerService';

export default function CaretakerDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { authSession, signOut } = useAppData();
  const remote = isRemoteEnabled();
  const leave = async () => {
    if (!remote) return navigation.goBack();
    await signOut();
  };

  const [loading, setLoading] = useState(true);
  const [caretakers, setCaretakers] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [bookings, setBookings] = useState([]);

  const loadAll = useCallback(async () => {
    const [cts, bks] = await Promise.all([
      caretakerService.searchCaretakers(),
      caretakerService.listBookings(),
    ]);
    return { cts: remote ? cts.filter(c => c.id === authSession?.caretakerId) : cts, bks };
  }, [remote, authSession?.caretakerId]);

  useEffect(() => {
    let active = true;
    loadAll()
      .then(({ cts, bks }) => {
        if (!active) return;
        setCaretakers(cts);
        if (cts.length > 0) setSelectedId((prev) => prev || cts[0].id);
        setBookings(bks);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const activeCaretaker = caretakers.find((c) => c.id === selectedId) || caretakers[0] || null;
  const myBookings = activeCaretaker
    ? bookings.filter((b) => b.caretakerId === activeCaretaker.id)
    : bookings;

  const earnings = myBookings
    .filter((b) => b.status === 'Completed')
    .reduce((acc, b) => acc + Number(b.price || 0), 0);

  const handleToggleAvail = async (nextVal) => {
    if (!activeCaretaker) return;
    await caretakerService.toggleCaretakerAvailability(activeCaretaker.id, nextVal);
    const { cts } = await loadAll();
    setCaretakers(cts);
  };

  const handleAction = async (bookingId, action) => {
    await caretakerService.performBookingAction(bookingId, action);
    const { bks } = await loadAll();
    setBookings(bks);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="CARETAKER PORTAL"
        title="Caretaker Shift Dashboard"
        subtitle="Manage requests, arrival check-in & shift earnings"
        onBack={leave}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : (
          <>
            {!remote && <ChipSelector
              label="Active Caretaker Profile"
              horizontal
              options={caretakers.map((c) => ({ label: c.fullName, value: c.id }))}
              selectedValue={selectedId}
              onSelect={setSelectedId}
            />}

            {activeCaretaker ? (
              <Card variant="tinted" style={styles.profileCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h2}>{activeCaretaker.fullName}</Text>
                    <Text style={TYPOGRAPHY.caption}>
                      Service Area: {activeCaretaker.serviceArea}
                    </Text>
                  </View>
                  <StatusBadge
                    label={activeCaretaker.verificationStatus || 'Verified'}
                    tone="success"
                    showDot
                  />
                </View>

                <View style={styles.rowBetween}>
                  <Text style={TYPOGRAPHY.bodyMedium}>Accepting New Bookings</Text>
                  <Switch
                    value={Boolean(activeCaretaker.available)}
                    onValueChange={handleToggleAvail}
                  />
                </View>

                <View style={styles.kpiRow}>
                  <View style={styles.kpiBox}>
                    <Text style={TYPOGRAPHY.caption}>Assigned Shifts</Text>
                    <Text style={TYPOGRAPHY.h2}>{myBookings.length}</Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={TYPOGRAPHY.caption}>Completed Earnings</Text>
                    <Text style={TYPOGRAPHY.h2}>₹{earnings}</Text>
                  </View>
                </View>
              </Card>
            ) : null}

            <Text style={TYPOGRAPHY.h3}>Shift Requests & Active Visits</Text>

            {myBookings.length === 0 ? (
              <EmptyState
                icon={<UserCheck size={24} color={COLORS.primary} />}
                title="No assigned bookings yet"
                message="Bookings submitted from Home Caretakers will appear here for accept/decline and check-in/check-out."
              />
            ) : (
              myBookings.map((b) => (
                <Card key={b.id} style={styles.bookingCard}>
                  <View style={styles.rowBetween}>
                    <Text style={TYPOGRAPHY.overline}>{b.bookingCode}</Text>
                    <StatusBadge label={b.status} showDot />
                  </View>
                  <Text style={TYPOGRAPHY.h3}>
                    {b.patientName} · {b.category}
                  </Text>
                  <Text style={TYPOGRAPHY.body}>
                    {b.arrangement} · {b.bookingDate} at {b.startTime} ({b.durationLabel})
                  </Text>
                  <Text style={TYPOGRAPHY.caption}>Address: {b.serviceAddress}</Text>
                  {b.careInstructions ? (
                    <Text style={TYPOGRAPHY.caption}>Instructions: {b.careInstructions}</Text>
                  ) : null}

                  <View style={styles.actionRow}>
                    {b.status === 'Requested' ? (
                      <>
                        <SecondaryButton
                          title="Decline"
                          size="sm"
                          variant="outlineDanger"
                          onPress={() => handleAction(b.id, 'decline')}
                          style={{ flex: 1 }}
                        />
                        <PrimaryButton
                          title="Accept Visit"
                          size="sm"
                          onPress={() => handleAction(b.id, 'accept')}
                          style={{ flex: 1 }}
                        />
                      </>
                    ) : null}
                    {b.status === 'Accepted' ? (
                      <PrimaryButton
                        title="Mark Arrival (Check In)"
                        size="sm"
                        onPress={() => handleAction(b.id, 'check-in')}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                    {b.status === 'CheckedIn' ? (
                      <PrimaryButton
                        title="Complete Visit (Check Out)"
                        size="sm"
                        onPress={() => handleAction(b.id, 'check-out')}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                  </View>
                </Card>
              ))
            )}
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
    content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
    profileCard: { gap: SPACING.sm },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    kpiRow: { flexDirection: 'row', gap: SPACING.sm },
    kpiBox: {
      flex: 1,
      backgroundColor: COLORS.surface,
      padding: SPACING.md,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    bookingCard: { gap: 6 },
    actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  })
);
