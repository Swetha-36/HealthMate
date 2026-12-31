import { ecosystemRoute } from '../navigation/ecosystemRoutes';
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
import { Ambulance, Building2, RefreshCw, Server, ShieldCheck, Stethoscope } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { DEMO_DOCTOR_LOGINS } from '../features/medicalSystems/medicalSystemsCatalog';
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
  { key: 'DOCTOR', label: 'Doctor', Icon: Stethoscope },
  { key: 'HOSPITAL_ADMIN', label: 'Hospital', Icon: Building2 },
  { key: 'AMBULANCE_STAFF', label: 'Ambulance', Icon: Ambulance },
  { key: 'ECOSYSTEM', label: 'Providers & Admin', Icon: ShieldCheck },
  { key: 'PATIENT', label: 'Patient', Icon: ShieldCheck },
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
  const [otp, setOtp] = useState('');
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
    const res = await checkBackendHealth(targetUrl);
    setServerHealth({ ...res, checking: false });
  };

  useEffect(() => {
    let active = true;
    const targetUrl = getEffectiveApiBaseUrl();
    checkBackendHealth(targetUrl).then((res) => {
      if (active) setServerHealth({ ...res, checking: false });
    });
    return () => {
      active = false;
    };
  }, []);

  const routeAfterAuth = (userRole, sessionObj) => {
    // The navigator mounts the assigned portal after refreshAll updates the session.
    if (ecosystemRoute(sessionObj?.role)) return;
    if (userRole === 'DOCTOR' || sessionObj?.role === 'doctor') {
      navigation.replace('DoctorDashboard');
    } else if (userRole === 'HOSPITAL_ADMIN' || sessionObj?.role === 'hospital_admin') {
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
        nextSession = await authSessionService.loginWithBackend({ email, password, expectedRole: role, otp });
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
      Alert.alert('Authentication Failed', err.message || 'Could not sign in to backend.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoDoctorSelect = (preset) => {
    setMode('login');
    setEmail(preset.email);
    setPassword('DemoCare@2026');
  };

  const handleLocalPortalEntry = async () => {
    if (role === 'DOCTOR') {
      const matchedPreset =
        DEMO_DOCTOR_LOGINS.find(
          (d) => d.email.toLowerCase() === email.trim().toLowerCase()
        ) || DEMO_DOCTOR_LOGINS[0];
      await authSessionService.setDoctorSession({
        doctorId: matchedPreset.doctorId,
        doctorName: matchedPreset.name,
      });
      await refreshAll();
      navigation.replace('DoctorDashboard');
      return;
    }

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
        subtitle="Clinical, operations and ambulance teams"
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
                  onPress={() => {setRole(item.key); if (item.key === 'ECOSYSTEM') setMode('login');}}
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
                disabled={role === 'ECOSYSTEM'} onPress={() => setMode('register')}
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

            {role === 'DOCTOR' && mode === 'login' ? (
              <View style={styles.demoDocWrap}>
                <Text style={styles.demoDocTitle}>
                  Multi-System Demo Doctors (Prefills DemoCare@2026)
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.demoDocScroll}
                >
                  {DEMO_DOCTOR_LOGINS.map((preset) => {
                    const active = email.trim().toLowerCase() === preset.email.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={preset.doctorId}
                        onPress={() => handleDemoDoctorSelect(preset)}
                        accessibilityRole="button"
                        style={[styles.demoDocChip, active && styles.demoDocChipActive]}
                      >
                        <Text
                          style={[
                            styles.demoDocChipLabel,
                            active && styles.demoDocChipLabelActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                        <Text
                          style={[
                            styles.demoDocChipBadge,
                            active && styles.demoDocChipBadgeActive,
                          ]}
                        >
                          {preset.badge}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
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

            {mode === 'login' && role !== 'PATIENT' && (
              <CustomInput label="Authenticator code" placeholder="6 digits if enrolled" value={otp}
                keyboardType="number-pad" secureTextEntry onChangeText={v => setOtp(v.replace(/\D/g, '').slice(0, 6))} />
            )}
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
          {role !== 'PATIENT' && role !== 'ECOSYSTEM' ? (
            <Card variant="tinted" style={styles.card}>
              <Text style={TYPOGRAPHY.h3}>Local Device Configuration Mode</Text>
              <Text style={styles.localHint}>
                Use local storage management for beds, equipment, or ambulance profile setup when
                the backend server is offline. Live SOS dispatch still requires the backend server.
              </Text>
              <SecondaryButton
                title={
                  role === 'DOCTOR'
                    ? 'Open Local Doctor Dashboard'
                    : role === 'HOSPITAL_ADMIN'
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
  demoDocWrap: {
    gap: 6,
    marginBottom: SPACING.xs,
  },
  demoDocTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  demoDocScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  demoDocChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    gap: 1,
  },
  demoDocChipActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  demoDocChipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  demoDocChipLabelActive: {
    color: COLORS.textOnDark,
  },
  demoDocChipBadge: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.secondaryDark,
  },
  demoDocChipBadgeActive: {
    color: COLORS.tealOnDark,
  },
}));
