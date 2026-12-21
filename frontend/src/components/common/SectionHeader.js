import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function SectionHeader({
  title,
  subtitle = undefined,
  actionLabel = undefined,
  onActionPress = undefined,
  style = undefined,
}) {
  const { TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={[styles.row, style]}>
      <View style={styles.titleWrap}>
        <Text accessibilityRole="header" style={[TYPOGRAPHY.h2, styles.title]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onActionPress ? (
        <TouchableOpacity
          onPress={onActionPress}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
        >
          <Text style={styles.action}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  title: { fontSize: 18, lineHeight: 24, letterSpacing: -.4 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  titleWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  action: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
}));
