import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ambulance, Building2, RefreshCw, Server, ShieldCheck } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  checkBackendHealth,
  getEffectiveApiBaseUrl,
  setRuntimeBackendConfig,
} from '../services/apiClient';
import { authSessionService } from '../services/authSessionService';
import { AMBULANCE_CATEGORIES } from '../services/ambulanceService';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';

const PORTAL_ROLES = [
  { key: 'HOSPITAL_ADMIN', label: 'Hospital Admin', Icon: Building2 },
  { key: 'AMBULANCE_STAFF', label: 'Ambulance Crew', Icon: Ambulance },
  { key: 'PATIENT', label: 'Patient Sync', Icon: ShieldCheck },
];

export default function StaffPortalAuthScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { hospitals, refreshAll } = useAppData();

  const [role, setRole] = useState(route?.params?.defaultRole || 'HOSPITAL_ADMIN');
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [apiUrl, setApiUrl] = useState(getEffectiveApiBaseUrl());
  const [serverHealth, setServerHealth] = useState({ reachable: false, checking: true });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  // Registration specific fields
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [city, setCity] = useState('Springfield');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [ambCategory, setAmbCategory] = useState(AMBULANCE_CATEGORIES[0]);

  const [submitting, setSubmitting] = useState(false);

  const checkServer = async (targetUrl = apiUrl) => {
    setServerHealth({ reachable: false, checking: true });
    setRuntimeBackendConfig({ baseUrl: targetUrl });
    const res = await checkBackendHealth(targetUrl);
    setServerHealth({ ...res, checking: false });
  };

  useEffect(() => {
    let active = true;
    const targetUrl = getEffectiveApiBaseUrl();
    setRuntimeBackendConfig({ baseUrl: targetUrl });
    checkBackendHealth(targetUrl).then((res) => {
      if (active) setServerHealth({ ...res, checking: false });
    });
    return () => {
      active = false;
    };
  }, []);

  const routeAfterAuth = (userRole, sessionObj) => {
    if (userRole === 'HOSPITAL_ADMIN' || sessionObj?.role === 'hospital_admin') {
      navigation.replace('HospitalDashboard');
    } else if (userRole === 'AMBULANCE_STAFF' || sessionObj?.role === 'ambulance_staff') {
      navigation.replace('AmbulanceDashboard');
    } else {
      navigation.goBack();
    }
  };

  const handleBackendSubmit = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Required Fields', 'Please enter both email and password.');
      return;
    }
    setSubmitting(true);
    try {
      setRuntimeBackendConfig({ baseUrl: apiUrl, enabled: true });
      let nextSession;
      if (mode === 'login') {
        nextSession = await authSessionService.loginWithBackend({ email, password });
      } else {
        if (!fullName.trim()) {
          Alert.alert('Required Fields', 'Please enter your full name.');
          setSubmitting(false);
          return;
        }
        nextSession = await authSessionService.registerWithBackend({
          email,
          password,
          fullName,
          phone,
          role,
          hospitalName,
          hospitalAddress,
          city,
          vehicleNumber,
          category: ambCategory,
        });
      }
      await refreshAll();
      routeAfterAuth(role, nextSession);
    } catch (err) {
      setRuntimeBackendConfig({ enabled: false });
      Alert.alert('Authentication Failed', err.message || 'Could not sign in to backend.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocalPortalEntry = async () => {
    if (role === 'HOSPITAL_ADMIN') {
      const targetHospital = hospitals?.[0];
      if (!targetHospital) {
        Alert.alert('No Hospital Found', 'No seeded hospital available locally.');
        return;
      }
      await authSessionService.setHospitalAdminSession({
        hospitalId: targetHospital.id,
        hospitalName: targetHospital.name,
        displayName: `${targetHospital.name} (Local Admin)`,
      });
      await refreshAll();
      navigation.replace('HospitalDashboard');
      return;
    }

    if (role === 'AMBULANCE_STAFF') {
      await authSessionService.setAmbulanceSession({
        ambulanceId: 'amb_local_1',
        vehicleNumber: vehicleNumber || 'MC-LOCAL-01',
        displayName: fullName.trim() || 'Local EMT Crew',
      });
      await refreshAll();
      navigation.replace('AmbulanceDashboard');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Role-Based Access Control"
        title="Staff & Backend Portal"
        subtitle="Hospital Admin, Ambulance Crew & SOS Sync"
        onBack={() => navigation.goBack()}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Role Switcher */}
          <View style={styles.roleGrid}>
            {PORTAL_ROLES.map((item) => {
              const active = role === item.key;
              const IconComp = item.Icon;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => setRole(item.key)}
                  style={[styles.roleChip, active && styles.roleChipActive]}
                >
                  <IconComp
                    size={16}
                    color={active ? COLORS.textInverse : COLORS.primary}
                  />
                  <Text style={[styles.roleText, active && styles.roleTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Backend Server Status Card */}
          <Card style={styles.card}>
            <View style={styles.serverTop}>
              <View style={styles.serverTitleRow}>
                <Server size={16} color={COLORS.primary} />
                <Text style={TYPOGRAPHY.h3}>Backend Dispatch API</Text>
              </View>
              <StatusBadge
                label={
                  serverHealth.checking
                    ? 'Checking'
                    : serverHealth.reachable
                      ? 'Online'
                      : 'Offline'
                }
                tone={serverHealth.reachable ? 'success' : 'warning'}
                showDot
              />
            </View>

            <CustomInput
              label="API Base URL"
              value={apiUrl}
              onChangeText={setApiUrl}
              autoCapitalize="none"
              placeholder="http://localhost:4000/api/v1"
              style={{ marginBottom: SPACING.sm }}
            />

            <SecondaryButton
              title="Test Backend Connection"
              size="sm"
              icon={<RefreshCw size={14} color={COLORS.primary} />}
              onPress={() => checkServer(apiUrl)}
            />
          </Card>

          {/* Login / Register Card */}
          <Card style={styles.card}>
            <View style={styles.modeRow}>
              <TouchableOpacity
                onPress={() => setMode('login')}
                style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              >
                <Text style={[styles.modeText, mode === 'login' && styles.modeTextActive]}>
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setMode('register')}
                style={[styles.modeTab, mode === 'register' && styles.modeTabActive]}
              >
                <Text style={[styles.modeText, mode === 'register' && styles.modeTextActive]}>
                  Register Account
                </Text>
              </TouchableOpacity>
            </View>

            {mode === 'register' ? (
              <>
                <CustomInput
                  label="Full Name"
                  required
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Dr. Rachel Sterling"
                />
                <CustomInput
                  label="Contact Phone"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+1 (555) 401-2200"
                />
              </>
            ) : null}

            <CustomInput
              label="Email Address"
              required
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="staff@hospital.org"
            />

            <CustomInput
              label="Password"
              required
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Minimum 6 characters"
            />

            {mode === 'register' && role === 'HOSPITAL_ADMIN' ? (
              <>
                <CustomInput
                  label="Hospital Name"
                  value={hospitalName}
                  onChangeText={setHospitalName}
                  placeholder="e.g. St. Jude Medical Center"
                />
                <CustomInput
                  label="Hospital Address"
                  value={hospitalAddress}
                  onChangeText={setHospitalAddress}
                  placeholder="Street address"
                />
                <CustomInput
                  label="City"
                  value={city}
                  onChangeText={setCity}
                  placeholder="Springfield"
                />
              </>
            ) : null}

            {mode === 'register' && role === 'AMBULANCE_STAFF' ? (
              <>
                <CustomInput
                  label="Vehicle Registration Number"
                  value={vehicleNumber}
                  onChangeText={setVehicleNumber}
                  autoCapitalize="characters"
                  placeholder="e.g. MC-AMB-101"
                />
                <ChipSelector
                  label="Ambulance Category"
                  options={AMBULANCE_CATEGORIES}
                  value={ambCategory}
                  onChange={setAmbCategory}
                />
              </>
            ) : null}

            <PrimaryButton
              title={mode === 'login' ? 'Sign In to Backend' : 'Register & Sign In'}
              loading={submitting}
              onPress={handleBackendSubmit}
            />
          </Card>

          {/* Local Mode Portal Access (without pretending backend sync works) */}
          {role !== 'PATIENT' ? (
            <Card variant="tinted" style={styles.card}>
              <Text style={TYPOGRAPHY.h3}>Local Device Configuration Mode</Text>
              <Text style={styles.localHint}>
                Use local storage management for beds, equipment, or ambulance profile setup when
                the backend server is offline. Live SOS dispatch still requires the backend server.
              </Text>
              <SecondaryButton
                title={
                  role === 'HOSPITAL_ADMIN'
                    ? 'Open Local Hospital Management'
                    : 'Open Local Ambulance Setup'
                }
                size="sm"
                onPress={handleLocalPortalEntry}
              />
            </Card>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  roleGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  roleChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  roleChipActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  roleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  roleTextActive: {
    color: COLORS.textInverse,
  },
  card: {
    marginBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  serverTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  serverTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.sm,
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.primaryFill,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeTextActive: {
    color: COLORS.textInverse,
  },
  localHint: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
}));
