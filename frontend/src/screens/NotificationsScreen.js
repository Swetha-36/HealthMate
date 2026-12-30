import { FocusBanner, focusedRows } from '../components/medmini/VoiceTools';
import { useGuideHighlight } from '../hooks/useGuidedSections';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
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
  Bell,
  Calendar,
  CheckCheck,
  FileText,
  Pill,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { notificationService } from '../services/notificationService';
import { formatTimestamp } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';
import PrimaryButton from '../components/common/PrimaryButton';

const CATEGORIES = [
  'All',
  'Medicines',
  'Appointments',
  'Health records',
  'Important alerts',
];

const useGetNotificationVisual = createThemedStyles(({ COLORS }) => function getNotificationVisual(type) {
  switch (type) {
    case 'MISSED_DOSE':
      return {
        icon: <AlertTriangle size={ICON_SIZES.sm + 2} color={COLORS.danger} />,
        bg: COLORS.dangerBg,
        tag: 'Important alert',
      };
    case 'APPOINTMENT_REMINDER':
      return {
        icon: <Calendar size={ICON_SIZES.sm + 2} color={COLORS.primary} />,
        bg: COLORS.primaryLight,
        tag: 'Appointment',
      };
    case 'HEALTH_RECORD':
      return {
        icon: <FileText size={ICON_SIZES.sm + 2} color={COLORS.secondaryDark} />,
        bg: COLORS.secondaryLight,
        tag: 'Health record',
      };
    case 'PROFILE':
      return {
        icon: <UserCheck size={ICON_SIZES.sm + 2} color={COLORS.primary} />,
        bg: COLORS.primaryLight,
        tag: 'Profile',
      };
    default:
      return {
        icon: <Pill size={ICON_SIZES.sm + 2} color={COLORS.primary} />,
        bg: COLORS.primaryLight,
        tag: 'Medicine',
      };
  }
});

