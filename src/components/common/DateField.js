import React, { useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { formatDisplayDate, toLocalDateString } from '../../utils/dateUtils';
import { useRegisterOverlayBlocker } from '../../utils/launcherVisibility';
import Button from './Button';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIso(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function sameDay(a, b) {
  return (
    a &&
    b &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export default function DateField({
  label,
  required = false,
  value,
  onChange,
  error,
  placeholder = 'Select date',
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const [open, setOpen] = useState(false);
  useRegisterOverlayBlocker(open, 'date_field_modal');
  const yearScroller = useRef(null);
  const [cursor, setCursor] = useState(() => parseIso(value) || new Date(today.getFullYear() - 30, 0, 1));
  const [draft, setDraft] = useState(() => parseIso(value));

  const openPicker = () => {
    const parsed = parseIso(value);
    const nextCursor = parsed || new Date(today.getFullYear() - 30, today.getMonth(), 1);
    setDraft(parsed);
    setCursor(nextCursor);
    setOpen(true);
    const index = today.getFullYear() - nextCursor.getFullYear();
    setTimeout(() => {
      yearScroller.current?.scrollTo({ x: Math.max(0, index * 68 - 24), animated: false });
    }, 0);
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const years = useMemo(() => {
    const latest = today.getFullYear();
    return Array.from({ length: 111 }, (_, index) => latest - index);
  }, [today]);
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const shiftMonth = (delta) => {
    const next = new Date(year, month + delta, 1);
    const earliest = new Date(today.getFullYear() - 110, 0, 1);
    const latest = new Date(today.getFullYear(), today.getMonth(), 1);
    if (next < earliest || next > latest) return;
    setCursor(next);
  };

  const confirm = () => {
    if (!draft || draft > today) return;
    onChange(toLocalDateString(draft));
    setOpen(false);
  };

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
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={label || 'Choose date'}
        style={[styles.field, error ? styles.fieldError : null]}
      >
        <Calendar size={18} color={COLORS.primary} />
        <Text style={value ? styles.value : styles.placeholder}>
          {value ? formatDisplayDate(value) : placeholder}
        </Text>
      </TouchableOpacity>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Date of birth</Text>
            <View style={styles.monthRow}>
              <TouchableOpacity
                onPress={() => shiftMonth(-1)}
                style={styles.navBtn}
                accessibilityLabel="Previous month"
              >
                <ChevronLeft size={20} color={COLORS.primary} />
              </TouchableOpacity>
              <Text style={styles.monthLabel}>
                {MONTHS[month]} {year}
              </Text>
              <TouchableOpacity
                onPress={() => shiftMonth(1)}
                style={styles.navBtn}
                accessibilityLabel="Next month"
              >
                <ChevronRight size={20} color={COLORS.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.yearRow}
            >
              {years.map((item) => {
                const selectedYear = item === year;
                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => {
                      const nextMonth =
                        item === today.getFullYear() && month > today.getMonth()
                          ? today.getMonth()
                          : month;
                      setCursor(new Date(item, nextMonth, 1));
                    }}
                    style={[styles.yearChip, selectedYear && styles.yearChipSelected]}
                    accessibilityLabel={`Year ${item}`}
                    accessibilityState={{ selected: selectedYear }}
                  >
                    <Text style={[styles.yearText, selectedYear && styles.yearTextSelected]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekday}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((day, index) => {
                if (!day) return <View key={`empty-${index}`} style={styles.dayCell} />;
                const date = new Date(year, month, day);
                const disabled = date > today;
                const selected = sameDay(date, draft);
                return (
                  <TouchableOpacity
                    key={`${year}-${month}-${day}`}
                    style={[styles.dayCell, selected && styles.daySelected]}
                    disabled={disabled}
                    onPress={() => setDraft(date)}
                    accessibilityLabel={`${MONTHS[month]} ${day}, ${year}`}
                    accessibilityState={{ selected, disabled }}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        disabled && styles.dayDisabled,
                        selected && styles.dayTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.actions}>
              <Button title="Cancel" variant="ghost" onPress={() => setOpen(false)} style={styles.action} />
              <Button title="Confirm" onPress={confirm} disabled={!draft} style={styles.action} />
            </View>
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
  },
  fieldError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.pinkLight,
  },
  value: {
    marginLeft: SPACING.sm,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  placeholder: {
    marginLeft: SPACING.sm,
    fontSize: 15,
    color: COLORS.textMuted,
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
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
  },
  sheetTitle: {
    ...TYPOGRAPHY.h2,
    marginBottom: SPACING.md,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  monthLabel: {
    ...TYPOGRAPHY.h3,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  yearRow: {
    paddingVertical: SPACING.sm,
    gap: 8,
  },
  yearChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
  },
  yearChipSelected: {
    backgroundColor: COLORS.primaryFill,
  },
  yearText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  yearTextSelected: {
    color: COLORS.textInverse,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    ...TYPOGRAPHY.caption,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  daySelected: {
    backgroundColor: COLORS.primaryFill,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  dayTextSelected: {
    color: COLORS.textInverse,
  },
  dayDisabled: {
    color: COLORS.border,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  action: {
    minWidth: 110,
  },
}));
