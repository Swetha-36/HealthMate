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
import { Building2, ShieldAlert } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  bloodBankService,
} from '../services/bloodBankService';

const AVAILABILITY_OPTIONS = [
  'ConfirmedAvailable',
  'RequiresConfirmation',
  'Unavailable',
];

const REQUEST_STATUS_ACTIONS = [
  'Under Review',
  'Facility Responded',
  'Availability Confirmed',
  'Fulfilled',
];

export default function BloodBankPortalScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { authSession, signOut } = useAppData();
  const remote = isRemoteEnabled();
  const leave = async () => {
    if (!remote) return navigation.goBack();
    await signOut();
  };

  const [tab, setTab] = useState('inventory'); // 'inventory' | 'requests' | 'register'
  const [loading, setLoading] = useState(true);
  const [banks, setBanks] = useState([]);
  const [selectedBankId, setSelectedBankId] = useState('');
  const [requests, setRequests] = useState([]);

  const [bloodGroup, setBloodGroup] = useState('O+');
  const [component, setComponent] = useState('Whole Blood');
  const [units, setUnits] = useState('10');
  const [availabilityStatus, setAvailabilityStatus] = useState('ConfirmedAvailable');
  const [savingInv, setSavingInv] = useState(false);

  const [newName, setNewName] = useState('');
  const [newLicense, setNewLicense] = useState('');
  const [newCity, setNewCity] = useState('Springfield');
  const [newArea, setNewArea] = useState('Downtown');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [registering, setRegistering] = useState(false);

  const loadAll = useCallback(async () => {
    const [bbList, reqList] = await Promise.all([
      bloodBankService.listBloodBanks(),
      bloodBankService.listBloodRequests(),
    ]);
    return { bbList: remote ? bbList.filter(b => b.id === authSession?.bloodBankId) : bbList, reqList };
  }, [remote, authSession?.bloodBankId]);

  useEffect(() => {
    let active = true;
    loadAll()
      .then(({ bbList, reqList }) => {
        if (!active) return;
        setBanks(bbList);
        if (bbList.length > 0) setSelectedBankId((prev) => prev || bbList[0].id);
        setRequests(reqList);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const activeBank = banks.find((b) => b.id === selectedBankId) || banks[0] || null;

  const handlePublishInventory = async () => {
    if (!activeBank) return;
    setSavingInv(true);
    try {
      await bloodBankService.updateInventory(activeBank.id, {
        bloodGroup,
        component,
        unitsAvailable: Number(units || 0),
        availabilityStatus,
      });
      const { bbList } = await loadAll();
      setBanks(bbList);
      Alert.alert(
        'Inventory Published',
        `${bloodGroup} (${component}) updated to ${units} units for ${activeBank.name}.`
      );
    } catch (err) {
      Alert.alert('Verification Required', err?.message || 'Unable to update blood inventory.');
    } finally {
      setSavingInv(false);
    }
  };

  const handleRequestAction = async (requestId, status) => {
    await bloodBankService.updateBloodRequestStatus(requestId, {
      status,
      note: `${activeBank?.name || 'Blood Bank'} marked status: ${status}`,
    });
    const { reqList } = await loadAll();
    setRequests(reqList);
  };

  const handleRegisterBank = async () => {
    if (!newName.trim() || !newLicense.trim() || !newAddress.trim() || !newPhone.trim()) {
      Alert.alert('Missing Fields', 'Organization name, license number, address, and phone are required.');
      return;
    }
    setRegistering(true);
    try {
      const created = await bloodBankService.registerBloodBank({
        name: newName,
        licenseNumber: newLicense,
        city: newCity,
        area: newArea,
        address: newAddress,
        phone: newPhone,
      });
      const { bbList } = await loadAll();
      setBanks(bbList);
      setSelectedBankId(created.id);
      setNewName('');
      setNewLicense('');
      setNewAddress('');
      setNewPhone('');
      setTab('inventory');
      Alert.alert(
        'Registration Submitted',
        'Facility created with Pending status. An Admin Verification Officer must approve the license before inventory publishing is enabled.'
      );
    } catch (err) {
      Alert.alert('Registration Failed', err?.message || 'Unable to register facility.');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="FACILITY PORTAL"
        title="Blood Bank Management"
        subtitle="Licensed inventory updates & patient request triage"
        onBack={leave}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.tabRow}>
          {[
            { id: 'inventory', label: 'Inventory' },
            { id: 'requests', label: `Enquiries (${requests.length})` },
            { id: 'register', label: 'Register Facility' },
          ].map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.tabBtn, tab === item.id && styles.tabBtnActive]}
              onPress={() => setTab(item.id)}
            >
              <Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : tab === 'register' ? (
          <Card>
            <View style={styles.headerRow}>
              <Building2 size={20} color={COLORS.primary} />
              <Text style={TYPOGRAPHY.h2}>Register Hospital Blood Bank</Text>
            </View>
            <CustomInput
              label="Blood Bank / Hospital Name"
              required
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g., Central Metro Blood Bank"
            />
            <CustomInput
              label="Government License Number"
              required
              value={newLicense}
              onChangeText={setNewLicense}
              placeholder="e.g., BB-LIC-2026-901"
            />
            <CustomInput
              label="Street Address"
              required
              value={newAddress}
              onChangeText={setNewAddress}
            />
            <CustomInput label="City" value={newCity} onChangeText={setNewCity} />
            <CustomInput label="Area" value={newArea} onChangeText={setNewArea} />
            <CustomInput
              label="Emergency Desk Phone"
              required
              keyboardType="phone-pad"
              value={newPhone}
              onChangeText={setNewPhone}
            />
            <PrimaryButton
              title="Submit License for Verification"
              loading={registering}
              onPress={handleRegisterBank}
            />
          </Card>
        ) : (
          <>
            <ChipSelector
              label="Active Blood Bank"
              horizontal
              options={banks.map((b) => ({ label: b.name, value: b.id }))}
              selectedValue={selectedBankId}
              onSelect={setSelectedBankId}
            />

            {activeBank ? (
              <Card style={styles.bankSummary}>
                <View style={styles.headerRow}>
                  <Text style={TYPOGRAPHY.h3}>{activeBank.name}</Text>
                  <StatusBadge
                    label={activeBank.verificationStatus}
                    tone={activeBank.verificationStatus === 'Verified' ? 'success' : 'warning'}
                    showDot
                  />
                </View>
                <Text style={TYPOGRAPHY.caption}>
                  License: {activeBank.licenseNumber} · {activeBank.operatingHours}
                </Text>
                {activeBank.verificationStatus !== 'Verified' ? (
                  <View style={styles.warnBox}>
                    <ShieldAlert size={16} color={COLORS.warning} />
                    <Text style={styles.warnText}>
                      Only verified blood banks can publish live inventory. Approve in Admin Dashboard first.
                    </Text>
                  </View>
                ) : null}
              </Card>
            ) : null}

            {tab === 'inventory' ? (
              <Card>
                <Text style={TYPOGRAPHY.h2}>Update Blood Stock</Text>
                <ChipSelector
                  label="Blood Group"
                  horizontal
                  options={BLOOD_GROUPS}
                  selectedValue={bloodGroup}
                  onSelect={setBloodGroup}
                />
                <ChipSelector
                  label="Component"
                  horizontal
                  options={BLOOD_COMPONENTS.filter((c) => c !== 'All')}
                  selectedValue={component}
                  onSelect={setComponent}
                />
                <CustomInput
                  label="Units Available"
                  keyboardType="numeric"
                  value={units}
                  onChangeText={setUnits}
                />
                <ChipSelector
                  label="Verification Status"
                  options={AVAILABILITY_OPTIONS}
                  selectedValue={availabilityStatus}
                  onSelect={setAvailabilityStatus}
                />
                <PrimaryButton
                  title="Publish Timestamped Inventory"
                  loading={savingInv}
                  onPress={handlePublishInventory}
                />
              </Card>
            ) : (
              requests.map((req) => (
                <Card key={req.id} style={styles.reqCard}>
                  <View style={styles.headerRow}>
                    <Text style={TYPOGRAPHY.overline}>
                      {req.requestCode} · {req.urgency}
                    </Text>
                    <StatusBadge label={req.status} showDot />
                  </View>
                  <Text style={TYPOGRAPHY.h3}>
                    {req.bloodGroup} · {req.component} ({req.quantityUnits} units)
                  </Text>
                  <Text style={TYPOGRAPHY.body}>
                    {req.patientName} · {req.hospitalName} ({req.contactPhone})
                  </Text>
                  <View style={styles.actionWrap}>
                    {REQUEST_STATUS_ACTIONS.map((st) => (
                      <SecondaryButton
                        key={st}
                        title={st}
                        size="sm"
                        variant={req.status === st ? 'soft' : 'outline'}
                        onPress={() => handleRequestAction(req.id, st)}
                      />
                    ))}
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
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: 12,
      padding: 4,
    },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
    tabBtnActive: { backgroundColor: COLORS.surface },
    tabText: { ...TYPOGRAPHY.caption, fontWeight: '600' },
    tabTextActive: { color: COLORS.primary },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
      marginBottom: 6,
    },
    bankSummary: { gap: 4 },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.warningBg,
      padding: SPACING.sm,
      borderRadius: 8,
      marginTop: 6,
    },
    warnText: { ...TYPOGRAPHY.caption, color: COLORS.warningText, flex: 1 },
    reqCard: { gap: 6 },
    actionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  })
);
