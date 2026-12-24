import React, { useEffect, useRef, useState } from 'react';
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
import { Eye, EyeOff, KeyRound, Lock, Mail, Sparkles } from 'lucide-react-native';
import { DEMO_CREDENTIALS } from '../../constants/demoData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Button from '../../components/common/Button';
import InputField from '../../components/common/InputField';
import Card from '../../components/common/Card';
import GoogleAuthButton from '../../components/onboarding/GoogleAuthButton';
import { isRemoteEnabled } from '../../services/apiClient';
import { validateLogin } from '../../utils/onboardingValidation';
import { useAppData } from '../../hooks/useAppData';

export default function LoginScreen({ navigation }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { signIn } = useAppData();
  // Pre-filled with demo credentials so user does not have to re-type every launch
  const [email, setEmail] = useState(isRemoteEnabled() ? '' : DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(isRemoteEnabled() ? '' : DEMO_CREDENTIALS.password);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const submitTimer = useRef(null);

  useEffect(() => () => clearTimeout(submitTimer.current), []);

  const onLogin = async () => {
    const result = validateLogin({ email, password });
    setErrors(result.errors);
    if (!result.isValid) return;

    setSubmitting(true);
    try {
      const account = await signIn({ email, password, rememberMe: true });
      if (isRemoteEnabled()) {
        const routes = { patient: 'MainTabs', doctor: 'DoctorDashboard', hospital_admin: 'HospitalDashboard', ambulance_staff: 'AmbulanceDashboard' };
        setSubmitting(false);
        navigation.reset({ index: 0, routes: [{ name: routes[account.role] }] });
        return;
      }
    } catch (err) {
      setSubmitting(false);
      setErrors({ password: err.message });
      return;
    }

    submitTimer.current = setTimeout(() => {
      setSubmitting(false);
      // If using saved demo account, go straight to the pre-seeded dashboard
      if (email.trim().toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase()) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      } else {
        navigation.navigate('PatientDetails', { fullName: '' });
      }
    }, 250);
  };

  const onQuickDemoLogin = async () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setErrors({});
    setSubmitting(true);
    try {
      await signIn({
        email: DEMO_CREDENTIALS.email,
        password: DEMO_CREDENTIALS.password,
        rememberMe: true,
      });
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    } finally {
      setSubmitting(false);
    }
  };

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
            <Text style={styles.markText}>M</Text>
          </View>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>
            {isRemoteEnabled() ? 'Sign in with your assigned account.' : 'Demo credentials are pre-filled so you can sign in immediately without re-typing.'}
          </Text>

          {/* Demo Credentials Banner */}
          {!isRemoteEnabled() && <View style={styles.demoCard}>
            <View style={styles.demoHeader}>
              <KeyRound size={15} color={COLORS.primary} />
              <Text style={styles.demoTitle}>Demo Patient Credentials</Text>
            </View>
            <Text style={styles.demoText}>Email: {DEMO_CREDENTIALS.email}</Text>
            <Text style={styles.demoText}>Password: {DEMO_CREDENTIALS.password}</Text>
            <TouchableOpacity
              onPress={() => {
                setEmail(DEMO_CREDENTIALS.email);
                setPassword(DEMO_CREDENTIALS.password);
                setErrors({});
              }}
              style={styles.fillChip}
            >
              <Sparkles size={13} color={COLORS.primary} />
              <Text style={styles.fillChipText}>Fill Demo Credentials</Text>
            </TouchableOpacity>
          </View>}

          <Card>
            <InputField
              label="Email address"
              required
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setErrors((current) => ({ ...current, email: undefined }));
              }}
              placeholder="name@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
              leftElement={<Mail size={18} color={COLORS.textMuted} />}
            />
            <InputField
              label="Password"
              required
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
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
            <Button title="Login" onPress={onLogin} loading={submitting} />
            {!isRemoteEnabled() && <Button
              title="1-Tap Demo Dashboard"
              variant="soft"
              onPress={onQuickDemoLogin}
              icon={<Sparkles size={16} color={COLORS.primary} />}
              style={styles.demoBtn}
            />}
          </Card>

          <View style={styles.divider}>
            <View style={styles.line} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.line} />
          </View>

          <GoogleAuthButton />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>New to MediConnect?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('SignUp')}
              accessibilityRole="button"
            >
              <Text style={styles.switchAction}>Create Account</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.switchRow, { marginTop: 10 }]}>
            <Text style={styles.switchLabel}>Hospital Admin or Ambulance Staff?</Text>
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
    padding: SPACING.xxl,
    paddingBottom: SPACING.xxxl,
  },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  markText: {
    color: COLORS.textInverse,
    fontSize: 24,
    fontWeight: '800',
  },
  title: {
    ...TYPOGRAPHY.h1,
    fontSize: 24,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.lg,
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
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  demoText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  fillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    marginTop: SPACING.sm,
    gap: 5,
  },
  fillChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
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
