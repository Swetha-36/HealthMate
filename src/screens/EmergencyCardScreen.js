import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Linking,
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
  PhoneCall,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { profileService } from '../services/profileService';
import ScreenHeader from '../components/common/ScreenHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Avatar from '../components/profile/Avatar';

export default function EmergencyCardScreen({ navigation }) {
  const { profile, emergencySettings, refreshAll } = useAppData();
  const cardCaptureRef = useRef(null);
  const [busyAction, setBusyAction] = useState(null);

  const settings = useMemo(
    () =>
      emergencySettings || {
        consentGranted: true,
        includeEmergencyContact: true,
        includeAllergiesAndConditions: true,
        includeInstructions: true,
        accessToken: 'MC-EMG-DEFAULT',
      },
    [emergencySettings]
  );

  /**
   * Builds a strictly scoped, consent-gated QR payload.
   * Never exposes complete medical records, uploaded documents, address, or full medicine history.
   */
  const qrPayload = useMemo(() => {
    if (!settings.consentGranted || !profile) return null;

    const payload = {
      app: 'MediConnect',
      mode: 'AUTHORIZED_EMERGENCY_SCOPE',
      token: settings.accessToken,
      patientFirstName: (profile.fullName || 'Patient').split(' ')[0],
      bloodGroup: profile.bloodGroup || 'Unknown',
      ...(settings.includeAllergiesAndConditions
        ? {
            allergies: profile.allergies || 'None',
            conditions: profile.conditions || 'None',
          }
        : {}),
      ...(settings.includeEmergencyContact
        ? {
            emergencyContact: `${profile.emergencyContactName || ''} ${profile.emergencyContactPhone || ''}`.trim(),
          }
        : {}),
      fullRecordsAccess: 'REQUIRES_AUTHORIZED_PROVIDER_AUTH',
    };

    return JSON.stringify(payload);
  }, [profile, settings]);

  const updateConsentSetting = async (patch) => {
    await profileService.updateEmergencyCardSettings(patch);
    await refreshAll();
  };

  const handleRotateToken = async () => {
    await profileService.regenerateEmergencyToken();
    await refreshAll();
    Alert.alert(
      'Emergency Token Rotated',
      'A new emergency access token has been generated. Previously shared QR tokens are invalidated.'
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
          message: `MediConnect Emergency Card\nName: ${profile?.fullName}\nBlood Group: ${profile?.bloodGroup}\nAllergies: ${profile?.allergies || 'None'}\nConditions: ${profile?.conditions || 'None'}\nEmergency Contact: ${profile?.emergencyContactName} (${profile?.emergencyContactPhone})`,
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
          'Allow photo library access to save your Emergency Medical Card image.'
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
        'Your Emergency Medical Card image has been saved to your device photo gallery.'
      );
    } catch (err) {
      Alert.alert('Save Failed', err.message || 'Could not save emergency card image.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Emergency Medical Card"
        subtitle="Consent-protected rapid responder summary"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Capturable Emergency Card */}
        <View ref={cardCaptureRef} collapsable={false} style={styles.captureFrame}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardBrand}>MEDICONNECT • EMERGENCY ID</Text>
              <Text style={styles.cardSub}>Limited Emergency Responder View</Text>
            </View>
            <View style={styles.bloodBadge}>
              <Droplet size={15} color={COLORS.textInverse} />
              <Text style={styles.bloodBadgeText}>
                {profile?.bloodGroup || 'N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.cardBody}>
            <View style={styles.identityRow}>
              <Avatar
                uri={profile?.photoUri}
                name={profile?.fullName}
                size={64}
              />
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

            <View style={styles.criticalSection}>
              <View style={styles.criticalItem}>
                <View style={styles.criticalTitleRow}>
                  <AlertTriangle size={15} color={COLORS.danger} />
                  <Text style={styles.criticalLabel}>Known Allergies</Text>
                </View>
                <Text style={styles.criticalValue}>
                  {profile?.allergies || 'No known allergies'}
                </Text>
              </View>

              <View style={styles.criticalItem}>
                <View style={styles.criticalTitleRow}>
                  <HeartPulse size={15} color={COLORS.primary} />
                  <Text style={styles.criticalLabel}>Medical Conditions</Text>
                </View>
                <Text style={styles.criticalValue}>
                  {profile?.conditions || 'None recorded'}
                </Text>
              </View>

              <View style={styles.criticalItem}>
                <Text style={styles.criticalLabel}>Emergency Contact</Text>
                <Text style={styles.criticalValue}>
                  {profile?.emergencyContactName || 'Not set'}
                  {profile?.emergencyContactRelation
                    ? ` (${profile.emergencyContactRelation})`
                    : ''}
                  {profile?.emergencyContactPhone
                    ? ` • ${profile.emergencyContactPhone}`
                    : ''}
                </Text>
              </View>

              {profile?.emergencyInstructions ? (
                <View style={styles.criticalItem}>
                  <Text style={styles.criticalLabel}>
                    Important Medical Instructions
                  </Text>
                  <Text style={styles.criticalValue}>
                    {profile.emergencyInstructions}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Scoped QR Section */}
            <View style={styles.qrBox}>
              {qrPayload ? (
                <>
                  <QRCode
                    value={qrPayload}
                    size={132}
                    color={COLORS.textPrimary}
                    backgroundColor={COLORS.surface}
                  />
                  <Text style={styles.qrCaption}>
                    Authorized Emergency Token: {settings.accessToken}
                  </Text>
                </>
              ) : (
                <View style={styles.qrLocked}>
                  <Lock size={28} color={COLORS.textMuted} />
                  <Text style={styles.qrLockedText}>
                    Emergency QR Access is Paused by Patient
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionButtons}>
          <Button
            title="Share Card"
            icon={<Share2 size={16} color={COLORS.textInverse} />}
            loading={busyAction === 'share'}
            onPress={handleShareCard}
            style={styles.halfBtn}
          />
          <Button
            title="Save Image"
            variant="secondary"
            icon={<Download size={16} color={COLORS.textInverse} />}
            loading={busyAction === 'save'}
            onPress={handleSaveCard}
            style={styles.halfBtn}
          />
        </View>

        {profile?.emergencyContactPhone ? (
          <Button
            title={`Call ${profile.emergencyContactName || 'Emergency Contact'}`}
            variant="outline"
            icon={<PhoneCall size={16} color={COLORS.primary} />}
            onPress={handleCallEmergencyContact}
            style={styles.callBtn}
          />
        ) : null}

        {/* Consent & Privacy Controls */}
        <Card style={styles.securityCard}>
          <View style={styles.securityHeader}>
            <ShieldCheck size={20} color={COLORS.primary} />
            <Text style={TYPOGRAPHY.h3}>QR Privacy & Consent Controls</Text>
          </View>
          <Text style={styles.securityNotice}>
            For your safety, this QR code never exposes your complete medical records,
            uploaded reports, or home address. Full record access requires explicit
            authorized responder authentication.
          </Text>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.switchTitle}>Enable Emergency QR Access</Text>
              <Text style={styles.switchSub}>Patient consent for limited QR summary</Text>
            </View>
            <Switch
              value={settings.consentGranted}
              onValueChange={(v) => updateConsentSetting({ consentGranted: v })}
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.surface}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.switchTitle}>Include Allergies & Conditions</Text>
            </View>
            <Switch
              value={settings.includeAllergiesAndConditions}
              onValueChange={(v) =>
                updateConsentSetting({ includeAllergiesAndConditions: v })
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.surface}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.switchTitle}>Include Emergency Contact</Text>
            </View>
            <Switch
              value={settings.includeEmergencyContact}
              onValueChange={(v) =>
                updateConsentSetting({ includeEmergencyContact: v })
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondary }}
              thumbColor={COLORS.surface}
            />
          </View>

          <TouchableOpacity onPress={handleRotateToken} style={styles.rotateBtn}>
            <RefreshCw size={15} color={COLORS.primary} />
            <Text style={styles.rotateText}>Regenerate QR Access Token</Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  captureFrame: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
  },
  cardHeader: {
    backgroundColor: COLORS.primary,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardBrand: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  cardSub: {
    color: '#D5E9F2',
    fontSize: 11,
    marginTop: 2,
  },
  bloodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.danger,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  bloodBadgeText: {
    color: COLORS.textInverse,
    fontSize: 15,
    fontWeight: '700',
  },
  cardBody: {
    padding: SPACING.lg,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  identityMeta: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  ageGender: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  criticalSection: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  criticalItem: {},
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
    letterSpacing: 0.3,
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
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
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
  },
  actionButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  halfBtn: {
    flex: 1,
  },
  callBtn: {
    marginBottom: SPACING.xl,
  },
  securityCard: {
    marginBottom: SPACING.lg,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  securityNotice: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    marginBottom: SPACING.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  switchLabelWrap: {
    flex: 1,
    marginRight: SPACING.md,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  switchSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  rotateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.sm,
  },
  rotateText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
