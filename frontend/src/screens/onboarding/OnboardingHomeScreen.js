import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Calendar, ChevronRight, FileText, Stethoscope } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Card from '../../components/common/Card';
import Avatar from '../../components/profile/Avatar';
import Button from '../../components/common/Button';
import { DEMO_CREDENTIALS } from '../../constants/demoData';
import { useAppData } from '../../hooks/useAppData';
import { getAuthToken, isRemoteEnabled } from '../../services/apiClient';
import { STORAGE_KEYS, storageService } from '../../services/storageService';

const FEATURES = [
  {
    key: 'doctors',
    title: 'Find Doctors',
    description: 'Browse specialists and profiles.',
    icon: Stethoscope,
  },
  {
    key: 'appointments',
    title: 'Appointments',
    description: 'Book and manage visits.',
    icon: Calendar,
  },
  {
    key: 'records',
    title: 'Medical Records',
    description: 'Prescriptions and reports.',
    icon: FileText,
  },
  {
    key: 'reminders',
    title: 'Health Reminders',
    description: 'Medications and check-ins.',
    icon: Bell,
  },
];

export default function OnboardingHomeScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { signIn, refreshAll } = useAppData();
  const profile = route.params?.profile;
  const { width } = useWindowDimensions();
  const cardWidth = (width - SPACING.lg * 2 - SPACING.md) / 2;
  const summaryWidth = (width - SPACING.lg * 4 - SPACING.sm) / 2;
  const [activeFeature, setActiveFeature] = useState(null);

  const name = profile?.fullName?.trim() || 'there';
  const firstName = name === 'there' ? name : name.split(/\s+/)[0];

  const summary = [
    { label: 'Blood group', value: profile?.bloodGroup || '—' },
    { label: 'Age', value: profile?.age ? `${profile.age} yrs` : '—' },
    { label: 'Gender', value: profile?.gender || '—' },
    { label: 'Height', value: profile?.height ? `${profile.height} cm` : '—' },
    { label: 'Weight', value: profile?.weight ? `${profile.weight} kg` : '—' },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroKicker}>HealthMate</Text>
          <Text style={styles.heroTitle}>Welcome, {firstName}</Text>
          <Text style={styles.heroBody}>
            Your profile summary is shown here for this session only.
          </Text>
        </View>

        <Card style={styles.profileCard}>
          <View style={styles.profileRow}>
            <Avatar name={profile?.fullName} size={56} />
            <View style={styles.profileText}>
              <Text style={TYPOGRAPHY.h2}>{profile?.fullName || 'Patient'}</Text>
              <Text style={styles.muted}>Patient profile summary</Text>
            </View>
          </View>

          <View style={styles.summaryGrid}>
            {summary.map((item) => (
              <View key={item.label} style={[styles.summaryItem, { width: summaryWidth }]}>
                <Text style={styles.summaryLabel}>{item.label}</Text>
                <Text style={styles.summaryValue}>{item.value}</Text>
              </View>
            ))}
          </View>

          <View style={styles.pressure}>
            <Text style={styles.summaryLabel}>Blood pressure</Text>
            <Text style={styles.summaryValue}>
              {profile?.systolic && profile?.diastolic
                ? `${profile.systolic}/${profile.diastolic} mmHg`
                : '—'}
            </Text>
          </View>
        </Card>

        <Text style={styles.sectionTitle}>Explore</Text>
        <View style={styles.grid}>
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            const selected = activeFeature === feature.key;
            return (
              <Card
                key={feature.key}
                onPress={() => setActiveFeature(feature.key)}
                style={[styles.featureCard, { width: cardWidth }, selected && styles.featureSelected]}
              >
                <View style={styles.featureIcon}>
                  <Icon size={20} color={COLORS.primary} />
                </View>
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureBody}>{feature.description}</Text>
                <ChevronRight size={16} color={COLORS.textMuted} style={styles.chevron} />
              </Card>
            );
          })}
        </View>

        {activeFeature ? (
          <Card variant="tinted" style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {FEATURES.find((feature) => feature.key === activeFeature)?.title}
            </Text>
            <Text style={styles.noticeBody}>
              This is a preview card. Booking, records, and reminders are not available on this
              screen yet.
            </Text>
          </Card>
        ) : null}

        <Button
          title="Open saved health tools"
          variant="outline"
          onPress={async () => {
            if (isRemoteEnabled()) {
              if (!getAuthToken()) {
                navigation.navigate('Login');
                return;
              }
              await storageService.setItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, true);
              await refreshAll();
            } else {
              await signIn({
                email: DEMO_CREDENTIALS.email,
                password: DEMO_CREDENTIALS.password,
                rememberMe: true,
              });
            }
            navigation.reset({
              index: 0,
              routes: [{ name: 'MainTabs' }],
            });
          }}
          style={styles.toolsButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  hero: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  heroKicker: {
    color: COLORS.tealOnDark,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  heroTitle: {
    color: COLORS.textInverse,
    fontSize: 26,
    fontWeight: '700',
    marginTop: SPACING.xs,
  },
  heroBody: {
    color: COLORS.textMutedOnDark,
    fontSize: 14,
    lineHeight: 20,
    marginTop: SPACING.sm,
  },
  profileCard: {
    marginBottom: SPACING.xl,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  profileText: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  muted: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  summaryItem: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  summaryLabel: {
    ...TYPOGRAPHY.caption,
  },
  summaryValue: {
    ...TYPOGRAPHY.bodyMedium,
    marginTop: 2,
  },
  pressure: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.secondaryLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    marginBottom: SPACING.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  featureCard: {
    minHeight: 148,
  },
  featureSelected: {
    borderColor: COLORS.primary,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  featureTitle: {
    ...TYPOGRAPHY.bodyMedium,
  },
  featureBody: {
    ...TYPOGRAPHY.caption,
    marginTop: 4,
  },
  chevron: {
    marginTop: SPACING.sm,
  },
  notice: {
    marginTop: SPACING.lg,
  },
  noticeTitle: {
    ...TYPOGRAPHY.bodyMedium,
    marginBottom: 4,
  },
  noticeBody: {
    ...TYPOGRAPHY.body,
  },
  toolsButton: {
    marginTop: SPACING.xl,
  },
}));
