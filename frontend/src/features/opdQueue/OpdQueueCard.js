import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FastForward, MapPin, Radio } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';

export default function OpdQueueCard({
  queue,
  doctorMode = false,
  advancing = false,
  onAdvance,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  if (!queue) return null;

  const isYourTurn = queue.queueStatus === 'your_turn' || queue.tokensAhead === 0;
  const departBg = isYourTurn || queue.shouldLeaveNow ? COLORS.primaryFill : COLORS.primarySoft;
  const departFg = isYourTurn || queue.shouldLeaveNow ? COLORS.textInverse : COLORS.primary;

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.doctorName} numberOfLines={1}>
            {doctorMode ? 'Live Clinic OPD Queue' : queue.doctorName || 'OPD Consultation'}
          </Text>
          {queue.hospitalName ? (
            <Text style={styles.hospital} numberOfLines={1}>
              {queue.hospitalName}
            </Text>
          ) : null}
        </View>
        <View style={styles.livePill}>
          <Radio size={11} color={COLORS.navyDark} />
          <Text style={styles.liveText}>LIVE OPD</Text>
        </View>
      </View>

      {/* 3-Column Tabular Metrics */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>{doctorMode ? 'Next Token' : 'Your Token'}</Text>
          <Text style={styles.metricVal}>#{queue.patientToken}</Text>
        </View>
        <View style={[styles.metricCell, styles.metricDivider]}>
          <Text style={styles.metricLabel}>Now Serving</Text>
          <Text style={[styles.metricVal, { color: COLORS.tealProgress }]}>
            #{queue.currentToken}
          </Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Est. Wait</Text>
          <Text style={styles.metricVal}>
            {isYourTurn ? 'Now' : `${queue.estimatedWaitMinutes}m`}
          </Text>
        </View>
      </View>

      {/* Smart Departure Bar */}
      {!doctorMode ? (
        <View style={[styles.departBar, { backgroundColor: departBg }]}>
          <MapPin size={14} color={departFg} />
          <Text style={[styles.departText, { color: departFg }]} numberOfLines={1}>
            {isYourTurn
              ? 'Your Turn — Please Enter Consultation Room'
              : queue.shouldLeaveNow
                ? `Leave Now · Hospital ${queue.hospitalTravelMinutes} min away`
                : `Hospital ${queue.hospitalTravelMinutes} min away · Leave by ${queue.suggestedDepartureTime}`}
          </Text>
        </View>
      ) : null}

      {onAdvance ? (
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={advancing}
          onPress={onAdvance}
          style={doctorMode ? styles.doctorBtn : styles.simBtn}
          accessibilityRole="button"
          accessibilityLabel={doctorMode ? 'Call next OPD token' : 'Simulate queue advance'}
        >
          <FastForward size={14} color={doctorMode ? COLORS.navyDark : COLORS.tealOnDark} />
          <Text style={doctorMode ? styles.doctorBtnText : styles.simText}>
            {advancing
              ? 'Updating queue...'
              : doctorMode
                ? 'Call Next Token (+1)'
                : 'Simulate Queue Advance'}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.navySecondary,
      padding: SPACING.md + 2,
      marginBottom: SPACING.md,
    },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
    doctorName: { fontSize: 15, fontWeight: '800', color: COLORS.textOnDark },
    hospital: { fontSize: 12, color: COLORS.tealOnDark, marginTop: 2 },
    livePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.tealProgress,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: RADIUS.full,
    },
    liveText: { fontSize: 10, fontWeight: '800', color: COLORS.navyDark, letterSpacing: 0.4 },
    metricsRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.navyDark,
      borderRadius: RADIUS.md,
      marginTop: 12,
      paddingVertical: 11,
    },
    metricCell: { flex: 1, alignItems: 'center' },
    metricDivider: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.navySecondary },
    metricLabel: { fontSize: 10.5, fontWeight: '600', color: COLORS.tealOnDark },
    metricVal: {
      fontSize: 19,
      fontWeight: '800',
      color: COLORS.textOnDark,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    departBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginTop: 10,
    },
    departText: { fontSize: 12, fontWeight: '700', flex: 1, fontVariant: ['tabular-nums'] },
    doctorBtn: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.tealProgress,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
    },
    doctorBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.navyDark },
    simBtn: {
      marginTop: 9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: COLORS.navySecondary,
      borderRadius: RADIUS.md,
      paddingVertical: 7,
    },
    simText: { fontSize: 11.5, fontWeight: '700', color: COLORS.tealOnDark },
  })
);
