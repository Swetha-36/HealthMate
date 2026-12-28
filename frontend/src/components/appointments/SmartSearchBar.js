import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Clock,
  History,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

const QUICK_TOPICS = [
  'Diabetes',
  'Heart Disease',
  'Migraine',
  'Cardiologist',
  'Dermatologist',
  'Chest pain',
  'Skin rash',
];

export default function SmartSearchBar({
  value,
  onChangeText,
  onSubmitSearch,
  suggestions = [],
  recentSearches = [],
  onSelectSuggestion,
  onRemoveRecent,
  onClearRecent,
  selectedLocation = '',
  availableLocations = [],
  onSelectLocation,
  activeFilterCount = 0,
  onOpenFilters,
  quickTopics = QUICK_TOPICS,
  placeholder = 'Disease, symptom, doctor, hospital, or area...',
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const depthEnabled = isVisualDepthEnabled();

  const showDropdown =
    focused && ((value && value.trim().length > 0 && suggestions.length > 0) || recentSearches.length > 0);

  const handleSelectItem = (term) => {
    onChangeText(term);
    if (onSelectSuggestion) onSelectSuggestion(term);
    setFocused(false);
  };

  return (
    <View style={styles.wrapper}>
      {/* Main Search Row */}
      <View
        style={[
          styles.searchRow,
          depthEnabled && styles.searchRowDepth,
          focused && styles.searchRowFocused,
        ]}
      >
        <Search size={ICON_SIZES.md - 1} color={COLORS.primary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={COLORS.primary}
          cursorColor={COLORS.primary}
          onSubmitEditing={() => {
            if (onSubmitSearch) onSubmitSearch(value);
            setFocused(false);
          }}
          returnKeyType="search"
          placeholder={placeholder}
          placeholderTextColor={COLORS.textMuted}
          accessibilityRole="search"
          accessibilityLabel="Smart doctor search"
          style={styles.input}
        />
        {value && value.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              onChangeText('');
              if (onSubmitSearch) onSubmitSearch('');
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear search query"
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <X size={ICON_SIZES.sm + 2} color={COLORS.textMuted} />
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          onPress={onOpenFilters}
          accessibilityRole="button"
          accessibilityLabel="Open search filters and sorting"
          style={[
            styles.filterBtn,
            depthEnabled && LAYER_STYLES.tileMint,
            activeFilterCount > 0 && styles.filterBtnActive,
            activeFilterCount > 0 && depthEnabled && LAYER_STYLES.btnPrimary,
          ]}
        >
          <SlidersHorizontal
            size={ICON_SIZES.sm + 1}
            color={activeFilterCount > 0 ? COLORS.textInverse : COLORS.primary}
          />
          {activeFilterCount > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      {/* Location + Quick Topics Strip */}
      <View style={styles.subBar}>
        <TouchableOpacity
          onPress={() => setShowLocationPicker((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel="Select location filter"
          style={[
            styles.locationPill,
            depthEnabled && LAYER_STYLES.btnSoftMint,
            Boolean(selectedLocation) && styles.locationPillActive,
            Boolean(selectedLocation) && depthEnabled && LAYER_STYLES.btnPrimary,
          ]}
        >
          <MapPin
            size={13}
            color={selectedLocation ? COLORS.textInverse : COLORS.primary}
          />
          <Text
            style={[
              styles.locationPillText,
              Boolean(selectedLocation) && styles.locationPillTextActive,
            ]}
            numberOfLines={1}
          >
            {selectedLocation ? selectedLocation : 'All Areas'}
          </Text>
        </TouchableOpacity>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickScroll}
        >
          {quickTopics.map((topic) => {
            const active =
              value && value.trim().toLowerCase() === topic.toLowerCase();
            return (
              <TouchableOpacity
                key={topic}
                onPress={() => handleSelectItem(active ? '' : topic)}
                style={[styles.topicChip, active && styles.topicChipActive]}
              >
                <Text
                  style={[
                    styles.topicChipText,
                    active && styles.topicChipTextActive,
                  ]}
                >
                  {topic}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Location Picker Row */}
      {showLocationPicker ? (
        <View style={styles.locationDrawer}>
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerTitle}>Filter by Area / City</Text>
            <TouchableOpacity onPress={() => setShowLocationPicker(false)}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.locationGrid}>
            <TouchableOpacity
              onPress={() => {
                onSelectLocation('');
                setShowLocationPicker(false);
              }}
              style={[
                styles.locOption,
                !selectedLocation && styles.locOptionActive,
              ]}
            >
              <Text
                style={[
                  styles.locOptionText,
                  !selectedLocation && styles.locOptionTextActive,
                ]}
              >
                All Locations
              </Text>
            </TouchableOpacity>
            {availableLocations.map((loc) => {
              const active = selectedLocation === loc;
              return (
                <TouchableOpacity
                  key={loc}
                  onPress={() => {
                    onSelectLocation(active ? '' : loc);
                    setShowLocationPicker(false);
                  }}
                  style={[styles.locOption, active && styles.locOptionActive]}
                >
                  <Text
                    style={[
                      styles.locOptionText,
                      active && styles.locOptionTextActive,
                    ]}
                  >
                    {loc}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Autocomplete Suggestions + Recent Searches Panel */}
      {showDropdown ? (
        <View style={styles.dropdown}>
          {value && value.trim().length > 0 && suggestions.length > 0 ? (
            <View style={styles.dropdownSection}>
              <View style={styles.dropdownHeader}>
                <View style={styles.dropdownTitleRow}>
                  <Sparkles size={13} color={COLORS.primary} />
                  <Text style={styles.dropdownTitle}>Suggestions</Text>
                </View>
                <TouchableOpacity onPress={() => setFocused(false)}>
                  <Text style={styles.closeDropText}>Close</Text>
                </TouchableOpacity>
              </View>
              {suggestions.slice(0, 6).map((item, idx) => (
                <TouchableOpacity
                  key={`${item.category}-${item.label}-${idx}`}
                  onPress={() => handleSelectItem(item.searchValue)}
                  style={styles.suggestionRow}
                >
                  <Search size={14} color={COLORS.textMuted} />
                  <Text style={styles.suggestionText} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <View style={styles.categoryTag}>
                    <Text style={styles.categoryTagText}>{item.category}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {recentSearches.length > 0 ? (
            <View style={styles.dropdownSection}>
              <View style={styles.dropdownHeader}>
                <View style={styles.dropdownTitleRow}>
                  <History size={13} color={COLORS.textMuted} />
                  <Text style={styles.dropdownTitle}>Recent Searches</Text>
                </View>
                <View style={styles.recentActions}>
                  {onClearRecent ? (
                    <TouchableOpacity onPress={onClearRecent}>
                      <Text style={styles.clearAllText}>Clear all</Text>
                    </TouchableOpacity>
                  ) : null}
                  {!value?.trim() ? (
                    <TouchableOpacity onPress={() => setFocused(false)}>
                      <Text style={styles.closeDropText}>Close</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
              <View style={styles.recentWrap}>
                {recentSearches.map((term) => (
                  <View key={term} style={styles.recentChip}>
                    <TouchableOpacity
                      onPress={() => handleSelectItem(term)}
                      style={styles.recentChipMain}
                    >
                      <Clock size={12} color={COLORS.textMuted} />
                      <Text style={styles.recentChipText}>{term}</Text>
                    </TouchableOpacity>
                    {onRemoveRecent ? (
                      <TouchableOpacity
                        onPress={() => onRemoveRecent(term)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityLabel={`Remove ${term}`}
                      >
                        <X size={12} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  wrapper: {
    zIndex: 20,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1.25,
    borderColor: COLORS.border,
    paddingLeft: SPACING.md,
    paddingRight: 6,
    minHeight: 50,
    gap: 8,
    ...SHADOWS.subtle,
  },
  searchRowDepth: {
    backgroundColor: COLORS.depthInputWell,
    borderColor: COLORS.controlBorder,
    borderTopWidth: 1.5,
  },
  searchRowFocused: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderFocus,
    borderWidth: 2,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
  iconBtn: {
    padding: 4,
  },
  filterBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  filterBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.dangerFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  subBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.sm,
    gap: 8,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    maxWidth: 135,
  },
  locationPillActive: {
    backgroundColor: COLORS.primaryFill,
  },
  locationPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  locationPillTextActive: {
    color: COLORS.textInverse,
  },
  quickScroll: {
    gap: 6,
    paddingRight: SPACING.sm,
  },
  topicChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  topicChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  topicChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  topicChipTextActive: {
    color: COLORS.primary,
  },
  locationDrawer: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  drawerTitle: {
    ...TYPOGRAPHY.label,
  },
  doneText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  locationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  locOption: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  locOptionActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  locOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  locOptionTextActive: {
    color: COLORS.textInverse,
  },
  dropdown: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.elevated,
  },
  dropdownSection: {
    gap: 6,
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  dropdownTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dropdownTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  recentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  closeDropText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  suggestionText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  categoryTag: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  categoryTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  recentWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  recentChipMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  recentChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
}));
