import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { DEMO_CREDENTIALS } from '../../constants/demoData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Button from '../../components/common/Button';
import InputField from '../../components/common/InputField';
import Card from '../../components/common/Card';
import GoogleAuthButton from '../../components/onboarding/GoogleAuthButton';
import {
  DATA_SOURCE_MODE,
  checkBackendHealth,
  getEffectiveApiBaseUrl,
  isRemoteEnabled,
} from '../../services/apiClient';
import { validateLogin } from '../../utils/onboardingValidation';
import { useAppData } from '../../hooks/useAppData';

function getServerLabel() {
  return getEffectiveApiBaseUrl().replace(/^https?:\/\//i, '').replace(/\/api\/v1\/?$/i, '');
}

export default function LoginScreen({ navigation }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { signIn, signInDemo, enterOfflineDemo } = useAppData();
  const remoteConfigured = DATA_SOURCE_MODE === 'REMOTE';
  const passwordInputRef = useRef(null);

  const [email, setEmail] = useState(isRemoteEnabled() ? '' : DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(isRemoteEnabled() ? '' : DEMO_CREDENTIALS.password);
  const [demoFillActive, setDemoFillActive] = useState(!isRemoteEnabled());
  const [demoHint, setDemoHint] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [serverState, setServerState] = useState(
    remoteConfigured ? 'checking' : 'local'
  ); // 'checking' | 'connected' | 'offline' | 'local'

  const probeServer = useCallback(async () => {
    if (!remoteConfigured) {
      setServerState('local');
      return;
    }
    setServerState('checking');
    const health = await checkBackendHealth();
    setServerState(health.reachable ? 'connected' : 'offline');
  }, [remoteConfigured]);

  useEffect(() => {
    let active = true;
    if (!remoteConfigured) {
      return undefined;
    }
    checkBackendHealth().then((health) => {
      if (active) setServerState(health.reachable ? 'connected' : 'offline');
    });
    return () => {
      active = false;
    };
  }, [remoteConfigured]);

  const navigateForRole = (role) => {
    if (role && role !== 'patient') {
      setErrors({
        submit:
          'Patient sign-in accepts patient accounts only. Use Staff Portal for doctor, hospital, or ambulance accounts.',
      });
      return;
    }
    navigation.reset({
      index: 0,
      routes: [{ name: 'MainTabs' }],
    });
  };

  const handleFillDemoCredentials = () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setDemoFillActive(true);
    setErrors({});
    setDemoHint('Filled! Press Login (or 1-Tap Demo Login below) to enter.');
  };

  const onLogin = async () => {
    if (submitting || demoLoading) return;
    const result = validateLogin({ email, password });
    setErrors(result.errors);
    if (!result.isValid) return;

    const isPublicDemoPair =
      email.trim().toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase() &&
      password.trim() === DEMO_CREDENTIALS.password;

    setSubmitting(true);
    try {
      if (isRemoteEnabled() && (demoFillActive || isPublicDemoPair)) {
        const account = await signInDemo();
        setSubmitting(false);
        navigateForRole(account.role);
        return;
      }

      const account = await signIn({ email, password, rememberMe: true });
      setSubmitting(false);
      if (isRemoteEnabled()) {
        navigateForRole(account.role);
        return;
      }
      if (email.trim().toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase()) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      } else {
        navigation.navigate('PatientDetails', { fullName: '' });
      }
    } catch (err) {
      setSubmitting(false);
      const message = err?.message || 'Unable to sign in.';
      if (err?.isNetworkError || err?.statusCode >= 500 || err?.statusCode === 429) {
        if (err?.isNetworkError) setServerState('offline');
        setErrors({ submit: message });
      } else {
        setErrors({ password: message });
      }
    }
  };

  const onQuickDemoLogin = async () => {
    if (submitting || demoLoading) return;
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setDemoFillActive(true);
    setErrors({});
    setDemoLoading(true);
    try {
      if (isRemoteEnabled() && serverState !== 'offline') {
        const account = await signInDemo();
        navigateForRole(account.role);
      } else {
        await enterOfflineDemo();
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      }
    } catch (err) {
      if (err?.statusCode === 403) {
        setErrors({
          submit:
            'Demo login is only available from localhost. Create or sign in with a patient account on the connected server, or start Expo in LOCAL mode for offline demo.',
        });
      } else if (err?.isNetworkError || err?.statusCode === 404) {
        setServerState('offline');
        try {
          await enterOfflineDemo();
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs' }],
          });
          return;
        } catch (fallbackErr) {
          setErrors({ submit: fallbackErr?.message || 'Unable to open offline demo.' });
        }
      } else {
        setErrors({ submit: err?.message || 'Unable to open demo.' });
      }
    } finally {
      setDemoLoading(false);
    }
  };

  const statusPill =
    serverState === 'connected'
      ? {
          bg: COLORS.primarySoft,
          border: COLORS.mintBorder,
          color: COLORS.primary,
          label: `Server connected (${getServerLabel()})`,
          Icon: Wifi,
        }
      : serverState === 'offline'
        ? {
            bg: COLORS.warningBg,
            border: COLORS.warningBorder,
            color: COLORS.warningText,
            label: `Server offline (${getServerLabel()}) — Offline Demo ready`,
            Icon: WifiOff,
          }
        : serverState === 'checking'
          ? {
              bg: COLORS.surface,
              border: COLORS.border,
              color: COLORS.textSecondary,
              label: `Checking server (${getServerLabel()})...`,
              Icon: RefreshCw,
            }
          : null;

  const isOfflineDemo = remoteConfigured && serverState === 'offline';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.mark}>
            <Text style={styles.markText}>H</Text>
          </View>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>
            Sign in with your account or tap Fill Demo Credentials for instant access.
          </Text>

          {statusPill ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={probeServer}
              disabled={serverState === 'checking'}
              accessibilityRole="button"
              accessibilityLabel={`${statusPill.label}. Tap to recheck server connection.`}
              style={[
                styles.statusPill,
                { backgroundColor: statusPill.bg, borderColor: statusPill.border },
              ]}
            >
              <statusPill.Icon size={14} color={statusPill.color} />
              <Text style={[styles.statusPillText, { color: statusPill.color }]} numberOfLines={2}>
                {statusPill.label}
              </Text>
              {serverState !== 'checking' ? (
                <RefreshCw size={12} color={statusPill.color} />
              ) : null}
            </TouchableOpacity>
          ) : null}

          {/* Demo Patient Credentials Card */}
          <View style={styles.demoCard}>
            <View style={styles.demoHeader}>
              <KeyRound size={15} color={COLORS.primary} />
              <Text style={styles.demoTitle}>Demo Patient Credentials</Text>
            </View>
            <View style={styles.credRow}>
              <Text style={styles.credLabel}>Email</Text>
              <Text style={styles.credValue} selectable>
                {DEMO_CREDENTIALS.email}
              </Text>
            </View>
            <View style={styles.credRow}>
              <Text style={styles.credLabel}>Password</Text>
              <Text style={styles.credValue} selectable>
                {DEMO_CREDENTIALS.password}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleFillDemoCredentials}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Fill demo patient credentials automatically"
              style={[styles.fillChip, demoFillActive && styles.fillChipActive]}
            >
              {demoFillActive ? (
                <CheckCircle2 size={16} color={COLORS.textInverse} />
              ) : (
                <Sparkles size={16} color={COLORS.textInverse} />
              )}
              <Text style={styles.fillChipText}>
                {demoFillActive ? 'Demo Credentials Filled' : 'Fill Demo Credentials'}
              </Text>
            </TouchableOpacity>
            {demoHint ? (
              <Text style={styles.demoHintText}>{demoHint}</Text>
            ) : null}
          </View>

          <Card>
            <InputField
              label="Email address"
              required
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setDemoFillActive(false);
                setDemoHint('');
                setErrors((current) => ({ ...current, email: undefined, submit: undefined }));
              }}
              placeholder="name@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              error={errors.email}
              leftElement={<Mail size={18} color={COLORS.textMuted} />}
            />
            <InputField
              inputRef={passwordInputRef}
              label="Password"
              required
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setDemoFillActive(false);
                setDemoHint('');
                setErrors((current) => ({ ...current, password: undefined, submit: undefined }));
              }}
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={onLogin}
              error={errors.password}
              leftElement={<Lock size={18} color={COLORS.textMuted} />}
              rightElement={
                <TouchableOpacity
                  onPress={() => setShowPassword((current) => !current)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={COLORS.textMuted} />
                  ) : (
                    <Eye size={20} color={COLORS.textMuted} />
                  )}
                </TouchableOpacity>
              }
            />
            <TouchableOpacity
              onPress={() => navigation.navigate('ForgotPassword')}
              accessibilityRole="button"
              style={styles.forgot}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
            {errors.submit ? <Text style={styles.submitErrorText}>{errors.submit}</Text> : null}
            <Button title="Login" onPress={onLogin} loading={submitting} disabled={demoLoading} />
            <Button
              title={isOfflineDemo ? 'Open Offline Demo Dashboard' : '1-Tap Demo Login'}
              variant="soft"
              onPress={onQuickDemoLogin}
              loading={demoLoading}
              disabled={submitting}
              icon={<Sparkles size={16} color={COLORS.primary} />}
              style={styles.demoBtn}
            />
          </Card>

          <View style={styles.divider}>
            <View style={styles.line} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.line} />
          </View>

          <GoogleAuthButton />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>New to HealthMate?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('SignUp')}
              accessibilityRole="button"
            >
              <Text style={styles.switchAction}>Create Account</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.switchRow, { marginTop: 10 }]}>
            <Text style={styles.switchLabel}>Doctor, provider, admin or ambulance staff?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('StaffPortalAuth')}
              accessibilityRole="button"
            >
              <Text style={styles.switchAction}>Staff Portal</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  markText: {
    color: COLORS.textInverse,
    fontSize: 21,
    fontWeight: '800',
  },
  title: {
    ...TYPOGRAPHY.h1,
    fontSize: 24,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  statusPillText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  demoCard: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  demoTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  credRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
  },
  credLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  credValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  fillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 44,
    borderRadius: RADIUS.md,
    marginTop: SPACING.sm + 2,
    gap: 7,
  },
  fillChipActive: {
    backgroundColor: COLORS.navyPrimary,
  },
  fillChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  demoHintText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    textAlign: 'center',
    marginTop: 6,
  },
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -SPACING.sm,
    marginBottom: SPACING.lg,
  },
  forgotText: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: 14,
  },
  submitErrorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '500',
    marginBottom: SPACING.md,
  },
  demoBtn: {
    marginTop: SPACING.sm,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.xl,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    ...TYPOGRAPHY.caption,
    marginHorizontal: SPACING.md,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.xl,
    gap: 6,
  },
  switchLabel: {
    ...TYPOGRAPHY.body,
  },
  switchAction: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 14,
  },
}));
