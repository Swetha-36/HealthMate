import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../../constants/theme';

const STATUS_MAP = {
  Taken: { bg: COLORS.successBg, text: COLORS.success },
  Active: { bg: COLORS.successBg, text: COLORS.success },
  Completed: { bg: COLORS.successBg, text: COLORS.success },
  Pending: { bg: COLORS.warningBg, text: COLORS.warning },
  Unconfirmed: { bg: COLORS.warningBg, text: COLORS.warning },
  Scheduled: { bg: COLORS.infoBg, text: COLORS.info },
  Upcoming: { bg: COLORS.infoBg, text: COLORS.info },
  Skipped: { bg: COLORS.neutralBg, text: COLORS.neutral },
  Discontinued: { bg: COLORS.neutralBg, text: COLORS.neutral },
  Cancelled: { bg: COLORS.dangerBg, text: COLORS.danger },
  Missed: { bg: COLORS.dangerBg, text: COLORS.danger },
};

export default function Badge({ label, tone, style }) {
  const palette =
    STATUS_MAP[label] ||
    (tone === 'success'
      ? { bg: COLORS.successBg, text: COLORS.success }
      : tone === 'warning'
        ? { bg: COLORS.warningBg, text: COLORS.warning }
        : tone === 'danger'
          ? { bg: COLORS.dangerBg, text: COLORS.danger }
          : tone === 'teal'
            ? { bg: COLORS.secondaryLight, text: COLORS.secondaryDark }
            : { bg: COLORS.infoBg, text: COLORS.info });

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
  },
});
