import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';

export default function SelectField({
  label,
  required = false,
  value,
  placeholder = 'Select',
  options = [],
  onSelect,
  error,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  useRegisterOverlayBlocker(open, 'select_field_modal');

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        style={[styles.field, error ? styles.fieldError : null]}
      >
        <Text style={value ? styles.value : styles.placeholder} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <ChevronDown size={18} color={COLORS.textMuted} />
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{label || 'Select'}</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              style={styles.list}
              renderItem={({ item }) => {
                const selected = item === value;
                return (
                  <TouchableOpacity
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => {
                      onSelect(item);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                      {item}
                    </Text>
                    {selected ? <Check size={18} color={COLORS.primary} /> : null}
                  </TouchableOpacity>
                );
              }}
            />
            <TouchableOpacity onPress={() => setOpen(false)} style={styles.cancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.lg,
  },
  label: {
    ...TYPOGRAPHY.label,
    marginBottom: 6,
  },
  required: {
    color: COLORS.danger,
  },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.controlBorder,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.pinkLight,
  },
  value: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
    marginRight: SPACING.sm,
  },
  placeholder: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textMuted,
    marginRight: SPACING.sm,
  },
  errorText: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
  },
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingTop: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
    maxHeight: '70%',
  },
  sheetTitle: {
    ...TYPOGRAPHY.h2,
    marginBottom: SPACING.md,
  },
  list: {
    flexGrow: 0,
  },
  option: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionSelected: {
    backgroundColor: COLORS.primaryLight,
  },
  optionText: {
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  optionTextSelected: {
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  cancel: {
    marginTop: SPACING.sm,
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
}));
