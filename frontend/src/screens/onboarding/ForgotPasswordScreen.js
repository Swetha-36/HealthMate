import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, ShieldCheck } from 'lucide-react-native';
import { DEMO_CREDENTIALS } from '../../constants/demoData';
import { SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { isRemoteEnabled } from '../../services/apiClient';
import { authSessionService } from '../../services/authSessionService';
import ScreenHeader from '../../components/common/ScreenHeader';
import Card from '../../components/common/Card';
import InputField from '../../components/common/InputField';
import Button from '../../components/common/Button';
import { validateForgotPassword } from '../../utils/onboardingValidation';

export default function ForgotPasswordScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const [email, setEmail] = useState(isRemoteEnabled() ? '' : DEMO_CREDENTIALS.email);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [completed, setCompleted] = useState(false);

  const onSubmit = async () => {
    const result = validateForgotPassword(email);
    setError(result.errors.email || '');
    if (!result.isValid) return;

    if (!isRemoteEnabled()) {
      setSent(true);
      return;
    }

    setLoading(true);
    try {
      const res = await authSessionService.requestPasswordReset(email.trim());
      if (res?.resetToken) {
        setResetToken(res.resetToken);
      }
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const onConfirmReset = async () => {
    if (!resetToken.trim() || newPassword.trim().length < 6) {
      setError('Enter the reset token and a new password (at least 6 characters).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await authSessionService.confirmPasswordReset({
        email: email.trim(),
        resetToken: resetToken.trim(),
        newPassword: newPassword.trim(),
      });
      setCompleted(true);
    } catch (err) {
      setError(err.message || 'Could not confirm password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="Reset password" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          {completed ? (
            <Card>
              <View style={styles.iconWrap}>
                <ShieldCheck size={28} color={COLORS.secondaryDark} />
              </View>
              <Text style={styles.title}>Password updated</Text>
              <Text style={styles.body}>
                Your password has been updated. You can now sign in with your new credentials.
              </Text>
              <Button title="Back to Login" onPress={() => navigation.navigate('Login')} />
            </Card>
          ) : sent ? (
            <Card>
              <View style={styles.iconWrap}>
                <ShieldCheck size={28} color={COLORS.secondaryDark} />
              </View>
              <Text style={styles.title}>Check your inbox</Text>
              <Text style={styles.body}>
                {isRemoteEnabled()
                  ? `If an account exists for ${email.trim()}, enter the reset token and choose your new password below.`
                  : `If an account exists for ${email.trim()}, reset instructions would be sent there. This preview does not send email or change a password.`}
              </Text>
              {isRemoteEnabled() ? (
                <>
                  <InputField
                    label="Reset token"
                    required
                    value={resetToken}
                    onChangeText={(text) => {
                      setResetToken(text);
                      setError('');
                    }}
                    placeholder="Paste reset token"
                    autoCapitalize="none"
                  />
                  <InputField
                    label="New password"
                    required
                    value={newPassword}
                    onChangeText={(text) => {
                      setNewPassword(text);
                      setError('');
                    }}
                    placeholder="Minimum 6 characters"
                    secureTextEntry
                    error={error}
                  />
                  <Button title="Confirm New Password" loading={loading} onPress={onConfirmReset} />
                </>
              ) : (
                <Button title="Back to Login" onPress={() => navigation.navigate('Login')} />
              )}
            </Card>
          ) : (
            <Card>
              <View style={styles.iconWrap}>
                <Mail size={28} color={COLORS.primary} />
              </View>
              <Text style={TYPOGRAPHY.h2}>Forgot your password?</Text>
              <Text style={styles.body}>
                {isRemoteEnabled()
                  ? 'Enter the email address associated with your HealthMate account.'
                  : 'Enter the email address for your HealthMate account. Nothing is sent from this preview.'}
              </Text>
              <InputField
                label="Email address"
                required
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  setError('');
                }}
                placeholder="name@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                error={error}
              />
              <Button title="Send reset link" loading={loading} onPress={onSubmit} />
            </Card>
          )}
        </View>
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
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    ...TYPOGRAPHY.h2,
  },
  body: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xl,
  },
}));
