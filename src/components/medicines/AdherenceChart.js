import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { parseLocalDate } from '../../utils/dateUtils';
import Card from '../common/Card';

function AdherenceRing({ percentage }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const size = 94;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage || 0));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const ringColor =
    clamped >= 80 ? COLORS.primary : clamped >= 50 ? COLORS.warning : COLORS.danger;

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={COLORS.surfaceMuted}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringValue}>{clamped}%</Text>
        <Text style={styles.ringLabel}>Adherence</Text>
      </View>
    </View>
  );
}

export default function AdherenceChart({ summary, dailyBreakdown = [], period = 'weekly' }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const bars = React.useMemo(() => {
    if (period === 'monthly' && dailyBreakdown.length > 10) {
      const chunks = [];
      for (let i = 0; i < dailyBreakdown.length; i += 5) {
        const slice = dailyBreakdown.slice(i, i + 5);
        const taken = slice.reduce((acc, d) => acc + d.taken, 0);
        const total = slice.reduce((acc, d) => acc + d.totalDue, 0);
        const dStart = parseLocalDate(slice[0].date);
        const label = dStart
          ? `${dStart.getDate()}/${dStart.getMonth() + 1}`
          : `${i + 1}`;
        chunks.push({
          key: slice[0].date,
          label,
          pct: total > 0 ? Math.round((taken / total) * 100) : 0,
          hasData: total > 0,
        });
      }
      return chunks;
    }

    return dailyBreakdown.map((item) => {
      const dt = parseLocalDate(item.date);
      const label = dt
        ? dt.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)
        : item.date.slice(8);
      return {
        key: item.date,
        label,
        pct: item.adherencePct ?? 0,
        hasData: item.totalDue > 0,
      };
    });
  }, [dailyBreakdown, period]);

  return (
    <Card style={styles.card}>
      <View style={styles.topSection}>
        <AdherenceRing percentage={summary.adherencePercentage} />
        <View style={styles.statsColumn}>
          <Text style={TYPOGRAPHY.h3}>Adherence Summary</Text>
          <Text style={styles.subText}>
            {summary.taken} of {summary.totalDue} scheduled doses confirmed
          </Text>

          <View style={styles.statPills}>
            <View style={styles.statPill}>
              <View style={[styles.dot, { backgroundColor: COLORS.primaryFill }]} />
              <Text style={styles.statText}>Taken: {summary.taken}</Text>
            </View>
            <View style={styles.statPill}>
              <View style={[styles.dot, { backgroundColor: COLORS.neutral }]} />
              <Text style={styles.statText}>Skipped: {summary.skipped}</Text>
            </View>
            <View style={styles.statPill}>
              <View style={[styles.dot, { backgroundColor: COLORS.dangerFill }]} />
              <Text style={styles.statText}>Missed: {summary.missed}</Text>
            </View>
          </View>
        </View>
      </View>

      {bars.length > 1 ? (
        <View style={styles.chartWrap}>
          <Text style={styles.chartTitle}>
            {period === 'monthly' ? '30-Day Trend (5-day blocks)' : 'Daily Adherence Trend'}
          </Text>
          <View style={styles.barsRow}>
            {bars.map((bar) => (
              <View key={bar.key} style={styles.barColumn}>
                <Text style={styles.barPctText}>
                  {bar.hasData ? `${bar.pct}%` : '—'}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${bar.hasData ? Math.max(8, bar.pct) : 0}%`,
                        backgroundColor:
                          bar.pct >= 80
                            ? COLORS.primary
                            : bar.pct >= 50
                              ? COLORS.warning
                              : COLORS.danger,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barLabel}>{bar.label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  card: {
    marginBottom: SPACING.lg,
  },
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ringWrap: {
    width: 94,
    height: 94,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.lg,
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  ringValue: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  ringLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  statsColumn: {
    flex: 1,
  },
  subText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: SPACING.sm,
  },
  statPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 5,
  },
  statText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  chartWrap: {
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  chartTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: SPACING.md,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 112,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
  },
  barPctText: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  barTrack: {
    width: 16,
    height: 72,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: RADIUS.xs,
  },
  barLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 6,
  },
}));
