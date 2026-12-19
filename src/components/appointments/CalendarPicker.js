import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { pad2, parseLocalDate, toLocalDateString } from '../../utils/dateUtils';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Native calendar-based date picker supporting marked dates and disabled constraints.
 */
export default function CalendarPicker({
  selectedDate,
  onSelectDate,
  markedDates = [],
  minDate = null,
  disabledWeekdays = [],
  disabledDates = [],
  style,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const initialDate = parseLocalDate(selectedDate) || new Date();
  const [cursorYear, setCursorYear] = useState(initialDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(initialDate.getMonth());

  const markedSet = useMemo(() => new Set(markedDates), [markedDates]);
  const disabledWeekdaySet = useMemo(() => new Set(disabledWeekdays), [disabledWeekdays]);
  const disabledDateSet = useMemo(() => new Set(disabledDates), [disabledDates]);
  const todayStr = toLocalDateString(new Date());

  const cells = useMemo(() => {
    const firstDayOfMonth = new Date(cursorYear, cursorMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();

    const list = [];
    for (let i = 0; i < startWeekday; i += 1) {
      list.push({ key: `empty_${i}`, day: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${cursorYear}-${pad2(cursorMonth + 1)}-${pad2(d)}`;
      const weekday = new Date(cursorYear, cursorMonth, d).getDay();
      const isBeforeMin = minDate ? dateStr < minDate : false;
      const isDisabled =
        isBeforeMin ||
        disabledWeekdaySet.has(weekday) ||
        disabledDateSet.has(dateStr);

      list.push({
        key: dateStr,
        day: d,
        dateStr,
        hasMarker: markedSet.has(dateStr),
        isToday: dateStr === todayStr,
        isSelected: dateStr === selectedDate,
        isDisabled,
      });
    }
    return list;
  }, [
    cursorYear,
    cursorMonth,
    markedSet,
    disabledWeekdaySet,
    disabledDateSet,
    minDate,
    todayStr,
    selectedDate,
  ]);

  const monthTitle = new Date(cursorYear, cursorMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const goPrevMonth = () => {
    if (cursorMonth === 0) {
      setCursorMonth(11);
      setCursorYear((y) => y - 1);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (cursorMonth === 11) {
      setCursorMonth(0);
      setCursorYear((y) => y + 1);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  return (
    <View style={[styles.container, depthEnabled && LAYER_STYLES.card, style]}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={goPrevMonth}
          style={styles.navBtn}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
        >
          <ChevronLeft size={ICON_SIZES.sm + 2} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.monthText}>{monthTitle}</Text>
        <TouchableOpacity
          onPress={goNextMonth}
          style={styles.navBtn}
          accessibilityRole="button"
          accessibilityLabel="Next month"
        >
          <ChevronRight size={ICON_SIZES.sm + 2} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekdayText}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          if (!cell.day) {
            return <View key={cell.key} style={styles.dayCell} />;
          }
          return (
            <TouchableOpacity
              key={cell.key}
              disabled={cell.isDisabled}
              onPress={() => onSelectDate(cell.dateStr)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${cell.dateStr}`}
              accessibilityState={{ disabled: cell.isDisabled, selected: cell.isSelected }}
                style={[
                  styles.dayCell,
                  cell.isToday && !cell.isSelected && styles.todayCell,
                  cell.isSelected && styles.selectedCell,
                  cell.isSelected && depthEnabled && LAYER_STYLES.btnPrimary,
                  cell.isDisabled && styles.disabledCell,
                ]}
            >
              <Text
                style={[
                  styles.dayText,
                  cell.isToday && !cell.isSelected && styles.todayText,
                  cell.isSelected && styles.selectedText,
                  cell.isDisabled && styles.disabledText,
                ]}
              >
                {cell.day}
              </Text>
              {cell.hasMarker && !cell.isDisabled ? (
                <View
                  style={[
                    styles.markerDot,
                    cell.isSelected && styles.markerDotSelected,
                  ]}
                />
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    marginVertical: 1,
  },
  todayCell: {
    borderWidth: 1,
    borderColor: COLORS.secondary,
    backgroundColor: COLORS.primarySoft,
  },
  selectedCell: {
    backgroundColor: COLORS.primaryFill,
  },
  disabledCell: {
    opacity: 0.35,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  todayText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  selectedText: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  disabledText: {
    color: COLORS.textMuted,
  },
  markerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.primaryFill,
    marginTop: 2,
  },
  markerDotSelected: {
    backgroundColor: COLORS.textInverse,
  },
}));
