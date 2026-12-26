import { useGuideHighlight } from '../hooks/useGuidedSections';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart3, BellRing, Pill, Plus } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { ICON_SIZES, MEDICINE_CATEGORIES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { medicineService } from '../services/medicineService';
import AppHeader from '../components/common/AppHeader';
import SearchBar from '../components/common/SearchBar';
import MedicineCard from '../components/medicines/MedicineCard';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';

const STATUS_TABS = ['Active', 'Discontinued', 'All'];
const CATEGORY_FILTERS = ['All', ...MEDICINE_CATEGORIES];

export default function MedicinesScreen({ navigation }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const highlight = useGuideHighlight('Medicines');
  const { medicines, notificationPermission, requestNotificationAccess, refreshAll } = useAppData();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [refillingId, setRefillingId] = useState(null);
  const depthEnabled = isVisualDepthEnabled();

  const handleRefill = async (med) => {
    setRefillingId(med.id);
    try {
      await medicineService.restockMedicine(med.id, { addCount: 30 });
      await refreshAll();
      showToast({
        type: 'success',
        title: 'Restocked +30 doses',
        message: `${med.name} inventory updated.`,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Could not restock',
        message: err.message || 'Try again.',
      });
    } finally {
      setRefillingId(null);
    }
  };

  const activeCount = medicines.filter((m) => m.status === 'Active').length;
  const discontinuedCount = medicines.filter((m) => m.status === 'Discontinued').length;

  const filteredMedicines = useMemo(() => {
    const query = search.trim().toLowerCase();
    return medicines.filter((med) => {
      if (statusFilter !== 'All' && med.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && med.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        med.name.toLowerCase().includes(query) ||
        (med.category || '').toLowerCase().includes(query) ||
        (med.dosage || '').toLowerCase().includes(query)
      );
    });
  }, [medicines, search, statusFilter, categoryFilter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        surface="medicines"
        title="Medicines"
        subtitle={`${activeCount} active · ${discontinuedCount} discontinued`}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('MedicineReminderSettings')}
              style={[styles.historyBtn, depthEnabled && LAYER_STYLES.tileMint, highlight(1, true)]}
              accessibilityRole="button"
              accessibilityLabel="Medicine reminder settings"
            >
              <BellRing size={ICON_SIZES.md - 1} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('MedicineHistory')}
              style={[styles.historyBtn, depthEnabled && LAYER_STYLES.tileMint]}
              accessibilityRole="button"
              accessibilityLabel="View adherence history"
            >
              <BarChart3 size={ICON_SIZES.md - 1} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('AddMedicine')}
              style={[styles.addBtn, depthEnabled && LAYER_STYLES.btnSoftMint, { backgroundColor: COLORS.primaryLight }]}
              accessibilityRole="button"
              accessibilityLabel="Add medicine"
            >
              <Plus size={ICON_SIZES.sm + 1} color={COLORS.primary} />
              <Text style={[styles.addBtnText, { color: COLORS.primary }]}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.container}>
        <View style={styles.controlsWrap}>
          {!notificationPermission.granted ? (
            <PermissionBanner onRequestPermission={requestNotificationAccess} />
          ) : null}

          <View style={[styles.segmentWrap, depthEnabled && LAYER_STYLES.cardSubtle, highlight(0)]}>
            {STATUS_TABS.map((tab) => {
              const active = tab === statusFilter;
              return (
                <TouchableOpacity
                  key={tab}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setStatusFilter(tab)}
                  style={[
                    styles.segmentBtn,
                    active && styles.segmentBtnActive,
                    active && depthEnabled && LAYER_STYLES.btnPrimary,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {tab}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search name or dosage"
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {CATEGORY_FILTERS.map((cat) => {
              const active = cat === categoryFilter;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setCategoryFilter(cat)}
                  style={[
                    styles.catChip,
                    depthEnabled && LAYER_STYLES.cardSubtle,
                    active && styles.catChipActive,
                    active && depthEnabled && LAYER_STYLES.btnSoftMint,
                  ]}
                >
                  <Text
                    style={[
                      styles.catText,
                      active && styles.catTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          data={filteredMedicines}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <MedicineCard
              medicine={item}
              refilling={refillingId === item.id}
              onRefill={
                item.status === 'Active' && item.pillsRemaining !== null && item.pillsRemaining !== undefined
                  ? () => handleRefill(item)
                  : null
              }
              onOrderRefill={
                item.status === 'Active'
                  ? () => navigation.navigate('Pharmacy', { preloadMedicine: item })
                  : null
              }
              onPress={() =>
                navigation.navigate('MedicineDetails', { medicineId: item.id })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<Pill size={ICON_SIZES.lg} color={COLORS.primary} />}
              title={
                search || categoryFilter !== 'All'
                  ? 'No matching medicines'
                  : `No ${statusFilter.toLowerCase()} medicines`
              }
              message={
                search || categoryFilter !== 'All'
                  ? 'Try adjusting your search or category filter.'
                  : 'Tap Add to set up a prescription schedule with reminders.'
              }
              actionTitle={
                !search && categoryFilter === 'All' ? 'Add Medicine' : undefined
              }
              onAction={
                !search && categoryFilter === 'All'
                  ? () => navigation.navigate('AddMedicine')
                  : undefined
              }
            />
          }
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyBtn: {
    width: 44,
    minHeight: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.navyPrimary,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  addBtnText: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '600',
  },
  controlsWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: SPACING.md,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textInverse,
  },
  categoryScroll: {
    paddingVertical: SPACING.md,
  },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  catChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  catText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  catTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
}));