export default function NotificationsScreen({ navigation, route }) {
  const focusId = route?.params?.focusId;
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const getNotificationVisual = useGetNotificationVisual();
  const styles = useStyles();
  const highlight = useGuideHighlight('Notifications');
  const {
    notifications,
    preferences,
    unreadNotificationsCount,
    notificationPermission,
    requestNotificationAccess,
    updatePreferences,
    refreshAll,
  } = useAppData();

  const [activeCategory, setActiveCategory] = useState('All');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [prefsVisible, setPrefsVisible] = useState(false);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (unreadOnly && n.read) return false;
      if (activeCategory === 'Medicines') {
        return n.type === 'MEDICINE_REMINDER' || n.type === 'MISSED_DOSE';
      }
      if (activeCategory === 'Appointments') {
        return n.type === 'APPOINTMENT_REMINDER';
      }
      if (activeCategory === 'Health records') {
        return n.type === 'HEALTH_RECORD';
      }
      if (activeCategory === 'Important alerts') {
        return n.type === 'MISSED_DOSE' || n.type === 'PROFILE';
      }
      return true;
    });
  }, [notifications, activeCategory, unreadOnly]);

  const handleOpenNotification = async (item) => {
    if (!item.read) {
      await notificationService.markAsRead(item.id);
      await refreshAll();
    }

    if (item.type === 'APPOINTMENT_REMINDER') {
      navigation.navigate('MainTabs', { screen: 'Appointments' });
    } else if (item.type === 'HEALTH_RECORD') {
      navigation.navigate('MainTabs', { screen: 'HealthRecords' });
    } else if (item.type === 'PROFILE') {
      navigation.navigate('MainTabs', { screen: 'Profile' });
    } else if (item.relatedId) {
      navigation.navigate('MedicineDetails', { medicineId: item.relatedId });
    }
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
    await refreshAll();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Notifications"
        subtitle={`${unreadNotificationsCount} unread alert(s)`}
        onBack={() => navigation.goBack()}
        rightAction={
          <View style={styles.headerActions}>
            {unreadNotificationsCount > 0 ? (
              <TouchableOpacity
                onPress={handleMarkAllRead}
                style={styles.markAllBtn}
                accessibilityRole="button"
              >
                <CheckCheck size={15} color={COLORS.primary} />
                <Text style={styles.markAllText}>Read all</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => setPrefsVisible(true)}
              style={[styles.prefsBtn, highlight(0)]}
              accessibilityRole="button"
              accessibilityLabel="Notification preferences"
            >
              <SlidersHorizontal size={ICON_SIZES.sm + 2} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.container}>
        <View style={styles.topSection}>
          {!notificationPermission.granted ? (
            <PermissionBanner onRequestPermission={requestNotificationAccess} />
          ) : null}

          <View style={styles.unreadRow}>
            <Text style={styles.historyCount}>
              {filtered.length} notification(s)
            </Text>
            <TouchableOpacity
              onPress={() => setUnreadOnly((v) => !v)}
              style={[styles.unreadToggle, unreadOnly && styles.unreadToggleActive]}
            >
              <Text
                style={[
                  styles.unreadToggleText,
                  unreadOnly && styles.unreadToggleTextActive,
                ]}
              >
                Unread only
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsScroll}
          >
            {CATEGORIES.map((cat) => {
              const active = cat === activeCategory;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setActiveCategory(cat)}
                  style={[styles.tabChip, active && styles.tabChipActive]}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          ListHeaderComponent={<FocusBanner id={focusId} navigation={navigation} rows={notifications}/>}
          data={focusedRows(focusId ? notifications : filtered,focusId)}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const visual = getNotificationVisual(item.type);
            return (
              <Card
                onPress={() => handleOpenNotification(item)}
                style={[styles.card, !item.read && styles.unreadCard]}
              >
                <View style={styles.row}>
                  <View style={[styles.iconBox, { backgroundColor: visual.bg }]}>
                    {visual.icon}
                  </View>
                  <View style={styles.textWrap}>
                    <View style={styles.titleRow}>
                      <Text style={styles.categoryTag}>{visual.tag}</Text>
                      {!item.read ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.title} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.body}>{item.body}</Text>
                    <Text style={styles.time}>
                      {formatTimestamp(item.createdAt)}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={<Bell size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="All caught up"
              message="Medicine reminders, appointment alerts, and record updates appear here."
            />
          }
        />
      </View>

      {/* Notification Preferences Bottom Sheet */}
      <Modal
        visible={prefsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPrefsVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>Notification Preferences</Text>
              <TouchableOpacity
                onPress={() => setPrefsVisible(false)}
                style={styles.closeBtn}
              >
                <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>Medicines</Text>
                <Text style={styles.prefSub}>Scheduled daily dose reminders</Text>
              </View>
              <Switch
                value={Boolean(preferences?.medicineReminders)}
                onValueChange={(v) => updatePreferences({ medicineReminders: v })}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>

            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>Important Alerts</Text>
                <Text style={styles.prefSub}>Unconfirmed & missed dose alerts</Text>
              </View>
              <Switch
                value={Boolean(preferences?.missedDoseAlerts)}
                onValueChange={(v) => updatePreferences({ missedDoseAlerts: v })}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>

            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>Appointments</Text>
                <Text style={styles.prefSub}>Reminders ahead of doctor visits</Text>
              </View>
              <Switch
                value={Boolean(preferences?.appointmentReminders)}
                onValueChange={(v) =>
                  updatePreferences({ appointmentReminders: v })
                }
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>

            <View style={[styles.prefRow, { borderBottomWidth: 0 }]}>
              <View style={styles.prefText}>
                <Text style={styles.prefTitle}>Health Records</Text>
                <Text style={styles.prefSub}>Confirmation when documents are saved</Text>
              </View>
              <Switch
                value={Boolean(preferences?.recordUpdates)}
                onValueChange={(v) => updatePreferences({ recordUpdates: v })}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>

            <PrimaryButton
              title="Done"
              onPress={() => setPrefsVisible(false)}
              style={{ marginTop: SPACING.md }}
            />
          </View>
        </View>
      </Modal>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: RADIUS.full,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  prefsBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topSection: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  unreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  historyCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  unreadToggle: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  unreadToggleActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  unreadToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  unreadToggleTextActive: {
    color: COLORS.primary,
  },
  tabsScroll: {
    paddingBottom: SPACING.sm,
  },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  tabChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  card: {
    marginBottom: SPACING.md,
  },
  unreadCard: {
    borderColor: COLORS.secondary,
    backgroundColor: COLORS.secondaryLight,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  textWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  categoryTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.pinkBrand,
  },
  title: {
    ...TYPOGRAPHY.h3,
    fontSize: 15,
  },
  body: {
    ...TYPOGRAPHY.body,
    marginTop: 4,
  },
  time: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    ...SHADOWS.elevated,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  prefText: {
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
}));
