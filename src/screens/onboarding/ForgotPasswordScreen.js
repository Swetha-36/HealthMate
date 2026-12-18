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
import ScreenHeader from '../../components/common/ScreenHeader';
import Card from '../../components/common/Card';
import InputField from '../../components/common/InputField';
import Button from '../../components/common/Button';
import { validateForgotPassword } from '../../utils/onboardingValidation';

export default function ForgotPasswordScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const [email, setEmail] = useState(DEMO_CREDENTIALS.email);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const onSubmit = () => {
    const result = validateForgotPassword(email);
    setError(result.errors.email || '');
    if (!result.isValid) return;
    setSent(true);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="Reset password" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          {sent ? (
            <Card>
              <View style={styles.iconWrap}>
                <ShieldCheck size={28} color={COLORS.secondaryDark} />
              </View>
              <Text style={styles.title}>Check your inbox</Text>
              <Text style={styles.body}>
                If an account exists for {email.trim()}, reset instructions would be sent there.
                This preview does not send email or change a password.
              </Text>
              <Button title="Back to Login" onPress={() => navigation.navigate('Login')} />
            </Card>
          ) : (
            <Card>
              <View style={styles.iconWrap}>
                <Mail size={28} color={COLORS.primary} />
              </View>
              <Text style={TYPOGRAPHY.h2}>Forgot your password?</Text>
              <Text style={styles.body}>
                Enter the email address for your HealthMate account. Nothing is sent from this
                preview.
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
              <Button title="Send reset link" onPress={onSubmit} />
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
