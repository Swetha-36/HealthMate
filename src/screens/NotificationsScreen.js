import React, { useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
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
  Pill,
  UserCheck,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { notificationService } from '../services/notificationService';
import { formatTimestamp } from '../utils/dateUtils';
import ScreenHeader from '../components/common/ScreenHeader';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';

const TABS = ['All', 'Unread', 'Medicines', 'Appointments'];

function getNotificationIcon(type) {
  switch (type) {
    case 'MISSED_DOSE':
      return {
        icon: <AlertTriangle size={18} color={COLORS.danger} />,
        bg: COLORS.dangerBg,
      };
    case 'APPOINTMENT_REMINDER':
      return {
        icon: <Calendar size={18} color={COLORS.secondaryDark} />,
        bg: COLORS.secondaryLight,
      };
    case 'PROFILE':
      return {
        icon: <UserCheck size={18} color={COLORS.primary} />,
        bg: COLORS.primaryLight,
      };
    default:
      return {
        icon: <Pill size={18} color={COLORS.primary} />,
        bg: COLORS.primarySoft,
      };
  }
}

export default function NotificationsScreen({ navigation }) {
  const {
    notifications,
    unreadNotificationsCount,
    notificationPermission,
    requestNotificationAccess,
    refreshAll,
  } = useAppData();

  const [activeTab, setActiveTab] = useState('All');

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (activeTab === 'Unread') return !n.read;
      if (activeTab === 'Medicines') {
        return n.type === 'MEDICINE_REMINDER' || n.type === 'MISSED_DOSE';
      }
      if (activeTab === 'Appointments') return n.type === 'APPOINTMENT_REMINDER';
      return true;
    });
  }, [notifications, activeTab]);

  const handleOpenNotification = async (item) => {
    if (!item.read) {
      await notificationService.markAsRead(item.id);
      await refreshAll();
    }

    if (item.type === 'APPOINTMENT_REMINDER') {
      navigation.navigate('MainTabs', { screen: 'Appointments' });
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
      <ScreenHeader
        title="Notifications"
        subtitle={`${unreadNotificationsCount} unread alert(s)`}
        onBack={() => navigation.goBack()}
        rightAction={
          unreadNotificationsCount > 0 ? (
            <TouchableOpacity
              onPress={handleMarkAllRead}
              style={styles.markAllBtn}
              accessibilityRole="button"
            >
              <CheckCheck size={16} color={COLORS.primary} />
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <View style={styles.container}>
        <View style={styles.topSection}>
          {!notificationPermission.granted ? (
            <PermissionBanner onRequestPermission={requestNotificationAccess} />
          ) : null}

          <View style={styles.tabsRow}>
            {TABS.map((t) => {
              const active = t === activeTab;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => setActiveTab(t)}
                  style={[styles.tabChip, active && styles.tabChipActive]}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {t}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const visual = getNotificationIcon(item.type);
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
                      <Text style={styles.title} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {!item.read ? <View style={styles.unreadDot} /> : null}
                    </View>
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
              icon={<Bell size={24} color={COLORS.primary} />}
              title="No notifications"
              message="Medicine reminders, missed dose alerts, and appointment updates will appear here."
            />
          }
        />
      </View>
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
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  topSection: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabChipActive: {
    backgroundColor: COLORS.primary,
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
    borderColor: '#B8D6E4',
    backgroundColor: '#FAFDFF',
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
    gap: 8,
  },
  title: {
    ...TYPOGRAPHY.h3,
    fontSize: 15,
    flex: 1,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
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
});
