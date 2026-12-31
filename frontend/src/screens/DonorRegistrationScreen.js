import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { HeartHandshake, ShieldCheck } from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { BLOOD_GROUPS, bloodBankService } from '../services/bloodBankService';

export default function DonorRegistrationScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();

  const [filterGroup, setFilterGroup] = useState('All');
  const [donors, setDonors] = useState([]);

  const [displayName, setDisplayName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [city, setCity] = useState('Springfield');
  const [approximateArea, setApproximateArea] = useState('Midtown');
  const [available, setAvailable] = useState(true);
  const [hideExactAddress, setHideExactAddress] = useState(true);
  const [allowDirectRequests, setAllowDirectRequests] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadDonors = useCallback(async (bg) => {
    return bloodBankService.listDonors({ bloodGroup: bg === 'All' ? '' : bg });
  }, []);

  useEffect(() => {
    let active = true;
    loadDonors(filterGroup).then((list) => {
      if (active) setDonors(list);
    });
    return () => {
      active = false;
    };
  }, [filterGroup, loadDonors]);

  const handleRegister = async () => {
    if (!displayName.trim() || !approximateArea.trim()) {
      Alert.alert('Missing Fields', 'Please enter a display name and approximate area.');
      return;
    }
    setSubmitting(true);
    try {
      await bloodBankService.registerDonor({
        displayName,
        bloodGroup,
        city,
        approximateArea,
        available,
        hideExactAddress,
        allowDirectRequests,
      });
      const list = await loadDonors(filterGroup);
      setDonors(list);
      setDisplayName('');
      Alert.alert(
        'Donor Registered',
        'Your approximate area profile is saved. Exact residential addresses remain private.'
      );
    } catch (err) {
      Alert.alert('Registration Failed', err?.message || 'Unable to register donor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="VOLUNTARY DONOR NETWORK"
        title="Blood Donor Registry"
        subtitle="Privacy-protected donor directory"
        onBack={() => navigation.goBack()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.privacyBanner}>
          <ShieldCheck size={18} color={COLORS.primary} />
          <Text style={styles.privacyText}>
            For online visibility, enable the donor listing in Profile → Privacy and allow requests here. Signed-in patients see only your blood group and city. Blood bank staff confirm eligibility.
          </Text>
        </View>

        <Card>
          <View style={styles.rowHeader}>
            <HeartHandshake size={18} color={COLORS.danger} />
            <Text style={TYPOGRAPHY.h2}>Register as Voluntary Donor</Text>
          </View>
          <CustomInput
            label="Public Display Name / Initials"
            required
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="e.g., Rahul S."
          />
          <ChipSelector
            label="Your Blood Group"
            horizontal
            options={BLOOD_GROUPS}
            selectedValue={bloodGroup}
            onSelect={setBloodGroup}
          />
          <CustomInput label="City" value={city} onChangeText={setCity} />
          <CustomInput
            label="Approximate Neighborhood / Zone Only"
            required
            value={approximateArea}
            onChangeText={setApproximateArea}
            placeholder="e.g., Downtown Zone (Never enter street/door no.)"
          />

          <View style={styles.switchRow}>
            <Text style={TYPOGRAPHY.bodyMedium}>Available to Donate</Text>
            <Switch value={available} onValueChange={setAvailable} />
          </View>
          <View style={styles.switchRow}>
            <Text style={TYPOGRAPHY.bodyMedium}>Hide Exact Address (Recommended)</Text>
            <Switch value={hideExactAddress} onValueChange={setHideExactAddress} />
          </View>
          <View style={styles.switchRow}>
            <Text style={TYPOGRAPHY.bodyMedium}>Allow Verified Hospital Alerts</Text>
            <Switch value={allowDirectRequests} onValueChange={setAllowDirectRequests} />
          </View>

          <PrimaryButton
            title="Save Donor Profile"
            loading={submitting}
            onPress={handleRegister}
            style={{ marginTop: SPACING.sm }}
          />
        </Card>

        <ChipSelector
          label="Filter Available Donors"
          horizontal
          options={['All', ...BLOOD_GROUPS]}
          selectedValue={filterGroup}
          onSelect={setFilterGroup}
        />

        {donors.map((d) => (
          <Card key={d.id} style={styles.donorCard}>
            <View style={styles.rowHeader}>
              <Text style={TYPOGRAPHY.h3}>{d.displayName}</Text>
              <StatusBadge label={d.bloodGroup} tone="danger" />
            </View>
            <Text style={TYPOGRAPHY.body}>
              Zone: {d.approximateArea}, {d.city}
            </Text>
            <View style={styles.rowHeader}>
              <StatusBadge label={d.eligibilityStatus || 'PendingAssessment'} tone="mint" />
              <Text style={TYPOGRAPHY.caption}>{d.donationCount || 0} past donations</Text>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
    privacyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: 12,
      padding: SPACING.md,
    },
    privacyText: { ...TYPOGRAPHY.caption, color: COLORS.primaryDark, flex: 1 },
    rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
    },
    donorCard: { gap: 6 },
  })
);
