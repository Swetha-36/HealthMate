import React, { useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart3, Pill, Plus, Search, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import ScreenHeader from '../components/common/ScreenHeader';
import MedicineCard from '../components/medicines/MedicineCard';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';

const FILTERS = ['Active', 'Discontinued', 'All'];

export default function MedicinesScreen({ navigation }) {
  const { medicines, notificationPermission, requestNotificationAccess } = useAppData();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');

  const filteredMedicines = useMemo(() => {
    const query = search.trim().toLowerCase();
    return medicines.filter((med) => {
      if (statusFilter !== 'All' && med.status !== statusFilter) return false;
      if (!query) return true;
      return (
        med.name.toLowerCase().includes(query) ||
        (med.category || '').toLowerCase().includes(query) ||
        (med.dosage || '').toLowerCase().includes(query)
      );
    });
  }, [medicines, search, statusFilter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Medicines"
        subtitle={`${medicines.filter((m) => m.status === 'Active').length} active prescriptions`}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('MedicineHistory')}
              style={styles.historyBtn}
              accessibilityRole="button"
              accessibilityLabel="Medicine History and Adherence"
            >
              <BarChart3 size={18} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('AddMedicine')}
              style={styles.addBtn}
              accessibilityRole="button"
              accessibilityLabel="Add Medicine"
            >
              <Plus size={18} color={COLORS.textInverse} />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.container}>
        <View style={styles.controlsWrap}>
          {!notificationPermission.granted ? (
            <PermissionBanner onRequestPermission={requestNotificationAccess} />
          ) : null}

          <View style={styles.searchBar}>
            <Search size={18} color={COLORS.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search medicine name, category, dosage..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {search.length > 0 ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <X size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {FILTERS.map((f) => {
              const active = f === statusFilter;
              return (
                <TouchableOpacity
                  key={f}
                  onPress={() => setStatusFilter(f)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                    ]}
                  >
                    {f}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <FlatList
          data={filteredMedicines}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <MedicineCard
              medicine={item}
              onPress={() =>
                navigation.navigate('MedicineDetails', { medicineId: item.id })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<Pill size={24} color={COLORS.primary} />}
              title={
                search
                  ? 'No matching medicines'
                  : `No ${statusFilter.toLowerCase()} medicines`
              }
              message={
                search
                  ? 'Try searching with a different medicine name or category.'
                  : 'Tap Add to create a medicine schedule with automatic reminders.'
              }
              actionTitle={!search ? 'Add Medicine' : undefined}
              onAction={
                !search ? () => navigation.navigate('AddMedicine') : undefined
              }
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 38,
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
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
});
