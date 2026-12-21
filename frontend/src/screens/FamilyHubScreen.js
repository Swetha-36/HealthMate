import { useGuideHighlight } from '../hooks/useGuidedSections';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  BellRing,
  Lock,
  Pill,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { familyService } from '../services/familyService';
import { formatTime12h, toLocalDateString } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import SkeletonLoader from '../components/common/SkeletonLoader';
import StatusBadge from '../components/common/StatusBadge';
import HealthMetric from '../components/dashboard/HealthMetric';
import TimelineItem from '../components/dashboard/TimelineItem';
import SnoozeModal from '../components/medicines/SnoozeModal';
import FamilyMemberCard from '../components/family/FamilyMemberCard';
import FamilyAlertCard from '../components/family/FamilyAlertCard';

const HUB_TABS = [
  { key: 'members', label: 'Members' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'alerts', label: 'Alerts' },
];

const SCHEDULE_STATUS_FILTERS = [
  'All',
  'Pending',
  'Upcoming',
  'Taken',
  'Snoozed',
  'Skipped',
  'Missed',
];

export default function FamilyHubScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const highlight = useGuideHighlight('FamilyHub');
  const { familySnapshot, loading, error, refreshAll } = useAppData();

  const [activeTab, setActiveTab] = useState('members');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('All');
  const [refreshing, setRefreshing] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  };

  const {
    family,
    members = [],
    schedule = [],
    missedSchedule = [],
    alerts = [],
    summary = {},
  } = familySnapshot || {};

  const filteredSchedule = useMemo(() => {
    const combined =
      statusFilter === 'Missed'
        ? missedSchedule
        : statusFilter === 'All'
          ? [...schedule, ...missedSchedule]
          : schedule;

    return combined.filter((dose) => {
      const matchesMember =
        selectedMemberFilter === 'ALL' || dose.patientId === selectedMemberFilter;
      const matchesStatus =
        statusFilter === 'All' || dose.displayStatus === statusFilter;
      return matchesMember && matchesStatus;
    });
  }, [schedule, missedSchedule, selectedMemberFilter, statusFilter]);

  const handleDoseAction = async (dose, action, delayMinutes) => {
    try {
      await familyService.recordFamilyDoseAction({ dose, action, delayMinutes });
      await refreshAll();
    } catch (err) {
      Alert.alert('Permission Required', err.message || 'Unable to update dose.');
    }
  };

  const handleOpenSnooze = (dose) => {
    if (!dose?.canManage) {
      Alert.alert(
        'View-Only Permission',
        `You only have view access for ${dose.patientName}. Enable "Manage Medicines & Log Doses" in their Family Access Settings first.`
      );
      return;
    }
    setSnoozeDose(dose);
  };

  const handleSnoozeSelect = async (minutes) => {
    if (!snoozeDose) return;
    const target = snoozeDose;
    setSnoozeDose(null);
    await handleDoseAction(target, 'Snooze', minutes);
  };

  const progressPct = summary.adherencePct || 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Family Care Circle"
        title="Family Hub"
        subtitle={
          family?.name
            ? `${family.name} • ${summary.memberCount || 0} members`
            : 'Coordinate care across family profiles'
        }
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('AddFamilyMember')}
            style={[styles.addBtn, highlight(0)]}
            accessibilityRole="button"
            accessibilityLabel="Add family member"
          >
            <Plus size={ICON_SIZES.sm + 1} color={COLORS.textInverse} />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading && members.length === 0 ? (
          <SkeletonLoader rows={4} />
        ) : error ? (
          <EmptyState
            icon={<AlertTriangle size={ICON_SIZES.lg} color={COLORS.danger} />}
            title="Unable to Load Family Hub"
            message={error}
            actionTitle="Try Again"
            onAction={handleRefresh}
          />
        ) : (
          <>
            {/* 1. Family Health Overview Banner */}
            <View style={styles.overviewBanner}>
              <View style={styles.metricsRow}>
                <HealthMetric
                  label="Members"
                  value={summary.memberCount || 0}
                  accentColor={COLORS.textOnDark}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Doses Today"
                  value={summary.scheduledToday || 0}
                  accentColor={COLORS.textOnDark}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Taken"
                  value={summary.takenToday || 0}
                  accentColor={COLORS.tealProgress}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Alerts"
                  value={summary.alertsCount || 0}
                  accentColor={
                    summary.alertsCount > 0 ? COLORS.pinkOnDark : COLORS.textMutedOnDark
                  }
                  labelColor={COLORS.textMutedOnDark}
                />
              </View>

              <View style={styles.progressWrap}>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
                </View>
                <View style={styles.progressMetaRow}>
                  <Text style={styles.progressLabel}>
                    {progressPct}% of permitted family doses taken today
                  </Text>
                  {summary.restrictedMembersCount > 0 ? (
                    <View style={styles.privacyPill}>
                      <Lock size={11} color={COLORS.tealOnDark} />
                      <Text style={styles.privacyPillText}>
                        {summary.restrictedMembersCount} scoped
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Privacy Principle Banner */}
            <View style={styles.consentBanner}>
              <ShieldCheck size={16} color={COLORS.secondaryDark} />
              <Text style={styles.consentText}>
                Explicit patient consent controls every profile, schedule, and alert. Admin status
                never unlocks restricted medical records automatically.
              </Text>
            </View>

            {/* Section Switcher Tabs */}
            <View style={styles.tabsWrap}>
              {HUB_TABS.map((tab) => {
                const active = activeTab === tab.key;
                const badgeCount =
                  tab.key === 'alerts' && alerts.length > 0 ? alerts.length : null;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setActiveTab(tab.key)}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {tab.label}
                    </Text>
                    {badgeCount !== null ? (
                      <View
                        style={[
                          styles.tabBadge,
                          active ? styles.tabBadgeOnDark : styles.tabBadgeAlert,
                        ]}
                      >
                        <Text
                          style={[
                            styles.tabBadgeText,
                            active ? styles.tabBadgeTextOnDark : styles.tabBadgeTextAlert,
                          ]}
                        >
                          {badgeCount}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* TAB 1: Family Member Cards */}
            {activeTab === 'members' ? (
              members.length === 0 ? (
                <EmptyState
                  icon={<Users size={ICON_SIZES.lg} color={COLORS.primary} />}
                  title="No family members yet"
                  message="Add family members to manage patient profiles, explicit access permissions, and medicine schedules."
                  actionTitle="Add Family Member"
                  onAction={() => navigation.navigate('AddFamilyMember')}
                />
              ) : (
                <View>
                  {members.map((item) => (
                    <FamilyMemberCard
                      key={item.id}
                      item={item}
                      onPress={() =>
                        navigation.navigate('FamilyMemberDetail', {
                          memberId: item.id,
                        })
                      }
                    />
                  ))}
                </View>
              )
            ) : null}

            {/* TAB 2: Family Medicine Schedule */}
            {activeTab === 'schedule' ? (
              <View>
                {/* Member Filter Strip */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  <TouchableOpacity
                    onPress={() => setSelectedMemberFilter('ALL')}
                    style={[
                      styles.filterChip,
                      selectedMemberFilter === 'ALL' && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        selectedMemberFilter === 'ALL' && styles.filterChipTextActive,
                      ]}
                    >
                      All Permitted
                    </Text>
                  </TouchableOpacity>

                  {members.map((m) => {
                    const active = selectedMemberFilter === m.patientId;
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => setSelectedMemberFilter(m.patientId)}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                          ]}
                        >
                          {m.profile?.fullName?.split(' ')[0] || m.relationship}
                          {!m.accessFlags.viewMedicines ? ' (Locked)' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Status Filter Chips (Taken, Pending, Upcoming, Snoozed, Skipped, Missed) */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {SCHEDULE_STATUS_FILTERS.map((st) => {
                    const active = statusFilter === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        onPress={() => setStatusFilter(st)}
                        style={[styles.statusChip, active && styles.statusChipActive]}
                      >
                        <Text
                          style={[
                            styles.statusChipText,
                            active && styles.statusChipTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {selectedMemberFilter !== 'ALL' &&
                !members.find((m) => m.patientId === selectedMemberFilter)?.accessFlags
                  .viewMedicines ? (
                  <Card variant="tinted" style={styles.lockedCard}>
                    <View style={styles.lockedRow}>
                      <Lock size={18} color={COLORS.warningText} />
                      <View style={styles.lockedTextCol}>
                        <Text style={TYPOGRAPHY.h3}>Medicine Schedule Restricted</Text>
                        <Text style={styles.lockedSub}>
                          This member has not granted medicine viewing permission. Open their
                          profile to review consent scopes.
                        </Text>
                      </View>
                    </View>
                  </Card>
                ) : filteredSchedule.length === 0 ? (
                  <EmptyState
                    icon={<Pill size={ICON_SIZES.lg} color={COLORS.primary} />}
                    title={`No ${statusFilter === 'All' ? '' : `${statusFilter.toLowerCase()} `}doses`}
                    message={
                      statusFilter === 'Missed'
                        ? 'No unconfirmed missed doses from yesterday across permitted family profiles.'
                        : 'Scheduled family doses will appear here based on active medicines and permissions.'
                    }
                  />
                ) : (
                  filteredSchedule.map((dose, idx) => (
                    <View key={`${dose.doseKey}_${dose.date}`} style={styles.doseBlock}>
                      <View style={styles.doseOwnerRow}>
                        <Text style={styles.doseOwnerText}>
                          {dose.patientName} ({dose.relationship})
                          {dose.date !== toLocalDateString(new Date())
                            ? ` • Yesterday (${formatTime12h(dose.scheduledTime)})`
                            : ''}
                        </Text>
                        {!dose.canManage ? (
                          <View style={styles.viewOnlyBadge}>
                            <Lock size={11} color={COLORS.textMuted} />
                            <Text style={styles.viewOnlyText}>View-only</Text>
                          </View>
                        ) : null}
                      </View>

                      {dose.canManage ? (
                        <TimelineItem
                          dose={dose}
                          isLast={idx === filteredSchedule.length - 1}
                          onMarkTaken={() => handleDoseAction(dose, 'Taken')}
                          onMarkSkipped={() => handleDoseAction(dose, 'Skipped')}
                          onRemindLater={() => handleOpenSnooze(dose)}
                          onPressMedicine={() =>
                            navigation.navigate('MedicineDetails', {
                              medicineId: dose.medicineId,
                            })
                          }
                        />
                      ) : (
                        <Card style={styles.readOnlyDoseCard}>
                          <View style={styles.readOnlyDoseTop}>
                            <View style={{ flex: 1 }}>
                              <Text style={TYPOGRAPHY.h3}>{dose.medicineName}</Text>
                              <Text style={TYPOGRAPHY.caption}>
                                {dose.dosage} • {formatTime12h(dose.scheduledTime)}
                              </Text>
                            </View>
                            <StatusBadge label={dose.displayStatus} showDot />
                          </View>
                        </Card>
                      )}
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {/* TAB 3: Family Health Alerts */}
            {activeTab === 'alerts' ? (
              alerts.length === 0 ? (
                <EmptyState
                  icon={<BellRing size={ICON_SIZES.lg} color={COLORS.primary} />}
                  title="No active family alerts"
                  message="Missed, snoozed, and due medicine alerts for permitted family members appear here."
                />
              ) : (
                <View>
                  {alerts.map((alert) => (
                    <FamilyAlertCard
                      key={alert.id}
                      alert={alert}
                      onMarkTaken={(dose) => handleDoseAction(dose, 'Taken')}
                      onSnooze={(dose) => handleOpenSnooze(dose)}
                      onPressMember={() => {
                        const target = members.find((m) => m.patientId === alert.patientId);
                        if (target) {
                          navigation.navigate('FamilyMemberDetail', { memberId: target.id });
                        }
                      }}
                    />
                  ))}
                </View>
              )
            ) : null}
          </>
        )}
      </ScrollView>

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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.navyPrimary,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  addBtnText: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '600',
  },
  overviewBanner: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressWrap: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyMuted,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.navyMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: COLORS.tealProgress,
  },
  progressMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.tealOnDark,
    flex: 1,
  },
  privacyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.navyMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  privacyPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.tealOnDark,
  },
  consentBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.secondaryDark,
    lineHeight: 17,
    fontWeight: '500',
  },
  tabsWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: SPACING.lg,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  tabBtnActive: {
    backgroundColor: COLORS.navyPrimary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
  },
  tabBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeAlert: {
    backgroundColor: COLORS.dangerBg,
  },
  tabBadgeOnDark: {
    backgroundColor: COLORS.navyMuted,
  },
  tabBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tabBadgeTextAlert: {
    color: COLORS.danger,
  },
  tabBadgeTextOnDark: {
    color: COLORS.textInverse,
  },
  chipRow: {
    paddingBottom: SPACING.md,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.textInverse,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
  },
  statusChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  statusChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  statusChipTextActive: {
    color: COLORS.secondaryDark,
    fontWeight: '700',
  },
  lockedCard: {
    padding: SPACING.lg,
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  lockedTextCol: {
    flex: 1,
  },
  lockedSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  doseBlock: {
    marginBottom: SPACING.sm,
  },
  doseOwnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  doseOwnerText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navySecondary,
  },
  viewOnlyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  viewOnlyText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  readOnlyDoseCard: {
    marginBottom: SPACING.md,
    padding: SPACING.md,
  },
  readOnlyDoseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
}));
