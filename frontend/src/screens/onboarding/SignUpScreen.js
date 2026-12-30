import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, Sparkles, User } from 'lucide-react-native';
import { DEMO_CREDENTIALS } from '../../constants/demoData';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { isRemoteEnabled } from '../../services/apiClient';
import { authSessionService } from '../../services/authSessionService';
import { useAppData } from '../../hooks/useAppData';
import Button from '../../components/common/Button';
import InputField from '../../components/common/InputField';
import Card from '../../components/common/Card';
import GoogleAuthButton from '../../components/onboarding/GoogleAuthButton';
import { validateSignUp } from '../../utils/onboardingValidation';

function PasswordToggle({ visible, onPress }) {
  const { COLORS } = useAppTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      {visible ? (
        <EyeOff size={20} color={COLORS.textMuted} />
      ) : (
        <Eye size={20} color={COLORS.textMuted} />
      )}
    </TouchableOpacity>
  );
}

export default function SignUpScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { refreshAll } = useAppData();
  const remoteMode = isRemoteEnabled();
  const [fullName, setFullName] = useState(remoteMode ? '' : DEMO_CREDENTIALS.patientName);
  const [email, setEmail] = useState(remoteMode ? '' : DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(remoteMode ? '' : DEMO_CREDENTIALS.password);
  const [confirmPassword, setConfirmPassword] = useState(remoteMode ? '' : DEMO_CREDENTIALS.password);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(!remoteMode);
  const [termsOpen, setTermsOpen] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const submitTimer = useRef(null);

  useEffect(() => () => clearTimeout(submitTimer.current), []);

  const clearError = (key) => {
    setErrors((current) => ({ ...current, [key]: undefined, submit: undefined }));
  };

  const onCreate = async () => {
    const result = validateSignUp({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });
    setErrors(result.errors);
    if (!result.isValid) return;

    setSubmitting(true);
    if (isRemoteEnabled()) {
      try {
        await authSessionService.registerWithBackend({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role: 'PATIENT',
        });
        await refreshAll();
        setSubmitting(false);
        navigation.navigate('PatientDetails', { fullName: fullName.trim(), email: email.trim() });
      } catch (err) {
        setSubmitting(false);
        const message = err?.message || 'Registration failed.';
        if (err?.isNetworkError || err?.statusCode >= 500 || err?.statusCode === 403 || err?.statusCode === 429) {
          setErrors((prev) => ({ ...prev, submit: message }));
        } else if (err?.statusCode === 409 || /email/i.test(message)) {
          setErrors((prev) => ({
            ...prev,
            email:
              err?.statusCode === 409
                ? 'An account with this email already exists. Use Login instead.'
                : message,
          }));
        } else {
          setErrors((prev) => ({ ...prev, submit: message }));
        }
      }
      return;
    }

    submitTimer.current = setTimeout(() => {
      setSubmitting(false);
      navigation.navigate('PatientDetails', { fullName: fullName.trim() });
    }, 350);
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
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Back to login"
            style={styles.back}
          >
            <ArrowLeft size={20} color={COLORS.primary} />
            <Text style={styles.backText}>Login</Text>
          </TouchableOpacity>

          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>
            {isRemoteEnabled()
              ? 'Create a patient account on the connected HealthMate server, or use Login if you already have one.'
              : 'Join HealthMate to organize appointments, records, and reminders.'}
          </Text>

          {!isRemoteEnabled() ? (
            <Button
              title="Fill Demo Account Credentials"
              variant="soft"
              size="sm"
              icon={<Sparkles size={15} color={COLORS.primary} />}
              onPress={() => {
                setFullName(DEMO_CREDENTIALS.patientName);
                setEmail(DEMO_CREDENTIALS.email);
                setPassword(DEMO_CREDENTIALS.password);
                setConfirmPassword(DEMO_CREDENTIALS.password);
                setAcceptedTerms(true);
                setErrors({});
              }}
              style={{ marginBottom: SPACING.lg }}
            />
          ) : null}

          <Card>
            <InputField
              label="Full name"
              required
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                clearError('fullName');
              }}
              placeholder="Alex Morgan"
              autoCapitalize="words"
              error={errors.fullName}
              leftElement={<User size={18} color={COLORS.textMuted} />}
            />
            <InputField
              label="Email address"
              required
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                clearError('email');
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
                clearError('password');
              }}
              placeholder="Create a password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.password}
              leftElement={<Lock size={18} color={COLORS.textMuted} />}
              rightElement={
                <PasswordToggle
                  visible={showPassword}
                  onPress={() => setShowPassword((current) => !current)}
                />
              }
            />
            <InputField
              label="Confirm password"
              required
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                clearError('confirmPassword');
              }}
              placeholder="Re-enter your password"
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.confirmPassword}
              leftElement={<Lock size={18} color={COLORS.textMuted} />}
              rightElement={
                <PasswordToggle
                  visible={showConfirm}
                  onPress={() => setShowConfirm((current) => !current)}
                />
              }
            />

            <View style={styles.termsRow}>
              <TouchableOpacity
                onPress={() => {
                  setAcceptedTerms((current) => !current);
                  clearError('acceptedTerms');
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
                accessibilityLabel="Agree to the Terms and Conditions"
                style={[styles.checkbox, acceptedTerms && styles.checkboxOn]}
              >
                {acceptedTerms ? <Check size={14} color={COLORS.textInverse} /> : null}
              </TouchableOpacity>
              <Text style={styles.termsText}>
                I agree to the{' '}
                <Text style={styles.termsLink} onPress={() => setTermsOpen(true)}>
                  Terms and Conditions
                </Text>
              </Text>
            </View>
            {errors.acceptedTerms ? (
              <Text style={styles.errorText}>{errors.acceptedTerms}</Text>
            ) : null}

            {errors.submit ? (
              <Text style={styles.errorText}>{errors.submit}</Text>
            ) : null}

            <Button title="Create Account" onPress={onCreate} loading={submitting} />
          </Card>

          <View style={styles.divider}>
            <View style={styles.line} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.line} />
          </View>

          <GoogleAuthButton />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Already have an account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')} accessibilityRole="button">
              <Text style={styles.switchAction}>Login</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={termsOpen} transparent animationType="fade" onRequestClose={() => setTermsOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={TYPOGRAPHY.h2}>Terms and Conditions</Text>
            <Text style={styles.termsBody}>
              HealthMate is a personal health organizer. This preview does not provide medical
              advice, create a medical record, or share your details with a clinic. By continuing,
              you agree to use the app as a personal planning tool and to confirm important health
              decisions with a qualified clinician.
            </Text>
            <Button title="Close" onPress={() => setTermsOpen(false)} />
          </View>
        </View>
      </Modal>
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
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: SPACING.lg,
    gap: 4,
  },
  backText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 15,
  },
  title: {
    ...TYPOGRAPHY.hero,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xl,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    marginTop: 1,
    backgroundColor: COLORS.surface,
  },
  checkboxOn: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  termsText: {
    ...TYPOGRAPHY.body,
    flex: 1,
    color: COLORS.textPrimary,
  },
  termsLink: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '500',
    marginBottom: SPACING.md,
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
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'center',
    padding: SPACING.xxl,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xxl,
  },
  termsBody: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xl,
  },
}));
