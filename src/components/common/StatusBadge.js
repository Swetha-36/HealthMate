import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../../constants/theme';

const STATUS_MAP = {
  Taken: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary },
  Active: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary },
  Confirmed: { bg: COLORS.successBg, text: COLORS.primary, dot: COLORS.primary },
  Completed: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary },
  Pending: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning },
  Snoozed: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning },
  Unconfirmed: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning },
  Scheduled: { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info },
  Upcoming: { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info },
  Skipped: { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral },
  Discontinued: { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral },
  Cancelled: { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger },
  Missed: { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger },
};

export default function StatusBadge({ label, tone, showDot = false, style }) {
  const palette =
    (tone === 'mint'
      ? { bg: COLORS.primaryLight, text: COLORS.primary, dot: COLORS.primary }
      : STATUS_MAP[label]) ||
    (tone === 'success'
      ? { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary }
      : tone === 'warning'
        ? { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning }
        : tone === 'danger'
          ? { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger }
          : tone === 'sage'
            ? { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info }
            : { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral });

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      {showDot ? (
        <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      ) : null}
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
  },
});
