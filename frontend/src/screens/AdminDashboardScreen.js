import { useAppData } from '../hooks/useAppData';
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
import { ShieldCheck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import {
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_PERMISSIONS,
  providerAdminService,
} from '../services/providerAdminService';

const ADMIN_ROLES = Object.keys(ADMIN_ROLE_LABELS);

export default function AdminDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { authSession, signOut } = useAppData();
  const remote = isRemoteEnabled();
  const leave = async () => {
    if (!remote) return navigation.goBack();
    await signOut();
  };

  const [adminRole, setAdminRole] = useState(remote ? authSession.role.toUpperCase() : 'SUPER_ADMIN');
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState({
    permissions: ['overview'],
    overview: {},
    verifications: null,
    transactions: [],
    complaints: [],
    announcements: [],
  });

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [sendingAnn, setSendingAnn] = useState(false);

  const loadAdmin = useCallback(async (role) => {
    return providerAdminService.getAdminDashboard({ adminRole: role });
  }, []);

  useEffect(() => {
    let active = true;
    loadAdmin(adminRole)
      .then((res) => {
        if (!active) return;
        setDashboard(res);
        const allowed = res.permissions || ['overview'];
        setActiveTab((prev) => (allowed.includes(prev) ? prev : 'overview'));
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adminRole, loadAdmin]);

  const handleVerify = async (entityType, entityId, verificationStatus) => {
    await providerAdminService.verifyEntity(entityType, entityId, verificationStatus);
    const next = await loadAdmin(adminRole);
    setDashboard(next);
  };

  const handleSendAnnouncement = async () => {
    if (!annTitle.trim() || !annBody.trim()) {
      Alert.alert('Missing Fields', 'Announcement title and message are required.');
      return;
    }
    setSendingAnn(true);
    try {
      await providerAdminService.sendAnnouncement({
        title: annTitle,
        body: annBody,
        targetAudience: 'ALL',
      });
      const next = await loadAdmin(adminRole);
      setDashboard(next);
      setAnnTitle('');
      setAnnBody('');
      Alert.alert('Announcement Sent', 'Users will see this broadcast in Notifications.');
    } catch (err) {
      Alert.alert('Error', err?.message || 'Unable to send announcement.');
    } finally {
      setSendingAnn(false);
    }
  };

  const perms = ADMIN_ROLE_PERMISSIONS[adminRole] || ['overview'];
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'verifications', label: 'Verifications' },
    { id: 'payments', label: 'Finance' },
    { id: 'complaints', label: 'Support' },
    { id: 'announcements', label: 'Broadcast' },
  ].filter((t) => perms.includes(t.id) || t.id === 'overview');

  const ov = dashboard.overview || {};
  const kpiItems = [
    { label: 'Total Users', value: ov.totalUsers ?? 0 },
    { label: 'Doctors', value: ov.registeredDoctors ?? 0 },
    { label: 'Hospitals', value: ov.registeredHospitals ?? 0 },
    { label: 'Blood Banks', value: ov.registeredBloodBanks ?? 0 },
    { label: 'Donors', value: ov.registeredDonors ?? 0 },
    { label: 'Caretakers', value: ov.registeredCaretakers ?? 0 },
    { label: 'Nurses', value: ov.registeredNurses ?? 0 },
    { label: 'Ambulances', value: ov.registeredAmbulances ?? 0 },
    { label: 'Total Bookings', value: ov.totalBookings ?? 0 },
    { label: 'Pending Bookings', value: ov.pendingBookings ?? 0 },
    { label: 'Blood Requests', value: ov.bloodRequests ?? 0 },
    { label: 'Revenue (₹)', value: ov.totalRevenue ?? 0 },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="PLATFORM GOVERNANCE"
        title="Admin Control Center"
        subtitle="Role-based operational, verification & analytics console"
        onBack={leave}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.privacyCard}>
          <ShieldCheck size={16} color={COLORS.primary} />
          <Text style={styles.privacyText}>
            DPDP Privacy Control: Clinical documents & patient diagnoses remain masked from admin panels. Tabs adapt strictly to active Admin RBAC role.
          </Text>
        </View>

        {!remote && <ChipSelector
          label="Active Admin Role (RBAC)"
          horizontal
          options={ADMIN_ROLES.map((r) => ({ label: ADMIN_ROLE_LABELS[r], value: r }))}
          selectedValue={adminRole}
          onSelect={setAdminRole}
        />}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll}>
          <View style={styles.tabRow}>
            {tabs.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tabBtn, activeTab === t.id && styles.tabBtnActive]}
                onPress={() => setActiveTab(t.id)}
              >
                <Text style={[styles.tabText, activeTab === t.id && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : activeTab === 'overview' ? (
          <View style={styles.kpiGrid}>
            {kpiItems.map((k) => (
              <Card key={k.label} style={styles.kpiTile} padding={SPACING.md}>
                <Text style={TYPOGRAPHY.caption}>{k.label}</Text>
                <Text style={TYPOGRAPHY.h1}>{k.value}</Text>
              </Card>
            ))}
          </View>
        ) : activeTab === 'verifications' ? (
          <View style={{ gap: SPACING.md }}>
            <Text style={TYPOGRAPHY.h3}>Blood Bank Licenses</Text>
            {(dashboard.verifications?.bloodBanks || []).map((bb) => (
              <Card key={bb.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={TYPOGRAPHY.h3}>{bb.name}</Text>
                  <StatusBadge
                    label={bb.verificationStatus}
                    tone={bb.verificationStatus === 'Verified' ? 'success' : 'warning'}
                    showDot
                  />
                </View>
                <Text style={TYPOGRAPHY.caption}>License: {bb.licenseNumber}</Text>
                <View style={styles.actionRow}>
                  <PrimaryButton
                    title="Approve"
                    size="sm"
                    onPress={() => handleVerify('blood_bank', bb.id, 'Verified')}
                  />
                  <SecondaryButton
                    title="Reject"
                    size="sm"
                    variant="outlineDanger"
                    onPress={() => handleVerify('blood_bank', bb.id, 'Rejected')}
                  />
                </View>
              </Card>
            ))}

            <Text style={TYPOGRAPHY.h3}>Caretaker Background Checks</Text>
            {(dashboard.verifications?.caretakers || []).map((ct) => (
              <Card key={ct.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={TYPOGRAPHY.h3}>{ct.fullName}</Text>
                  <StatusBadge
                    label={ct.verificationStatus}
                    tone={ct.verificationStatus === 'Verified' ? 'success' : 'warning'}
                    showDot
                  />
                </View>
                <Text style={TYPOGRAPHY.caption}>
                  {ct.qualifications} · {ct.serviceArea}
                </Text>
                <View style={styles.actionRow}>
                  <PrimaryButton
                    title="Approve"
                    size="sm"
                    onPress={() => handleVerify('caretaker', ct.id, 'Verified')}
                  />
                  <SecondaryButton
                    title="Suspend"
                    size="sm"
                    variant="outlineDanger"
                    onPress={() => handleVerify('caretaker', ct.id, 'Rejected')}
                  />
                </View>
              </Card>
            ))}

            <Text style={TYPOGRAPHY.h3}>Healthcare Service Providers</Text>
            {(dashboard.verifications?.providers || []).map((p) => (
              <Card key={p.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={TYPOGRAPHY.h3}>{p.displayName}</Text>
                  <StatusBadge
                    label={p.verificationStatus}
                    tone={p.verificationStatus === 'Verified' ? 'success' : 'warning'}
                    showDot
                  />
                </View>
                <Text style={TYPOGRAPHY.caption}>
                  {p.organizationName} · License: {p.licenseNumber}
                </Text>
                <View style={styles.actionRow}>
                  <PrimaryButton
                    title="Verify Provider"
                    size="sm"
                    onPress={() => handleVerify('provider', p.id, 'Verified')}
                  />
                </View>
              </Card>
            ))}
          </View>
        ) : activeTab === 'payments' ? (
          <Card style={styles.itemCard}>
            <Text style={TYPOGRAPHY.h2}>Revenue & Transactions</Text>
            <Text style={TYPOGRAPHY.h1}>₹{ov.totalRevenue ?? 0}</Text>
            <Text style={TYPOGRAPHY.caption}>
              Transactions recorded: {(dashboard.transactions || []).length}. Production payment settlements require gateway credentials (Razorpay / Stripe) in environment config.
            </Text>
          </Card>
        ) : activeTab === 'complaints' ? (
          <View style={{ gap: SPACING.md }}>
            {(dashboard.complaints || []).map((c) => (
              <Card key={c.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={TYPOGRAPHY.h3}>{c.subject}</Text>
                  <StatusBadge label={c.status || 'Open'} showDot />
                </View>
                <Text style={TYPOGRAPHY.body}>{c.description}</Text>
                {c.resolutionNotes ? (
                  <Text style={TYPOGRAPHY.caption}>Resolution: {c.resolutionNotes}</Text>
                ) : null}
              </Card>
            ))}
          </View>
        ) : (
          <View style={{ gap: SPACING.md }}>
            <Card>
              <Text style={TYPOGRAPHY.h2}>Broadcast Service Announcement</Text>
              <CustomInput
                label="Title"
                required
                value={annTitle}
                onChangeText={setAnnTitle}
                placeholder="e.g., Monsoon Dengue Platelet Drive"
              />
              <CustomInput
                label="Message"
                required
                value={annBody}
                onChangeText={setAnnBody}
                placeholder="Notice displayed in patient & provider feeds..."
                multiline
              />
              <PrimaryButton
                title="Publish Announcement"
                loading={sendingAnn}
                onPress={handleSendAnnouncement}
              />
            </Card>

            {(dashboard.announcements || []).map((a) => (
              <Card key={a.id} style={styles.itemCard}>
                <Text style={TYPOGRAPHY.h3}>{a.title}</Text>
                <Text style={TYPOGRAPHY.body}>{a.body}</Text>
              </Card>
            ))}
          </View>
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
    privacyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
      borderRadius: 12,
    },
    privacyText: { ...TYPOGRAPHY.caption, color: COLORS.primaryDark, flex: 1 },
    tabScroll: { marginBottom: 4 },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: 12,
      padding: 4,
      gap: 4,
    },
    tabBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
    tabBtnActive: { backgroundColor: COLORS.surface },
    tabText: { ...TYPOGRAPHY.caption, fontWeight: '600' },
    tabTextActive: { color: COLORS.primary },
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    kpiTile: { width: '48%', gap: 4 },
    itemCard: { gap: 6 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  })
);
