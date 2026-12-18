import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, useAppTheme, createThemedStyles } from '../../constants/theme';

const useStatusMap = createThemedStyles(({ COLORS }) => ({
  Taken: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary, rim: COLORS.depthMintRim },
  Active: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary, rim: COLORS.depthMintRim },
  Confirmed: { bg: COLORS.successBg, text: COLORS.primary, dot: COLORS.primary, rim: COLORS.depthMintRim },
  Completed: { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary, rim: COLORS.depthMintRim },
  Pending: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning, rim: COLORS.warningBorder },
  Snoozed: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning, rim: COLORS.warningBorder },
  Unconfirmed: { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning, rim: COLORS.warningBorder },
  Scheduled: { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info, rim: COLORS.depthCardRim },
  Upcoming: { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info, rim: COLORS.depthCardRim },
  Skipped: { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral, rim: COLORS.depthNeutralRim },
  Discontinued: { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral, rim: COLORS.depthNeutralRim },
  Cancelled: { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger, rim: COLORS.depthPinkRim },
  Missed: { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger, rim: COLORS.depthPinkRim },
}));

export default function StatusBadge({ label, tone, showDot = false, style }) {
  const { COLORS } = useAppTheme();
  const STATUS_MAP = useStatusMap();
  const depthEnabled = isVisualDepthEnabled();
  const palette =
    (tone === 'mint'
      ? { bg: COLORS.primaryLight, text: COLORS.primary, dot: COLORS.primary, rim: COLORS.depthMintRim }
      : STATUS_MAP[label]) ||
    (tone === 'success'
      ? { bg: COLORS.successBg, text: COLORS.successText, dot: COLORS.primary, rim: COLORS.depthMintRim }
      : tone === 'warning'
        ? { bg: COLORS.warningBg, text: COLORS.warningText, dot: COLORS.warning, rim: COLORS.warningBorder }
        : tone === 'danger'
          ? { bg: COLORS.dangerBg, text: COLORS.dangerText, dot: COLORS.danger, rim: COLORS.depthPinkRim }
          : tone === 'sage'
            ? { bg: COLORS.infoBg, text: COLORS.infoText, dot: COLORS.info, rim: COLORS.depthCardRim }
            : { bg: COLORS.neutralBg, text: COLORS.neutralText, dot: COLORS.neutral, rim: COLORS.depthNeutralRim });

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg },
        depthEnabled && { borderBottomWidth: 1.5, borderBottomColor: palette.rim },
        style,
      ]}
    >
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
