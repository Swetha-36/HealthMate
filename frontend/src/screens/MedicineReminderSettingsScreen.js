import { useGuidedSections } from '../hooks/useGuidedSections';
import React, { useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  Info,
  Play,
  Smartphone,
  Volume2,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  DEFAULT_REMINDER_SETTINGS,
  medicineReminderService,
  REMINDER_TONES,
  SNOOZE_INTERVALS,
  VIBRATION_PATTERNS,
} from '../services/medicineReminderService';
import { notificationService } from '../services/notificationService';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import PermissionBanner from '../components/common/PermissionBanner';

export default function MedicineReminderSettingsScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { scroll: guideScroll, target: guideTarget } = useGuidedSections('MedicineReminderSettings');
  const {
    medicines,
    notificationPermission,
    requestNotificationAccess,
  } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [settings, setSettings] = useState(DEFAULT_REMINDER_SETTINGS);
  const [testingAlert, setTestingAlert] = useState(false);

  useEffect(() => {
    let active = true;
    medicineReminderService.getSettings().then((loaded) => {
      if (active) setSettings(loaded);
    });
    return () => {
      active = false;
      medicineReminderService.stopAlertFeedback();
    };
  }, []);

  const updateSetting = async (patch) => {
    const next = await medicineReminderService.updateSettings(patch);
    setSettings(next);
    await notificationService.initializeChannel();
  };

  const handleTestToneAndVibration = () => {
    if (testingAlert) {
      medicineReminderService.stopAlertFeedback();
      setTestingAlert(false);
      return;
    }
    setTestingAlert(true);
    medicineReminderService.startAlertFeedback(settings);
    setTimeout(() => {
      medicineReminderService.stopAlertFeedback();
      setTestingAlert(false);
    }, 2500);
  };

  const handlePreviewFullScreen = () => {
    medicineReminderService.stopAlertFeedback();
    setTestingAlert(false);
    const activeMed =
      medicines.find((m) => m.status === 'Active') || medicines[0] || null;
    navigation.navigate('MedicineReminder', {
      medicineId: activeMed?.id || null,
      scheduledTime: activeMed?.timings?.[0] || '08:00',
      isPreview: true,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Medicine Reminder Settings"
        subtitle="Sound, vibration, snooze & display"
        onBack={() => navigation.goBack()}
      />

      <ScrollView ref={guideScroll}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          isWide && styles.contentWide,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {!notificationPermission.granted ? (
          <PermissionBanner onRequestPermission={requestNotificationAccess} />
        ) : null}

        {/* Sound & Tone */}
        <Text {...guideTarget(0, styles.sectionTitle)}>Sound & Tone</Text>
        <Card style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Volume2 size={18} color={COLORS.primary} />
              <View style={styles.switchTextCol}>
                <Text style={TYPOGRAPHY.h3}>Reminder Sound</Text>
                <Text style={styles.switchSub}>
                  Play alert tone when a dose is due
                </Text>
              </View>
            </View>
            <Switch
              value={settings.soundEnabled}
              onValueChange={(v) => updateSetting({ soundEnabled: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>

          {settings.soundEnabled ? (
            <View style={styles.subBlock}>
              <ChipSelector
                label="Reminder Tone"
                options={REMINDER_TONES.map((t) => ({
                  value: t.value,
                  label: t.label,
                }))}
                selectedValue={settings.tone}
                onSelect={(val) => updateSetting({ tone: val })}
                style={{ marginBottom: 0 }}
              />
            </View>
          ) : null}
        </Card>

        {/* Vibration */}
        <Text {...guideTarget(1, styles.sectionTitle)}>Vibration</Text>
        <Card style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchInfo}>
              <Smartphone size={18} color={COLORS.primary} />
              <View style={styles.switchTextCol}>
                <Text style={TYPOGRAPHY.h3}>Vibration</Text>
                <Text style={styles.switchSub}>
                  Vibrate device during incoming medicine reminders
                </Text>
              </View>
            </View>
            <Switch
              value={settings.vibrationEnabled}
              onValueChange={(v) => updateSetting({ vibrationEnabled: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>

          {settings.vibrationEnabled ? (
            <View style={styles.subBlock}>
              <ChipSelector
                label="Vibration Pattern / Intensity"
                options={VIBRATION_PATTERNS.map((v) => ({
                  value: v.value,
                  label: v.label,
                }))}
                selectedValue={settings.vibrationPattern}
                onSelect={(val) => updateSetting({ vibrationPattern: val })}
                style={{ marginBottom: 0 }}
              />
            </View>
          ) : null}

          <SecondaryButton
            title={testingAlert ? 'Stop Test Alert' : 'Test Sound & Vibration'}
            size="sm"
            variant="soft"
            onPress={handleTestToneAndVibration}
            style={{ marginTop: SPACING.md }}
          />
        </Card>

        {/* Snooze & Display Preferences */}
        <Text {...guideTarget(2, styles.sectionTitle)}>Snooze & Display Preferences</Text>
        <Card style={styles.card}>
          <ChipSelector
            label="Default Snooze Duration"
            options={SNOOZE_INTERVALS.filter((m) => m > 0).map((m) => ({
              value: m,
              label: m === 60 ? '1 hour' : `${m} min`,
            }))}
            selectedValue={settings.snoozeMinutes}
            onSelect={(val) => updateSetting({ snoozeMinutes: val })}
          />

          <View style={[styles.switchRow, styles.rowBorder]}>
            <View style={styles.switchInfo}>
              <Bell size={18} color={COLORS.primary} />
              <View style={styles.switchTextCol}>
                <Text style={TYPOGRAPHY.h3}>Full-Screen Alert in Foreground</Text>
                <Text style={styles.switchSub}>
                  Show call-style reminder automatically when dose is due
                </Text>
              </View>
            </View>
            <Switch
              value={settings.fullScreenInForeground}
              onValueChange={(v) => updateSetting({ fullScreenInForeground: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>

          <View style={[styles.switchRow, styles.rowBorder]}>
            <View style={styles.switchTextCol}>
              <Text style={TYPOGRAPHY.h3}>Show Medicine / Tablet Photo</Text>
              <Text style={styles.switchSub}>
                Display attached medicine image on reminder screen
              </Text>
            </View>
            <Switch
              value={settings.showTabletPhoto}
              onValueChange={(v) => updateSetting({ showTabletPhoto: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={TYPOGRAPHY.h3}>Show Prescription Notes</Text>
              <Text style={styles.switchSub}>
                Display food & preparation instructions on reminder screen
              </Text>
            </View>
            <Switch
              value={settings.showPrescriptionNotes}
              onValueChange={(v) => updateSetting({ showPrescriptionNotes: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>
        </Card>

        <PrimaryButton
          title="Preview Full-Screen Reminder"
          icon={<Play size={16} color={COLORS.textInverse} />}
          onPress={handlePreviewFullScreen}
        />

        {/* Platform Compatibility Note */}
        <View style={styles.noteBox}>
          <Info size={16} color={COLORS.textMuted} />
          <Text style={styles.noteText}>
            Platform & OS behavior ({Platform.OS}): Reminders respect device Do Not Disturb and notification permissions. When the app is in background or closed, OS notifications are delivered via the system tray and open the full-screen reminder when tapped. True lock-screen full-screen wakeups require a native Android full-screen intent / iOS CallKit entitlement in a custom development build.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  contentWide: {
    maxWidth: 740,
    width: '100%',
    alignSelf: 'center',
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginTop: SPACING.xs,
  },
  card: {
    padding: SPACING.lg,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: 6,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingBottom: SPACING.md,
    marginBottom: SPACING.sm,
  },
  switchInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  switchTextCol: {
    flex: 1,
  },
  switchSub: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  subBlock: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },
}));
