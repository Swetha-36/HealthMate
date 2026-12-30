import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import {
  AlertTriangle,
  Download,
  Droplet,
  HeartPulse,
  Lock,
  Pencil,
  PhoneCall,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { profileService } from '../services/profileService';
import { newbornScreeningService } from '../features/newbornScreening/newbornScreeningService';
import { TwoCol, useLayout } from '../features/lifeline/ui';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import ProfileAvatar from '../components/profile/ProfileAvatar';

export default function EmergencyCardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const { profile, medicines = [], emergencySettings, refreshAll } = useAppData();
  const cardCaptureRef = useRef(null);
  const [busyAction, setBusyAction] = useState(null);
  const [newbornG6pdAlert, setNewbornG6pdAlert] = useState(false);

  useEffect(() => {
    let active = true;
    newbornScreeningService
      .listProfiles()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setNewbornG6pdAlert(list.some((p) => Boolean(p?.g6pdAlertActive)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const settings = useMemo(
    () =>
      emergencySettings || {
        consentGranted: true,
        includeEmergencyContact: true,
        includeAllergiesAndConditions: true,
        includeInstructions: true,
        accessToken: 'MC-EMG-DEFAULT',
      },
    [emergencySettings],
  );

  // Scans carry only the revocable credential, never a copy of the patient record.
  const qrPayload =
    settings.consentGranted && profile && settings.accessToken !== 'MC-EMG-DEFAULT'
      ? settings.accessToken
      : null;

  const available = medicines.filter((m) => m.status === 'Active');
  const selected = available.filter((m) => settings.medicineIds?.includes(m.id));
  const showBloodGroup = settings.includeBloodGroup !== false;

  const updateConsentSetting = async (patch) => {
    try {
      await profileService.updateEmergencyCardSettings(patch);
      await refreshAll();
    } catch {
      Alert.alert('Settings could not be verified. Refresh before sharing.');
    }
  };

  const handleRotateToken = async () => {
    await profileService.regenerateEmergencyToken();
    await refreshAll();
    Alert.alert(
      'Emergency Token Rotated',
      'A new token was generated. Old tokens are invalidated for future scans, but printed text remains visible.',
    );
  };

  const confirmRotateToken = () => {
    if (Platform.OS === 'web') {
      if (
        window.confirm(
          'Replace this QR? Access via the old token stops immediately, but printed text stays visible.',
        )
      ) {
        handleRotateToken().catch(() => window.alert('Rotation failed'));
      }
      return;
    }
    Alert.alert(
      'Rotate access code?',
      'Access via the old token stops immediately. Replace saved and printed cards; visible printed text cannot be erased.',
      [
        { text: 'Cancel' },
        {
          text: 'Rotate',
          onPress: () => handleRotateToken().catch(() => Alert.alert('Rotation failed')),
        },
      ],
    );
  };

  const handleCallEmergencyContact = () => {
    if (!profile?.emergencyContactPhone) return;
    Linking.openURL(`tel:${profile.emergencyContactPhone}`).catch(() => {
      Alert.alert('Cannot Place Call', profile.emergencyContactPhone);
    });
  };

  const handleShareCard = async () => {
    setBusyAction('share');
    try {
      const uri = await captureRef(cardCaptureRef, {
        format: 'png',
        quality: 0.95,
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share Emergency Medical Card',
        });
      } else {
        await Share.share({
          message: 'HealthMate emergency medical card',
        });
      }
    } catch (err) {
      Alert.alert('Share Failed', err.message || 'Could not share emergency card.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveCard = async () => {
    setBusyAction('save');
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Storage Permission Required',
          'Allow photo library access to save your Emergency Medical Card image.',
        );
        return;
      }
      const uri = await captureRef(cardCaptureRef, {
        format: 'png',
        quality: 1,
      });
      await MediaLibrary.Asset.create(uri);
      Alert.alert(
        'Emergency Card Saved',
        'Your Emergency Medical Card image has been saved to your device photo gallery.',
      );
    } catch (err) {
      Alert.alert('Save Failed', err.message || 'Could not save emergency card image.');
    } finally {
      setBusyAction(null);
    }
  };

  const previewColumn = (
    <View style={styles.column}>
      <View ref={cardCaptureRef} collapsable={false} style={styles.idCard}>
        <View style={styles.idHeader}>
          <View style={styles.idHeaderText}>
            <Text style={styles.idBrand}>HEALTHMATE • MEDICAL ID</Text>
            <Text style={styles.idSub}>Authorized Emergency Summary</Text>
          </View>
          <View style={styles.bloodBadge}>
            <Droplet size={14} color={COLORS.danger} />
            <Text style={styles.bloodBadgeText}>
              {showBloodGroup ? profile?.bloodGroup || 'N/A' : 'Hidden'}
            </Text>
          </View>
        </View>

        <View style={styles.idBody}>
          <View style={styles.identityRow}>
            <ProfileAvatar uri={profile?.photoUri} name={profile?.fullName} size={62} />
            <View style={styles.identityMeta}>
              <Text style={TYPOGRAPHY.h2}>{profile?.fullName || 'Patient'}</Text>
              <Text style={styles.ageGender}>
                {profile?.age !== null && profile?.age !== undefined
                  ? `${profile.age} yrs`
                  : 'Age N/A'}{' '}
                • {profile?.gender || 'N/A'}
              </Text>
            </View>
          </View>

          {selected.length > 0 ? (
            <View style={styles.criticalBlock}>
              <Text style={styles.criticalLabel}>Patient-selected medicines</Text>
              <Text style={styles.criticalValue}>
                {selected.map((m) => m.name).join(', ')}
              </Text>
            </View>
          ) : null}

          <View style={styles.criticalBlock}>
            <View style={styles.criticalRow}>
              <View style={styles.criticalTitleRow}>
                <AlertTriangle size={14} color={COLORS.danger} />
                <Text style={styles.criticalLabel}>Allergies</Text>
              </View>
              <Text style={styles.criticalValue}>
                {settings.includeAllergiesAndConditions
                  ? profile?.allergies || 'Not recorded'
                  : 'Hidden'}
              </Text>
            </View>

            <View style={styles.criticalDivider} />

            <View style={styles.criticalRow}>
              <View style={styles.criticalTitleRow}>
                <HeartPulse size={14} color={COLORS.primary} />
                <Text style={styles.criticalLabel}>Existing Conditions</Text>
              </View>
              <Text style={styles.criticalValue}>
                {settings.includeAllergiesAndConditions
                  ? profile?.conditions || 'None recorded'
                  : 'Hidden'}
              </Text>
            </View>

            <View style={styles.criticalDivider} />

            <View style={styles.criticalRow}>
              <Text style={styles.criticalLabel}>Emergency Contact</Text>
              <Text style={styles.criticalValue}>
                {settings.includeEmergencyContact
                  ? profile?.emergencyContactName || 'Not set'
                  : 'Hidden'}
                {settings.includeEmergencyContact && profile?.emergencyContactRelation
                  ? ` (${profile.emergencyContactRelation})`
                  : ''}
                {settings.includeEmergencyContact && profile?.emergencyContactPhone
                  ? ` • ${profile.emergencyContactPhone}`
                  : ''}
              </Text>
            </View>

            {settings.includeAllergiesAndConditions && newbornG6pdAlert ? (
              <>
                <View style={styles.criticalDivider} />
                <View style={styles.criticalRow}>
                  <View style={styles.criticalTitleRow}>
                    <AlertTriangle size={14} color={COLORS.warningText} />
                    <Text style={styles.criticalLabel}>Newborn G6PD Medication Safety</Text>
                  </View>
                  <Text style={styles.criticalValue}>
                    Avoid naphthalene/mothballs, fava beans, primaquine, sulfonamides, and
                    methylene blue. Confirm before prescribing any medication.
                  </Text>
                </View>
              </>
            ) : null}

            {settings.includeInstructions && profile?.emergencyInstructions ? (
              <>
                <View style={styles.criticalDivider} />
                <View style={styles.criticalRow}>
                  <Text style={styles.criticalLabel}>Responder Instructions</Text>
                  <Text style={styles.criticalValue}>{profile.emergencyInstructions}</Text>
                </View>
              </>
            ) : null}
          </View>

          <View style={styles.qrBox}>
            {qrPayload ? (
              <>
                <View style={styles.qrPaperFrame}>
                  <QRCode
                    value={qrPayload}
                    size={132}
                    quietZone={10}
                    color={COLORS.qrInk}
                    backgroundColor={COLORS.qrPaper}
                  />
                </View>
                <Text style={styles.qrCaption}>For authorized HealthMate responders</Text>
              </>
            ) : (
              <View style={styles.qrLocked}>
                <Lock size={26} color={COLORS.textMuted} />
                <Text style={styles.qrLockedText}>
                  Emergency QR Access is Paused by Patient
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <View style={styles.actionButtons}>
        <PrimaryButton
          title="Share Card"
          structural
          icon={<Share2 size={16} color={COLORS.textInverse} />}
          loading={busyAction === 'share'}
          onPress={handleShareCard}
          style={styles.halfBtn}
        />
        <SecondaryButton
          title="Save Image"
          variant="soft"
          icon={<Download size={16} color={COLORS.primary} />}
          loading={busyAction === 'save'}
          onPress={handleSaveCard}
          style={styles.halfBtn}
        />
      </View>

      {profile?.emergencyContactPhone ? (
        <PrimaryButton
          title={`Call ${profile.emergencyContactName || 'Emergency Contact'}`}
          danger
          icon={<PhoneCall size={16} color={COLORS.textInverse} />}
          onPress={handleCallEmergencyContact}
        />
      ) : null}

      <PrimaryButton
        title="Trigger Emergency SOS & Ambulance"
        danger
        icon={<ShieldCheck size={16} color={COLORS.textInverse} />}
        onPress={() => navigation.navigate('EmergencySos')}
      />
    </View>
  );

  const controlsColumn = (
    <Card style={styles.securityCard}>
      <View style={styles.securityHeader}>
        <ShieldCheck size={20} color={COLORS.primary} />
        <Text style={TYPOGRAPHY.h3}>Permission-Controlled QR Access</Text>
      </View>
      <Text style={styles.securityNotice}>
        This QR code carries only a revocable credential — never your complete medical records,
        uploaded documents, or home address. Hidden fields stay hidden in preview and exported
        images.
      </Text>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={styles.switchTitle}>Enable Emergency QR Access</Text>
          <Text style={styles.switchSub}>Patient consent for scoped QR summary</Text>
        </View>
        <Switch
          accessibilityLabel="Enable Emergency QR Access"
          value={Boolean(settings.consentGranted)}
          onValueChange={(v) => updateConsentSetting({ consentGranted: v })}
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={styles.switchTitle}>Show blood group</Text>
        </View>
        <Switch
          accessibilityLabel="Show blood group"
          value={showBloodGroup}
          onValueChange={(includeBloodGroup) => updateConsentSetting({ includeBloodGroup })}
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={styles.switchTitle}>Include Allergies & Conditions</Text>
        </View>
        <Switch
          accessibilityLabel="Include Allergies and Conditions"
          value={Boolean(settings.includeAllergiesAndConditions)}
          onValueChange={(v) => updateConsentSetting({ includeAllergiesAndConditions: v })}
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={styles.switchTitle}>Include Emergency Contact</Text>
        </View>
        <Switch
          accessibilityLabel="Include Emergency Contact"
          value={Boolean(settings.includeEmergencyContact)}
          onValueChange={(v) => updateConsentSetting({ includeEmergencyContact: v })}
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={styles.switchTitle}>Include responder instructions</Text>
        </View>
        <Switch
          accessibilityLabel="Include responder instructions"
          value={Boolean(settings.includeInstructions)}
          onValueChange={(v) => updateConsentSetting({ includeInstructions: v })}
          trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
          thumbColor={COLORS.primary}
        />
      </View>

      <View style={styles.medSection}>
        <Text style={styles.switchTitle}>High-alert medicines ({selected.length}/12)</Text>
        <Text style={styles.switchSub}>
          Choose up to 12 active medicines for your card. Only selected names are shared.
        </Text>
        {available.length === 0 ? (
          <Text style={styles.emptyMeds}>No active medicines in your list.</Text>
        ) : (
          available.map((m) => (
            <View key={m.id} style={styles.switchRow}>
              <Text style={[styles.switchTitle, styles.switchLabelWrap]}>{m.name}</Text>
              <Switch
                accessibilityLabel={`Include ${m.name}`}
                value={selected.includes(m)}
                disabled={!selected.includes(m) && selected.length >= 12}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
                onValueChange={(on) =>
                  updateConsentSetting({
                    medicineIds: (on
                      ? [...selected, m]
                      : selected.filter((x) => x.id !== m.id)
                    ).map((x) => x.id),
                  })
                }
              />
            </View>
          ))
        )}
      </View>

      <View style={styles.controlActions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Edit emergency contact"
          onPress={() => navigation.navigate('EditProfile')}
          style={styles.editContactBtn}
        >
          <Pencil size={15} color={COLORS.textPrimary} />
          <Text style={styles.editContactText}>Edit Contact</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Regenerate QR access token"
          onPress={confirmRotateToken}
          style={styles.rotateBtn}
        >
          <RefreshCw size={15} color={COLORS.primary} />
          <Text style={styles.rotateText}>Regenerate QR Access Token</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.rotationHint}>
        Rotation invalidates responder access via the old token immediately, but cannot erase text
        already printed or saved on old copies.
      </Text>
    </Card>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Digital Medical ID"
        title="Emergency Medical Card"
        subtitle="Consent-controlled responder summary"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
        showsVerticalScrollIndicator={false}
      >
        <TwoCol left={previewColumn} right={controlsColumn} ratio={1} />
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) =>
  StyleSheet.create({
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
      paddingBottom: 112,
      maxWidth: 860,
      width: '100%',
      alignSelf: 'center',
    },
    scrollContentWide: {
      maxWidth: 1180,
      paddingHorizontal: SPACING.xl,
    },
    column: {
      gap: SPACING.md,
    },
    idCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: COLORS.border,
      ...SHADOWS.card,
    },
    idHeader: {
      backgroundColor: COLORS.navyPrimary,
      padding: SPACING.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    idHeaderText: {
      flex: 1,
      minWidth: 0,
    },
    idBrand: {
      color: COLORS.textInverse,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    idSub: {
      color: COLORS.textMutedOnDark,
      fontSize: 11,
      marginTop: 2,
    },
    bloodBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.dangerBg,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      gap: 4,
    },
    bloodBadgeText: {
      color: COLORS.danger,
      fontSize: 14,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    idBody: {
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    identityMeta: {
      flex: 1,
      minWidth: 0,
    },
    ageGender: {
      fontSize: 13,
      color: COLORS.textSecondary,
      marginTop: 2,
    },
    criticalBlock: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    criticalRow: {
      paddingVertical: 4,
    },
    criticalDivider: {
      height: 1,
      backgroundColor: COLORS.borderLight,
      marginVertical: 8,
    },
    criticalTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    criticalLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    criticalValue: {
      fontSize: 14,
      fontWeight: '600',
      color: COLORS.textPrimary,
      marginTop: 2,
    },
    qrBox: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: SPACING.md,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    qrPaperFrame: {
      padding: 8,
      backgroundColor: COLORS.qrPaper,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    qrCaption: {
      marginTop: SPACING.sm,
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    qrLocked: {
      alignItems: 'center',
      paddingVertical: SPACING.lg,
      gap: 8,
    },
    qrLockedText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textMuted,
      textAlign: 'center',
    },
    actionButtons: {
      flexDirection: 'row',
      gap: SPACING.md,
      flexWrap: 'wrap',
    },
    halfBtn: {
      flex: 1,
      minWidth: 140,
    },
    securityCard: {
      gap: SPACING.xs,
    },
    securityHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    securityNotice: {
      ...TYPOGRAPHY.body,
      fontSize: 13,
      marginBottom: SPACING.sm,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: SPACING.sm + 2,
      minHeight: 46,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      gap: SPACING.md,
    },
    switchLabelWrap: {
      flex: 1,
      minWidth: 0,
    },
    switchTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    switchSub: {
      fontSize: 12,
      color: COLORS.textMuted,
      marginTop: 2,
    },
    medSection: {
      marginTop: SPACING.sm,
      gap: 4,
    },
    emptyMeds: {
      fontSize: 12.5,
      color: COLORS.textMuted,
      paddingVertical: SPACING.xs,
    },
    controlActions: {
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    editContactBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 46,
      paddingVertical: SPACING.sm + 2,
      backgroundColor: COLORS.neutralBg,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.md,
    },
    editContactText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    rotateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 46,
      paddingVertical: SPACING.sm + 2,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
    },
    rotateText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.primary,
    },
    rotationHint: {
      fontSize: 12,
      color: COLORS.textMuted,
      lineHeight: 17,
      marginTop: SPACING.xs,
    },
  }),
);
