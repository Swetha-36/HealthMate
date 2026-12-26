import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Droplet,
  Edit3,
  HeartPulse,
  History,
  Lock,
  Phone,
  Pill,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { familyService, PERMISSION_SCOPES } from '../services/familyService';
import { formatDisplayDate, formatTimestamp } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import TimelineItem from '../components/dashboard/TimelineItem';
import MedicineCard from '../components/medicines/MedicineCard';
import SnoozeModal from '../components/medicines/SnoozeModal';
import ProfileAvatar from '../components/profile/ProfileAvatar';
import FamilyPermissionRow from '../components/family/FamilyPermissionRow';

export default function FamilyMemberDetailScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { familySnapshot, homeCareBookings, refreshAll } = useAppData();
  const memberId = route?.params?.memberId;

  const memberItem = useMemo(
    () => (familySnapshot?.members || []).find((m) => m.id === memberId) || null,
    [familySnapshot, memberId]
  );

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);

  if (!memberItem) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Member Profile" onBack={() => navigation.goBack()} />
        <View style={styles.emptyWrap}>
          <EmptyState
            title="Member not found"
            message="This family member record may have been removed."
            actionTitle="Back to Family Hub"
            onAction={() => navigation.goBack()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const {
    profile,
    relationship,
    role,
    patientId,
    permissions,
    accessFlags,
    activeMedicines = [],
    todaySchedule = [],
    adherence,
  } = memberItem;

  const isPrimarySelf = patientId === 'patient_primary';

  const handlePermissionToggle = async (key, value) => {
    try {
      await familyService.updateMemberPermissions(patientId, { [key]: value });
      await refreshAll();
    } catch (err) {
      Alert.alert('Permission Update Failed', err.message || 'Could not save permission.');
    }
  };

  const handleDoseAction = async (dose, action, delayMinutes) => {
    try {
      await familyService.recordFamilyDoseAction({ dose, action, delayMinutes });
      await refreshAll();
    } catch (err) {
      Alert.alert('Permission Required', err.message || 'Cannot modify this dose.');
    }
  };

  const handleSnoozeSelect = async (minutes) => {
    if (!snoozeDose) return;
    const target = snoozeDose;
    setSnoozeDose(null);
    await handleDoseAction(target, 'Snooze', minutes);
  };

  const handleRemoveMember = async () => {
    setRemoving(true);
    try {
      await familyService.removeFamilyMember(memberItem.id);
      setConfirmRemove(false);
      await refreshAll();
      navigation.goBack();
    } catch (err) {
      setConfirmRemove(false);
      Alert.alert('Cannot Remove Member', err.message || 'Removal failed.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={`${relationship} • ${role}`}
        title={profile?.fullName || 'Family Member'}
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('AddFamilyMember', { memberId: memberItem.id })
            }
            style={styles.editChipBtn}
            accessibilityRole="button"
          >
            <Edit3 size={ICON_SIZES.sm} color={COLORS.primary} />
            <Text style={styles.editChipText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Member Identity Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <ProfileAvatar uri={profile?.photoUri} name={profile?.fullName} size={66} />
            <View style={styles.heroMeta}>
              <Text style={styles.heroName}>{profile?.fullName}</Text>
              <Text style={styles.heroSub}>
                {relationship} • {role}
                {accessFlags.viewProfile && profile?.age !== null && profile?.age !== undefined
                  ? ` • ${profile.age} yrs`
                  : ''}
              </Text>
              {accessFlags.viewEmergencyCard && profile?.bloodGroup ? (
                <View style={styles.bloodBadge}>
                  <Droplet size={12} color={COLORS.danger} />
                  <Text style={styles.bloodBadgeText}>
                    Blood Group {profile.bloodGroup}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {accessFlags.viewMedicines && adherence ? (
            <View style={styles.adherenceBarRow}>
              <Text style={styles.adherenceCaption}>
                7-Day Adherence: {adherence.adherencePercentage}% ({adherence.taken}/
                {adherence.totalDue} doses)
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('MedicineHistory', {
                    patientId,
                    patientName: profile?.fullName,
                  })
                }
                style={styles.historyPill}
              >
                <History size={13} color={COLORS.textPrimary} />
                <Text style={styles.historyPillText}>History</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Patient Profile & Emergency Details (Scoped) */}
        <Text style={styles.sectionTitle}>Patient Profile & Emergency Info</Text>
        {accessFlags.viewProfile || accessFlags.viewEmergencyCard ? (
          <Card style={styles.detailCard}>
            {accessFlags.viewProfile ? (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Date of Birth</Text>
                  <Text style={styles.infoValue}>
                    {formatDisplayDate(profile?.dateOfBirth) || 'Not specified'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Phone</Text>
                  <Text style={styles.infoValue}>{profile?.phone || 'Not provided'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Vitals</Text>
                  <Text style={styles.infoValue}>
                    {profile?.height ? `${profile.height} cm` : '—'} •{' '}
                    {profile?.weight ? `${profile.weight} kg` : '—'}
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.restrictedInline}>
                <Lock size={14} color={COLORS.warningText} />
                <Text style={styles.restrictedInlineText}>
                  Personal contact & vitals hidden by consent settings
                </Text>
              </View>
            )}

            {accessFlags.viewEmergencyCard ? (
              <>
                <View style={styles.divider} />
                <View style={styles.clinicalLine}>
                  <AlertTriangle size={15} color={COLORS.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicalLabel}>Allergies</Text>
                    <Text style={styles.clinicalVal}>
                      {profile?.allergies || 'No known allergies'}
                    </Text>
                  </View>
                </View>
                <View style={styles.clinicalLine}>
                  <HeartPulse size={15} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicalLabel}>Existing Conditions</Text>
                    <Text style={styles.clinicalVal}>
                      {profile?.conditions || 'None recorded'}
                    </Text>
                  </View>
                </View>
                <View style={styles.clinicalLine}>
                  <Phone size={15} color={COLORS.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicalLabel}>Emergency Contact</Text>
                    <Text style={styles.clinicalVal}>
                      {profile?.emergencyContactName || 'Not set'}
                      {profile?.emergencyContactRelation
                        ? ` (${profile.emergencyContactRelation})`
                        : ''}
                      {profile?.emergencyContactPhone
                        ? ` • ${profile.emergencyContactPhone}`
                        : ''}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.restrictedInline}>
                <Lock size={14} color={COLORS.warningText} />
                <Text style={styles.restrictedInlineText}>
                  Emergency card & allergies restricted
                </Text>
              </View>
            )}
          </Card>
        ) : (
          <Card variant="tinted" style={styles.detailCard}>
            <View style={styles.restrictedInline}>
              <Lock size={16} color={COLORS.warningText} />
              <Text style={styles.restrictedInlineText}>
                Patient profile and emergency information are restricted under current consent.
              </Text>
            </View>
          </Card>
        )}

        {/* Family Member Medicines & Daily Schedule */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Medicines & Today&apos;s Schedule</Text>
          {accessFlags.manageMedicines ? (
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('AddMedicine', {
                  patientId,
                  patientName: profile?.fullName,
                })
              }
              style={styles.inlineAddMedBtn}
            >
              <Plus size={14} color={COLORS.textInverse} />
              <Text style={styles.inlineAddMedText}>Add Medicine</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!accessFlags.viewMedicines ? (
          <Card variant="tinted" style={styles.detailCard}>
            <View style={styles.restrictedInline}>
              <Lock size={16} color={COLORS.warningText} />
              <Text style={styles.restrictedInlineText}>
                Medicine schedules and intake logs are private. Enable &quot;View Medicine Schedule
                &amp; Adherence&quot; below only with this patient&apos;s explicit consent.
              </Text>
            </View>
          </Card>
        ) : (
          <>
            {todaySchedule.length === 0 ? (
              <Card style={styles.detailCard}>
                <Text style={TYPOGRAPHY.body}>No doses scheduled today for {profile?.fullName}.</Text>
              </Card>
            ) : (
              todaySchedule.map((dose, idx) =>
                accessFlags.manageMedicines ? (
                  <TimelineItem
                    key={dose.doseKey}
                    dose={dose}
                    isLast={idx === todaySchedule.length - 1}
                    onMarkTaken={() => handleDoseAction(dose, 'Taken')}
                    onMarkSkipped={() => handleDoseAction(dose, 'Skipped')}
                    onRemindLater={() => setSnoozeDose(dose)}
                    onPressMedicine={() =>
                      navigation.navigate('MedicineDetails', { medicineId: dose.medicineId })
                    }
                  />
                ) : (
                  <Card key={dose.doseKey} style={styles.readOnlyDoseCard}>
                    <View style={styles.readOnlyDoseRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={TYPOGRAPHY.h3}>{dose.medicineName}</Text>
                        <Text style={TYPOGRAPHY.caption}>{dose.dosage}</Text>
                      </View>
                      <StatusBadge label={dose.displayStatus} showDot />
                    </View>
                  </Card>
                )
              )
            )}

            {activeMedicines.length === 0 ? (
              <EmptyState
                icon={<Pill size={ICON_SIZES.lg} color={COLORS.primary} />}
                title="No active medicines"
                message={
                  accessFlags.manageMedicines
                    ? `Add medicines prescribed for ${profile?.fullName}.`
                    : 'No active medicines recorded.'
                }
                actionTitle={accessFlags.manageMedicines ? 'Add Medicine' : undefined}
                onAction={
                  accessFlags.manageMedicines
                    ? () =>
                        navigation.navigate('AddMedicine', {
                          patientId,
                          patientName: profile?.fullName,
                        })
                    : undefined
                }
              />
            ) : (
              activeMedicines.map((med) => (
                <MedicineCard
                  key={med.id}
                  medicine={med}
                  onPress={() =>
                    navigation.navigate('MedicineDetails', { medicineId: med.id })
                  }
                />
              ))
            )}
          </>
        )}

        {/* Access & Permission Management */}
        <Text style={styles.sectionTitle}>Access & Permission Management</Text>
        <Card style={styles.detailCard}>
          <View style={styles.permTopHeader}>
            <ShieldCheck size={18} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={TYPOGRAPHY.h3}>Patient Consent Active</Text>
              <Text style={TYPOGRAPHY.caption}>
                {permissions?.lastReviewedAt
                  ? `Last updated ${formatTimestamp(permissions.lastReviewedAt)}`
                  : 'Explicit scope controls'}
              </Text>
            </View>
            <Switch
              value={Boolean(permissions?.consentGranted)}
              disabled={isPrimarySelf}
              onValueChange={(v) => handlePermissionToggle('consentGranted', v)}
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
              thumbColor={COLORS.primary}
            />
          </View>

          {isPrimarySelf ? (
            <Text style={styles.selfNotice}>
              This is your primary patient account. Self-access remains active.
            </Text>
          ) : null}

          {PERMISSION_SCOPES.map((scope, idx) => (
            <FamilyPermissionRow
              key={scope.key}
              scope={scope}
              value={Boolean(permissions?.consentGranted && permissions?.[scope.key])}
              disabled={isPrimarySelf || !permissions?.consentGranted}
              onValueChange={(v) => handlePermissionToggle(scope.key, v)}
              isLast={idx === PERMISSION_SCOPES.length - 1}
            />
          ))}
        </Card>

        {/* Actions */}
        <View style={styles.actionsStack}>
          {!isPrimarySelf ? (() => {
            const memberActiveCare = (homeCareBookings || []).find(
              (b) =>
                b.familyMemberId === memberItem.id &&
                b.status !== 'completed' &&
                b.status !== 'cancelled'
            );
            return (
              <Card variant="tinted" style={styles.detailCard}>
                <View style={styles.permTopHeader}>
                  <UserCheck size={18} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>
                      {memberActiveCare ? 'Live Care Shift Active' : 'Home Care & Companions'}
                    </Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {memberActiveCare
                        ? `${memberActiveCare.providerName} · ${memberActiveCare.latestLog?.title || memberActiveCare.status}`
                        : `Verified caretaker, nurse, physio, or hospital escort for ${profile?.fullName?.split(/\s+/)[0] || 'member'}`}
                    </Text>
                  </View>
                </View>
                <SecondaryButton
                  title={
                    memberActiveCare
                      ? 'Open Live Care Log'
                      : 'Book Caretaker / Hospital Companion'
                  }
                  icon={<UserCheck size={15} color={COLORS.primary} />}
                  onPress={() =>
                    navigation.navigate('HomeHealthcare', {
                      initialTab: memberActiveCare ? 'live' : 'find',
                      recipientFamilyMemberId: memberItem.id,
                      patientName: profile?.fullName,
                    })
                  }
                />
              </Card>
            );
          })() : null}
          {!isPrimarySelf ? (
            <SecondaryButton
              title="Recovery at Home Checklist"
              icon={<HeartPulse size={16} color={COLORS.primary} />}
              onPress={() => navigation.navigate('RecoveryAtHome')}
            />
          ) : null}
          {!isPrimarySelf ? (
            <SecondaryButton
              title={`Order Medicines for ${profile?.fullName?.split(/\s+/)[0] || 'Member'}`}
              icon={<ShoppingBag size={16} color={COLORS.primary} />}
              onPress={() =>
                navigation.navigate('Pharmacy', {
                  recipientFamilyMemberId: memberItem.id,
                  recipientName: profile?.fullName,
                })
              }
            />
          ) : null}
          <SecondaryButton
            title="Edit Member Profile"
            icon={<Edit3 size={16} color={COLORS.primary} />}
            onPress={() =>
              navigation.navigate('AddFamilyMember', { memberId: memberItem.id })
            }
          />

          {!isPrimarySelf ? (
            <PrimaryButton
              title="Remove Family Member"
              danger
              icon={<Trash2 size={16} color={COLORS.textInverse} />}
              onPress={() => setConfirmRemove(true)}
            />
          ) : null}
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={confirmRemove}
        title="Remove Family Member"
        message={`Are you sure you want to remove ${profile?.fullName} from Family Hub? This deletes their separate family profile, permissions, and member-scoped medicine schedules on this device.`}
        confirmLabel={removing ? 'Removing...' : 'Remove Member'}
        onConfirm={handleRemoveMember}
        onCancel={() => setConfirmRemove(false)}
      />

      <SnoozeModal
        visible={Boolean(snoozeDose)}
        dose={snoozeDose}
        onSelectDelay={handleSnoozeSelect}
        onCancel={() => setSnoozeDose(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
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
  emptyWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  editChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  editChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  heroCard: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
    ...SHADOWS.card,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  heroMeta: {
    flex: 1,
  },
  heroName: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textOnDark,
  },
  heroSub: {
    fontSize: 13,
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
    gap: 4,
  },
  bloodBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  adherenceBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyMuted,
    gap: 8,
  },
  adherenceCaption: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.tealOnDark,
    flex: 1,
  },
  historyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  historyPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionTitle: {
    ...TYPOGRAPHY.overline,
    marginBottom: SPACING.sm,
    marginLeft: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  inlineAddMedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.navyPrimary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  inlineAddMedText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  detailCard: {
    marginBottom: SPACING.xl,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: SPACING.md,
  },
  infoLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
  infoValue: {
    ...TYPOGRAPHY.bodyMedium,
    textAlign: 'right',
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
  clinicalLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: SPACING.sm + 2,
  },
  clinicalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  clinicalVal: {
    ...TYPOGRAPHY.bodyMedium,
    marginTop: 2,
  },
  restrictedInline: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  restrictedInlineText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.warningText,
    fontWeight: '600',
    lineHeight: 18,
  },
  readOnlyDoseCard: {
    marginBottom: SPACING.md,
  },
  readOnlyDoseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  permTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  selfNotice: {
    fontSize: 12,
    color: COLORS.secondaryDark,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.sm,
    marginTop: SPACING.sm,
  },
  actionsStack: {
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
}));
