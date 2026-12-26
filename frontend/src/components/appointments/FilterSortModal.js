import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';
import ChipSelector from '../common/ChipSelector';

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'experience', label: 'Most Experienced' },
  { value: 'fee_asc', label: 'Consultation Fee (Low to High)' },
  { value: 'distance', label: 'Nearest Location' },
  { value: 'availability', label: 'Earliest Availability' },
];

const CONSULTATION_OPTIONS = ['All', 'In-Person', 'Video'];
const AVAILABILITY_OPTIONS = ['Any', 'Today', 'Tomorrow', 'This Week'];
const FEE_OPTIONS = [
  { value: null, label: 'Any Fee' },
  { value: 75, label: 'Up to $75' },
  { value: 100, label: 'Up to $100' },
  { value: 130, label: 'Up to $130' },
];
const RATING_OPTIONS = [
  { value: null, label: 'Any Rating' },
  { value: 4.5, label: '4.5+ Stars' },
  { value: 4.8, label: '4.8+ Stars' },
];

export default function FilterSortModal({
  visible,
  filters,
  specializations = [],
  domains = [],
  onClose,
  onApply,
  onReset,
}) {
  useRegisterOverlayBlocker(Boolean(visible), 'filter_sort_modal');
  if (!visible) return null;

  return (
    <FilterSortSheet
      filters={filters}
      specializations={specializations}
      domains={domains}
      onClose={onClose}
      onApply={onApply}
      onReset={onReset}
    />
  );
}

function FilterSortSheet({
  filters,
  specializations,
  domains = [],
  onClose,
  onApply,
  onReset,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const [draft, setDraft] = useState(filters);
  const specOptions = ['All', ...specializations];
  const activeDomains = (Array.isArray(domains) ? domains : []).filter(
    (dom) => (dom.count ?? 1) > 0
  );
  const domainOptions = [
    { value: 'All', label: 'All Domains' },
    ...activeDomains.map((dom) => ({ value: dom.id, label: dom.label })),
  ];

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.headerRow}>
            <Text style={TYPOGRAPHY.h2}>Sort & Filter Doctors</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close filter modal"
            >
              <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <ChipSelector
              label="Sort By"
              options={SORT_OPTIONS}
              selectedValue={draft.sortBy}
              onSelect={(val) => setDraft((d) => ({ ...d, sortBy: val }))}
            />

            <ChipSelector
              label="Consultation Type"
              options={CONSULTATION_OPTIONS}
              selectedValue={draft.consultationType}
              onSelect={(val) => setDraft((d) => ({ ...d, consultationType: val }))}
            />

            <ChipSelector
              label="Availability"
              options={AVAILABILITY_OPTIONS}
              selectedValue={draft.availability}
              onSelect={(val) => setDraft((d) => ({ ...d, availability: val }))}
            />

            {activeDomains.length > 0 ? (
              <ChipSelector
                label="Clinical Domain"
                options={domainOptions}
                selectedValue={draft.domainId || 'All'}
                onSelect={(val) =>
                  setDraft((d) => ({
                    ...d,
                    domainId: val,
                    specialization: val === d.domainId ? d.specialization : 'All',
                  }))
                }
                horizontal
              />
            ) : null}

            <ChipSelector
              label="Specialization"
              options={specOptions}
              selectedValue={draft.specialization}
              onSelect={(val) =>
                setDraft((d) => ({
                  ...d,
                  specialization: val,
                  domainId: val !== 'All' ? 'All' : d.domainId,
                }))
              }
              horizontal
            />

            <ChipSelector
              label="Maximum Consultation Fee"
              options={FEE_OPTIONS}
              selectedValue={draft.maxFee}
              onSelect={(val) => setDraft((d) => ({ ...d, maxFee: val }))}
            />

            <ChipSelector
              label="Minimum Rating"
              options={RATING_OPTIONS}
              selectedValue={draft.minRating}
              onSelect={(val) => setDraft((d) => ({ ...d, minRating: val }))}
            />
          </ScrollView>

          <View style={styles.footer}>
            <SecondaryButton
              title="Reset"
              onPress={() => {
                onReset();
                onClose();
              }}
              style={styles.footerBtn}
            />
            <PrimaryButton
              title="Apply Filters"
              onPress={() => {
                onApply(draft);
                onClose();
              }}
              style={styles.footerBtnWide}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '88%',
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  footerBtn: {
    flex: 1,
  },
  footerBtnWide: {
    flex: 1.5,
  },
}));
