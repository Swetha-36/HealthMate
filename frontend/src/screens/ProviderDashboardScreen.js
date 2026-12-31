import { useAppData } from '../hooks/useAppData';
import { isRemoteEnabled } from '../services/apiClient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stethoscope } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import {
  LabVerifiedQueuePanel,
  PharmacyVerifiedQueuePanel,
} from '../components/services/VerifiedStaffQueues';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { providerAdminService } from '../services/providerAdminService';

export default function ProviderDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { authSession, signOut } = useAppData();
  const remote = isRemoteEnabled();
  const leave = async () => {
    if (!remote) return navigation.goBack();
    await signOut();
  };

  const [selectedProviderId, setSelectedProviderId] = useState(remote ? authSession.providerId : 'prv_iv_care');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState({
    providers: [],
    provider: null,
    services: [],
    bookings: [],
    totalEarnings: 0,
  });

  const loadDashboard = useCallback(async (provId) => {
    return providerAdminService.getProviderDashboard(provId);
  }, []);

  useEffect(() => {
    let active = true;
    loadDashboard(selectedProviderId)
      .then((res) => {
        if (!active) return;
        setDashboard(res);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedProviderId, loadDashboard]);

  const handleBookingAction = async (bookingId, action) => {
    await providerAdminService.updateProviderBookingStatus(bookingId, action);
    const next = await loadDashboard(selectedProviderId);
    setDashboard(next);
  };

  const { providers, provider, services, bookings, totalEarnings } = dashboard;

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="PROVIDER WORKSPACE"
        title="Service Provider Portal"
        subtitle="Nurses, physio, labs, pharmacy & equipment partners"
        onBack={leave}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {!remote && <View style={styles.portalLinks}>
          <SecondaryButton
            title="Blood Bank Portal"
            size="sm"
            variant="outline"
            onPress={() => navigation.navigate('BloodBankPortal')}
            style={{ flex: 1 }}
          />
          <SecondaryButton
            title="Caretaker Portal"
            size="sm"
            variant="outline"
            onPress={() => navigation.navigate('CaretakerDashboard')}
            style={{ flex: 1 }}
          />
        </View>}

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : (
          <>
            {!remote && <ChipSelector
              label="Select Provider Account"
              horizontal
              options={(providers || []).map((p) => ({
                label: p.displayName,
                value: p.id,
              }))}
              selectedValue={selectedProviderId}
              onSelect={setSelectedProviderId}
            />}

            {provider ? (
              <Card variant="tinted" style={styles.summaryCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h2}>{provider.displayName}</Text>
                    <Text style={TYPOGRAPHY.bodyMedium}>
                      {provider.organizationName} ({provider.providerType})
                    </Text>
                  </View>
                  <StatusBadge
                    label={provider.verificationStatus || 'Verified'}
                    tone={provider.verificationStatus === 'Verified' ? 'success' : 'warning'}
                    showDot
                  />
                </View>
                <Text style={TYPOGRAPHY.caption}>
                  License: {provider.licenseNumber} · {provider.qualifications}
                </Text>
                <View style={styles.kpiRow}>
                  <View style={styles.kpiBox}>
                    <Text style={TYPOGRAPHY.caption}>Listed Services</Text>
                    <Text style={TYPOGRAPHY.h2}>{services.length}</Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={TYPOGRAPHY.caption}>Total Bookings</Text>
                    <Text style={TYPOGRAPHY.h2}>{bookings.length}</Text>
                  </View>
                  <View style={styles.kpiBox}>
                    <Text style={TYPOGRAPHY.caption}>Earnings</Text>
                    <Text style={TYPOGRAPHY.h2}>₹{totalEarnings}</Text>
                  </View>
                </View>
              </Card>
            ) : null}

            {remote && String(authSession?.role || '').toLowerCase() === 'lab_staff' ? (
              <LabVerifiedQueuePanel />
            ) : null}
            {remote && String(authSession?.role || '').toLowerCase() === 'pharmacy_staff' ? (
              <PharmacyVerifiedQueuePanel />
            ) : null}

            <Text style={TYPOGRAPHY.h3}>Active Bookings Queue ({bookings.length})</Text>

            {bookings.length === 0 ? (
              <EmptyState
                icon={<Stethoscope size={24} color={COLORS.primary} />}
                title="No incoming bookings for this provider"
                message="Service bookings requested by patients from Medical Services will appear here."
                actionTitle={remote ? undefined : 'Open Medical Services'}
                onAction={() => navigation.navigate('ServicesDirectory')}
              />
            ) : (
              bookings.map((b) => (
                <Card key={b.id} style={styles.bookingCard}>
                  <View style={styles.rowBetween}>
                    <Text style={TYPOGRAPHY.overline}>{b.bookingCode}</Text>
                    <StatusBadge label={b.status} showDot />
                  </View>
                  <Text style={TYPOGRAPHY.h3}>{b.serviceName}</Text>
                  <Text style={TYPOGRAPHY.body}>
                    Patient: {b.patientName} · {b.scheduledDate} at {b.scheduledTime}
                  </Text>
                  {b.prescriptionReference ? (
                    <Text style={[TYPOGRAPHY.caption, { color: COLORS.info }]}>
                      Prescription Ref: {b.prescriptionReference}
                    </Text>
                  ) : null}
                  <Text style={TYPOGRAPHY.caption}>
                    Fee: ₹{b.amount} ({b.paymentStatus})
                  </Text>

                  <View style={styles.btnWrap}>
                    {b.status === 'Requested' ? (
                      <>
                        <PrimaryButton
                          title="Confirm"
                          size="sm"
                          onPress={() => handleBookingAction(b.id, 'confirm')}
                        />
                        <SecondaryButton
                          title="Reject"
                          size="sm"
                          variant="outlineDanger"
                          onPress={() => handleBookingAction(b.id, 'reject')}
                        />
                      </>
                    ) : null}
                    {b.status === 'Confirmed' ? (
                      <PrimaryButton
                        title="Start Service"
                        size="sm"
                        onPress={() => handleBookingAction(b.id, 'start')}
                      />
                    ) : null}
                    {b.status === 'In Progress' ? (
                      <PrimaryButton
                        title="Mark Completed"
                        size="sm"
                        onPress={() => handleBookingAction(b.id, 'complete')}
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
    portalLinks: { flexDirection: 'row', gap: SPACING.sm },
    summaryCard: { gap: SPACING.sm },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    kpiRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
    kpiBox: {
      flex: 1,
      backgroundColor: COLORS.surface,
      padding: SPACING.sm,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      alignItems: 'center',
    },
    bookingCard: { gap: 6 },
    btnWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  })
);
