import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { VITAL_METRIC_MAP, formatVitalValue, getReferenceBand } from '../../utils/vitalsEngine';

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function VitalTrendChart({ metricType, readings = [], days = 30 }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const { width: winWidth } = useWindowDimensions();
  const chartWidth = Math.max(260, Math.min(winWidth - 64, 700));
  const chartHeight = 196;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const meta = VITAL_METRIC_MAP[metricType] || VITAL_METRIC_MAP.BP;
  const sortedAsc = useMemo(
    () =>
      [...readings]
        .filter((r) => r.metricType === metricType)
        .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()),
    [readings, metricType]
  );

  const [selectedId, setSelectedId] = useState(null);
  const activePoint =
    sortedAsc.find((r) => r.id === selectedId) || sortedAsc[sortedAsc.length - 1] || null;

  const refBand = getReferenceBand(
    metricType,
    activePoint?.context || (metricType === 'GLUCOSE' ? 'Fasting' : '')
  );

  const geom = useMemo(() => {
    if (sortedAsc.length === 0) return null;
    const vals = [];
    for (const r of sortedAsc) {
      vals.push(Number(r.valuePrimary));
      if (metricType === 'BP' && r.valueSecondary !== null && r.valueSecondary !== undefined) {
        vals.push(Number(r.valueSecondary));
      }
    }
    if (refBand.lineHigh) vals.push(refBand.lineHigh);
    if (refBand.lineSecondary) vals.push(refBand.lineSecondary);
    if (refBand.bandLow) vals.push(refBand.bandLow);
    if (refBand.bandHigh) vals.push(refBand.bandHigh);

    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(rawMax - rawMin, metricType === 'WEIGHT' ? 2 : metricType === 'SPO2' ? 6 : 16);
    const minY = Math.max(0, Math.floor(rawMin - span * 0.16));
    const maxY = Math.ceil(rawMax + span * 0.16);

    const toX = (idx) => {
      if (sortedAsc.length === 1) return padLeft + plotW / 2;
      return padLeft + (idx / (sortedAsc.length - 1)) * plotW;
    };
    const toY = (val) => padTop + plotH - ((val - minY) / (maxY - minY || 1)) * plotH;

    const pointsPrimary = sortedAsc.map((r, i) => ({
      reading: r,
      x: toX(i),
      y: toY(Number(r.valuePrimary)),
      y2:
        metricType === 'BP' && r.valueSecondary !== null && r.valueSecondary !== undefined
          ? toY(Number(r.valueSecondary))
          : null,
    }));

    const buildLinePath = (pts, key) =>
      pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p[key].toFixed(1)}`)
        .join(' ');

    const primaryLine = buildLinePath(pointsPrimary, 'y');
    const areaPath =
      pointsPrimary.length > 1
        ? `${primaryLine} L ${pointsPrimary[pointsPrimary.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${pointsPrimary[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

    const secondaryLine =
      metricType === 'BP' ? buildLinePath(pointsPrimary, 'y2') : '';

    return { minY, maxY, toY, pointsPrimary, primaryLine, secondaryLine, areaPath };
  }, [sortedAsc, metricType, refBand, plotW, plotH]);

  const statusTone = (level) => {
    if (level === 'RED') return { bg: COLORS.dangerBg, text: COLORS.danger, dot: COLORS.danger };
    if (level === 'AMBER') return { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning };
    if (level === 'GREEN') return { bg: COLORS.primaryLight, text: COLORS.successText, dot: COLORS.primary };
    return { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info };
  };

  const gradId = `vitalArea_${metricType}`;

  return (
    <View style={[styles.card, LAYER_STYLES.card]}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{meta.label} Trend</Text>
          <Text style={styles.subtitle}>
            Last {days} days • {refBand.label}
          </Text>
        </View>
        {metricType === 'BP' ? (
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
              <Text style={styles.legendText}>Sys</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: COLORS.secondary }]} />
              <Text style={styles.legendText}>Dia</Text>
            </View>
          </View>
        ) : null}
      </View>

      {!geom ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No {meta.label.toLowerCase()} readings in last {days} days</Text>
          <Text style={styles.emptySub}>Tap Log Vital to record your first data point.</Text>
        </View>
      ) : (
        <>
          <View style={styles.svgWrap}>
            <Svg width={chartWidth} height={chartHeight}>
              <Defs>
                <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={COLORS.primary} stopOpacity="0.22" />
                  <Stop offset="100%" stopColor={COLORS.primary} stopOpacity="0.01" />
                </LinearGradient>
              </Defs>

              {/* Subtle Horizontal Grid */}
              {[0, 0.5, 1].map((ratio) => {
                const y = padTop + plotH * ratio;
                const val = Math.round(geom.maxY - (geom.maxY - geom.minY) * ratio);
                return (
                  <React.Fragment key={ratio}>
                    <Line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke={COLORS.borderLight}
                      strokeWidth="1"
                    />
                    <SvgText
                      x={padLeft - 6}
                      y={y + 4}
                      fontSize="10"
                      fill={COLORS.textMuted}
                      textAnchor="end"
                    >
                      {val}
                    </SvgText>
                  </React.Fragment>
                );
              })}

              {/* Reference Target Band */}
              {refBand.bandLow !== undefined && refBand.bandHigh !== undefined ? (
                <Rect
                  x={padLeft}
                  y={geom.toY(refBand.bandHigh)}
                  width={plotW}
                  height={Math.max(4, geom.toY(refBand.bandLow) - geom.toY(refBand.bandHigh))}
                  fill={COLORS.primary}
                  opacity={0.08}
                />
              ) : null}

              {/* Reference Target Lines */}
              {refBand.lineHigh ? (
                <Line
                  x1={padLeft}
                  y1={geom.toY(refBand.lineHigh)}
                  x2={chartWidth - padRight}
                  y2={geom.toY(refBand.lineHigh)}
                  stroke={COLORS.primary}
                  strokeWidth="1"
                  strokeDasharray="4,4"
                  opacity={0.55}
                />
              ) : null}
              {refBand.lineSecondary ? (
                <Line
                  x1={padLeft}
                  y1={geom.toY(refBand.lineSecondary)}
                  x2={chartWidth - padRight}
                  y2={geom.toY(refBand.lineSecondary)}
                  stroke={COLORS.secondary}
                  strokeWidth="1"
                  strokeDasharray="4,4"
                  opacity={0.45}
                />
              ) : null}

              {/* Area Fill + Lines */}
              {geom.areaPath ? <Path d={geom.areaPath} fill={`url(#${gradId})`} /> : null}
              {geom.primaryLine ? (
                <Path
                  d={geom.primaryLine}
                  fill="none"
                  stroke={COLORS.primary}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              {geom.secondaryLine ? (
                <Path
                  d={geom.secondaryLine}
                  fill="none"
                  stroke={COLORS.secondary}
                  strokeWidth="2"
                  strokeDasharray="5,3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Points */}
              {geom.pointsPrimary.map((p) => {
                const isSelected = activePoint?.id === p.reading.id;
                const dotColor = statusTone(p.reading.statusLevel).dot;
                return (
                  <React.Fragment key={p.reading.id}>
                    <Circle
                      cx={p.x}
                      cy={p.y}
                      r={isSelected ? 6.5 : 4.2}
                      fill={COLORS.surface}
                      stroke={dotColor}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    {p.y2 !== null ? (
                      <Circle
                        cx={p.x}
                        cy={p.y2}
                        r={isSelected ? 5 : 3.4}
                        fill={COLORS.surface}
                        stroke={COLORS.secondary}
                        strokeWidth={2}
                      />
                    ) : null}
                  </React.Fragment>
                );
              })}

              {/* X-axis endpoint labels */}
              {geom.pointsPrimary.length > 0 ? (
                <>
                  <SvgText
                    x={geom.pointsPrimary[0].x}
                    y={chartHeight - 8}
                    fontSize="10"
                    fill={COLORS.textMuted}
                    textAnchor={geom.pointsPrimary.length === 1 ? 'middle' : 'start'}
                  >
                    {formatShortDate(geom.pointsPrimary[0].reading.recordedAt)}
                  </SvgText>
                  {geom.pointsPrimary.length > 1 ? (
                    <SvgText
                      x={geom.pointsPrimary[geom.pointsPrimary.length - 1].x}
                      y={chartHeight - 8}
                      fontSize="10"
                      fill={COLORS.textMuted}
                      textAnchor="end"
                    >
                      {formatShortDate(geom.pointsPrimary[geom.pointsPrimary.length - 1].reading.recordedAt)}
                    </SvgText>
                  ) : null}
                </>
              ) : null}
            </Svg>
          </View>

          {/* Tappable point chips for exact accessibility & touch inspection */}
          <View style={styles.pointsRow}>
            {sortedAsc.slice(-6).map((r) => {
              const selected = activePoint?.id === r.id;
              return (
                <TouchableOpacity
                  key={r.id}
                  onPress={() => setSelectedId(r.id)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect reading ${formatVitalValue(r)} ${r.unit} on ${formatShortDate(r.recordedAt)}`}
                  style={[styles.ptChip, selected && styles.ptChipActive]}
                >
                  <Text style={[styles.ptChipVal, selected && styles.ptChipValActive]}>
                    {formatVitalValue(r)}
                  </Text>
                  <Text style={[styles.ptChipDate, selected && styles.ptChipDateActive]}>
                    {formatShortDate(r.recordedAt)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activePoint ? (
            <View style={styles.detailBar}>
              <View style={styles.detailCopy}>
                <Text style={styles.detailValue}>
                  {formatVitalValue(activePoint)} {activePoint.unit}
                  {activePoint.context ? ` • ${activePoint.context}` : ''}
                </Text>
                <Text style={styles.detailTime}>{formatDateTime(activePoint.recordedAt)}</Text>
                {activePoint.notes ? (
                  <Text style={styles.detailNotes} numberOfLines={2}>
                    {activePoint.notes}
                  </Text>
                ) : null}
              </View>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: statusTone(activePoint.statusLevel).bg },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    { color: statusTone(activePoint.statusLevel).text },
                  ]}
                >
                  {activePoint.statusLabel}
                </Text>
              </View>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.lg,
      marginBottom: SPACING.xl,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginBottom: SPACING.sm,
    },
    headerCopy: {
      flex: 1,
    },
    title: {
      ...TYPOGRAPHY.h3,
    },
    subtitle: {
      ...TYPOGRAPHY.caption,
      marginTop: 2,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingTop: 2,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    legendDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    legendText: {
      ...TYPOGRAPHY.caption,
      fontWeight: '600',
    },
    svgWrap: {
      alignItems: 'center',
      marginVertical: SPACING.xs,
    },
    pointsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: SPACING.xs,
      marginBottom: SPACING.md,
    },
    ptChip: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: RADIUS.sm,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
    },
    ptChipActive: {
      borderColor: COLORS.primary,
      backgroundColor: COLORS.primaryLight,
    },
    ptChipVal: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    ptChipValActive: {
      color: COLORS.primary,
    },
    ptChipDate: {
      fontSize: 10,
      color: COLORS.textMuted,
    },
    ptChipDateActive: {
      color: COLORS.primary,
    },
    detailBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
    },
    detailCopy: {
      flex: 1,
      minWidth: 0,
    },
    detailValue: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    detailTime: {
      ...TYPOGRAPHY.caption,
      marginTop: 2,
    },
    detailNotes: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginTop: 3,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    emptyBox: {
      paddingVertical: SPACING.xxl,
      alignItems: 'center',
    },
    emptyTitle: {
      ...TYPOGRAPHY.label,
      color: COLORS.textSecondary,
    },
    emptySub: {
      ...TYPOGRAPHY.caption,
      marginTop: 4,
    },
  })
);
