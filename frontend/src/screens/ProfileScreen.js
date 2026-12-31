import { isRemoteEnabled } from '../services/apiClient';
import { useGuideHighlight } from '../hooks/useGuidedSections';
import CareSurface from '../components/common/CareSurface';
import React from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronRight,
  Droplet,
  Edit3,
  FileText,
  Globe,
  HeartPulse,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Phone,
  RefreshCw,
  Ruler,
  ShieldAlert,
  Smartphone,
  Sun,
  UserCheck,
  Users,
  Weight,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { DEMO_CREDENTIALS } from '../constants/demoData';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { translate } from '../constants/i18n';
import { formatDisplayDate } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import ProfileAvatar from '../components/profile/ProfileAvatar';
import DemoPersonaSwitcher from '../components/profile/DemoPersonaSwitcher';
import PregnancyProfileCard from '../components/pregnancy/PregnancyProfileCard';

function FieldRow({ icon, label, value, isLast = false }) {
  const styles = useStyles();
  return (
    <View style={[styles.fieldRow, !isLast && styles.fieldBorder]}>
      <View style={styles.fieldIcon}>{icon}</View>
      <View style={styles.fieldBody}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.fieldValue}>{value || 'Not provided'}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen({ navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const highlight = useGuideHighlight('Profile');
  const {
    profile, session,
    familySnapshot,
    preferences,
    updatePreferences,
    restoreDemoData,
    signOut,
  } = useAppData();
  const { showToast } = useToast();
  const { language, setLanguage, t, locales } = useLanguage();
  const depthEnabled = isVisualDepthEnabled();
  const appearanceMode = preferences?.appearanceMode || 'system';

  const handleUpdatePref = async (patch, toastTitle, toastMessage) => {
    await updatePreferences(patch);
    if (toastTitle) {
      showToast({ type: 'success', title: toastTitle, message: toastMessage });
    }
  };

  const handleRestoreDemo = () => {
    Alert.alert(
      'Restore Sample Data?',
      'This resets Eleanor Vance’s demo profile, medicines, appointments, and sample documents.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            await restoreDemoData();
            Alert.alert('Demo Data Restored', 'Sample records have been restored.');
          },
        },
      ]
    );
  };

  const handleGoToLogin = async () => {
    await signOut();
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title={t('profile.title', 'Patient Profile')}
        subtitle={t('profile.subtitle', 'Personal & medical identity')}
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('EditProfile')}
            style={[styles.editIconBtn, depthEnabled && LAYER_STYLES.btnSoftMint, highlight(0)]}
            accessibilityRole="button"
            accessibilityLabel="Edit Profile"
          >
            <Edit3 size={ICON_SIZES.sm} color={COLORS.primary} />
            <Text style={styles.editIconText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Profile Identity Banner */}
        <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
          <CareSurface variant="profile" radius={RADIUS.lg} />
            <View style={styles.heroRow}>
            <ProfileAvatar
              uri={profile?.photoUri}
              name={profile?.fullName}
              size={72}
            />
            <View style={styles.heroMeta}>
              <Text style={[TYPOGRAPHY.h1, { color: COLORS.textOnDark }]}>
                {profile?.fullName || 'Patient'}
              </Text>
              <Text style={styles.heroSub}>
                {profile?.age !== null && profile?.age !== undefined
                  ? `${profile.age} years`
                  : 'Age N/A'}{' '}
                • {profile?.gender || 'Gender N/A'}
              </Text>
              <View style={styles.bloodBadge}>
                <Droplet size={13} color={COLORS.danger} />
                <Text style={styles.bloodText}>
                  Blood Group {profile?.bloodGroup || 'N/A'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.heroActions}>
            <PrimaryButton
              title="Emergency Card"
              size="sm"
              icon={<ShieldAlert size={16} color={COLORS.textInverse} />}
              onPress={() => navigation.navigate('EmergencyCard')}
              style={styles.halfBtn}
            />
            <SecondaryButton
              title="Notifications"
              size="sm"
              icon={<Bell size={16} color={COLORS.primary} />}
              onPress={() => navigation.navigate('Notifications')}
              style={styles.halfBtn}
            />
          </View>
        </View>

        {/* Family Hub Shortcut */}
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => navigation.navigate('FamilyHub')}
          accessibilityRole="button"
          accessibilityLabel="Open Family Hub"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card, highlight(1)]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <Users size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>HealthMate Family Hub</Text>
            <Text style={styles.familyHubMeta}>
              {familySnapshot?.summary?.memberCount || 0} members • Manage profiles & consent
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open privacy controls"
          style={styles.familyHubCard} onPress={() => navigation.navigate('Privacy')}>
          <View style={styles.familyHubIcon}><KeyRound size={18} color={COLORS.primary} /></View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Privacy</Text>
            <Text style={styles.familyHubMeta}>Sharing choices, data requests and sessions</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => navigation.navigate('ServicesDirectory')}
          accessibilityRole="button"
          accessibilityLabel="Open Healthcare services"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <Users size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Healthcare services</Text>
            <Text style={styles.familyHubMeta}>
              Nursing, blood availability, caretakers and transport
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        {session?.isDemo && !isRemoteEnabled() && <>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => navigation.navigate('ProviderDashboard')}
          accessibilityRole="button"
          accessibilityLabel="Open Provider demo"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <Users size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Provider demo</Text>
            <Text style={styles.familyHubMeta}>
              Local service bookings and staff workspaces
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => navigation.navigate('AdminDashboard')}
          accessibilityRole="button"
          accessibilityLabel="Open Administration demo"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <Users size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Administration demo</Text>
            <Text style={styles.familyHubMeta}>
              Local demo roles and approvals
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        </>}

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('VisitSummary')}
          accessibilityRole="button"
          accessibilityLabel="Open Doctor Visit Brief"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <FileText size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Doctor Visit Brief</Text>
            <Text style={styles.familyHubMeta}>
              One-tap shareable summary of meds, vitals & allergies
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('StaffPortalAuth')}
          accessibilityRole="button"
          accessibilityLabel="Open Care Team, Hospital Admin, and Ambulance Portals"
          style={[styles.familyHubCard, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
            <HeartPulse size={18} color={COLORS.primary} />
          </View>
          <View style={styles.familyHubCopy}>
            <Text style={TYPOGRAPHY.h3}>Care Team & Hospital Portals</Text>
            <Text style={styles.familyHubMeta}>
              Hospital Admin, Ambulance Live Dispatch & Doctor On-Call
            </Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>

        {/* Gender-Gated Pregnancy Care Card (Hidden for Male Profiles) */}
        <PregnancyProfileCard navigation={navigation} />

        {/* Personal Information */}
        <Text style={styles.sectionTitle}>Personal Information</Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <View style={styles.vitalsStrip}>
            <View style={styles.vitalCell}>
              <Ruler size={16} color={COLORS.primary} />
              <Text style={styles.vitalValue}>
                {profile?.height ? `${profile.height} cm` : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Height</Text>
            </View>
            <View style={styles.vitalDivider} />
            <View style={styles.vitalCell}>
              <Weight size={16} color={COLORS.secondaryDark} />
              <Text style={styles.vitalValue}>
                {profile?.weight ? `${profile.weight} kg` : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Weight</Text>
            </View>
            <View style={styles.vitalDivider} />
            <View style={styles.vitalCell}>
              <Calendar size={16} color={COLORS.primary} />
              <Text style={styles.vitalValue}>
                {profile?.age !== null && profile?.age !== undefined
                  ? `${profile.age} yrs`
                  : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Age</Text>
            </View>
          </View>
          <View style={styles.stripBorder} />
          <FieldRow
            icon={<Calendar size={16} color={COLORS.primary} />}
            label="Date of Birth"
            value={formatDisplayDate(profile?.dateOfBirth)}
            isLast
          />
        </View>

        {/* Contact Information */}
        <Text style={styles.sectionTitle}>Contact Information</Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <FieldRow
            icon={<Phone size={16} color={COLORS.primary} />}
            label="Phone Number"
            value={profile?.phone}
          />
          <FieldRow
            icon={<Mail size={16} color={COLORS.primary} />}
            label="Email Address"
            value={profile?.email}
          />
          <FieldRow
            icon={<MapPin size={16} color={COLORS.primary} />}
            label="Address"
            value={profile?.address}
            isLast
          />
        </View>

        {/* Medical Information, Allergies & Conditions */}
        <Text style={styles.sectionTitle}>Medical Information</Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <FieldRow
            icon={<Droplet size={16} color={COLORS.danger} />}
            label="Blood Group"
            value={profile?.bloodGroup}
          />
          <FieldRow
            icon={<AlertTriangle size={16} color={COLORS.warningText} />}
            label="Allergies"
            value={profile?.allergies || 'No known allergies'}
          />
          <FieldRow
            icon={<HeartPulse size={16} color={COLORS.primary} />}
            label="Existing Conditions"
            value={profile?.conditions || 'None recorded'}
            isLast
          />
        </View>

        {/* Emergency Contact */}
        <Text style={styles.sectionTitle}>Emergency Contact</Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <FieldRow
            icon={<UserCheck size={16} color={COLORS.danger} />}
            label="Contact Person"
            value={
              profile?.emergencyContactName
                ? `${profile.emergencyContactName}${
                    profile.emergencyContactRelation
                      ? ` (${profile.emergencyContactRelation})`
                      : ''
                  }`
                : null
            }
          />
          <FieldRow
            icon={<Phone size={16} color={COLORS.danger} />}
            label="Emergency Phone"
            value={profile?.emergencyContactPhone}
            isLast
          />
        </View>

        {/* App Preferences */}
        <Text style={styles.sectionTitle}>{t('profile.appPreferences', 'App Preferences')}</Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <View style={[styles.appearanceBlock, styles.fieldBorder]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Globe size={15} color={COLORS.primary} />
              <Text style={styles.prefTitle}>{t('profile.language', 'Language')}</Text>
            </View>
            <Text style={styles.prefSub}>Switch UI labels & Medmini spoken voice locale</Text>
            <View style={styles.segmentedRow}>
              {locales.map((loc) => {
                const active = language === loc.code;
                return (
                  <TouchableOpacity
                    key={loc.code}
                    onPress={async () => {
                      await setLanguage(loc.code);
                      showToast({
                        type: 'success',
                        title: translate(loc.code, 'language.updatedTitle', 'Language updated'),
                        message: translate(loc.code, 'language.updatedBody', `Using ${loc.label}.`),
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.segPill, active && styles.segPillActive]}
                  >
                    <Text style={[styles.segText, active && styles.segTextActive]}>
                      {loc.nativeLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <View style={[styles.appearanceBlock, styles.fieldBorder]}>
            <Text style={styles.prefTitle}>{t('profile.appearance', 'Appearance')}</Text>
            <Text style={styles.prefSub}>Switch between System, Light, and Dark surfaces</Text>
            <View style={styles.segmentedRow}>
              {[
                { key: 'system', label: 'System', Icon: Smartphone },
                { key: 'light', label: 'Light', Icon: Sun },
                { key: 'dark', label: 'Dark', Icon: Moon },
              ].map(({ key, label, Icon }) => {
                const active = appearanceMode === key;
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() =>
                      handleUpdatePref(
                        { appearanceMode: key },
                        'Appearance updated',
                        `Using ${label} mode.`
                      )
                    }
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.segPill, active && styles.segPillActive]}
                  >
                    <Icon
                      size={14}
                      color={active ? COLORS.textInverse : COLORS.textSecondary}
                    />
                    <Text style={[styles.segText, active && styles.segTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <View style={[styles.prefRow, styles.fieldBorder]}>
            <View style={styles.prefTextWrap}>
              <Text style={styles.prefTitle}>
                {t('profile.largeTextMode', 'Large Text Mode (Elder-Friendly)')}
              </Text>
              <Text style={styles.prefSub}>Increases clinical text size across all screens</Text>
            </View>
            <Switch
              value={Boolean(preferences?.largeTextMode)}
              onValueChange={(v) =>
                handleUpdatePref(
                  { largeTextMode: v },
                  v ? 'Large Text Mode enabled' : 'Standard Text Mode restored',
                  v ? 'Clinical typography scaled up across all screens.' : 'Default text sizing active.'
                )
              }
              accessibilityLabel="Toggle Large Text Mode"
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>
          <View style={[styles.prefRow, styles.fieldBorder]}>
            <View style={styles.prefTextWrap}>
              <Text style={styles.prefTitle}>Medicine Dose Reminders</Text>
              <Text style={styles.prefSub}>Daily alerts at scheduled timings</Text>
            </View>
            <Switch
              value={Boolean(preferences?.medicineReminders)}
              onValueChange={(v) => updatePreferences({ medicineReminders: v })}
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>
          <View style={[styles.prefRow, styles.fieldBorder]}>
            <View style={styles.prefTextWrap}>
              <Text style={styles.prefTitle}>Appointment Reminders</Text>
              <Text style={styles.prefSub}>Alerts 2 hours before scheduled visits</Text>
            </View>
            <Switch
              value={Boolean(preferences?.appointmentReminders)}
              onValueChange={(v) => updatePreferences({ appointmentReminders: v })}
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>
          <View style={styles.prefRow}>
            <View style={styles.prefTextWrap}>
              <Text style={styles.prefTitle}>Missed Dose Alerts</Text>
              <Text style={styles.prefSub}>Surface unconfirmed reminders in inbox</Text>
            </View>
            <Switch
              value={Boolean(preferences?.missedDoseAlerts)}
              onValueChange={(v) => updatePreferences({ missedDoseAlerts: v })}
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>
        </View>

        <PrimaryButton
          title="Edit Patient Profile"
          onPress={() => navigation.navigate('EditProfile')}
          style={{ marginBottom: SPACING.xl }}
        />

        {/* Demo Account & Credentials */}
        <Text style={styles.sectionTitle}>
          {t('profile.demoAccount', 'Demo Account & Sample Data')}
        </Text>
        <View style={[styles.groupCard, depthEnabled && LAYER_STYLES.card]}>
          <FieldRow
            icon={<KeyRound size={16} color={COLORS.primary} />}
            label="Demo Login Credentials"
            value={`${DEMO_CREDENTIALS.email}\nPassword: ${DEMO_CREDENTIALS.password}`}
          />
          <Text style={[styles.sectionTitle, { marginLeft: SPACING.md, marginTop: SPACING.md, marginBottom: 0 }]}>
            {t('profile.demoPersonas', 'Demo Personas')}
          </Text>
          <DemoPersonaSwitcher />
          <View style={styles.demoActionsRow}>
            <SecondaryButton
              title="Reset Sample Data"
              size="sm"
              icon={<RefreshCw size={14} color={COLORS.primary} />}
              onPress={handleRestoreDemo}
              style={styles.halfBtn}
            />
            <SecondaryButton
              title="Switch / Login"
              size="sm"
              variant="soft"
              icon={<LogOut size={14} color={COLORS.primary} />}
              onPress={handleGoToLogin}
              style={styles.halfBtn}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 820,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  editIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  editIconText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  heroCard: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.navyPrimary,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
    ...SHADOWS.card,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroMeta: {
    flex: 1,
    marginLeft: SPACING.lg,
  },
  heroSub: {
    fontSize: 14,
    color: COLORS.textMutedOnDark,
    marginTop: 2,
  },
  bloodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: 8,
    gap: 5,
  },
  bloodText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  heroActions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyMuted,
  },
  halfBtn: {
    flex: 1,
  },
  sectionTitle: {
    ...TYPOGRAPHY.overline,
    marginBottom: SPACING.sm,
    marginLeft: 4,
  },
  groupCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: SPACING.xl,
    ...SHADOWS.card,
  },
  vitalsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  vitalCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  vitalValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  vitalLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  vitalDivider: {
    width: 1,
    height: 36,
    backgroundColor: COLORS.borderLight,
  },
  stripBorder: {
    height: 1,
    backgroundColor: COLORS.borderLight,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  fieldBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  fieldIcon: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  fieldBody: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  prefTextWrap: {
    flex: 1,
    marginRight: SPACING.md,
  },
  prefTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  prefSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  appearanceBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
    gap: 4,
    marginTop: SPACING.sm + 2,
  },
  segPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  segPillActive: {
    backgroundColor: COLORS.primaryFill,
  },
  segText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: COLORS.textInverse,
  },
  demoActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  familyHubCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md + 2,
    marginBottom: SPACING.xl,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  familyHubIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  familyHubCopy: {
    flex: 1,
  },
  familyHubMeta: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
}));
