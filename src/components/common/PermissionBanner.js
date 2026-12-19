import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BellOff } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function PermissionBanner({ onRequestPermission }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View style={[styles.banner, depthEnabled && LAYER_STYLES.cardSubtle]}>
      <View style={styles.iconBox}>
        <BellOff size={ICON_SIZES.sm + 1} color={COLORS.warningText} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>Reminders paused</Text>
        <Text style={styles.body}>
          Enable dose and visit alerts.
        </Text>
      </View>
      <TouchableOpacity
        onPress={onRequestPermission}
        style={[styles.btn, depthEnabled && LAYER_STYLES.btnPrimary]}
        accessibilityRole="button"
      >
        <Text style={styles.btnText}>Allow</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    marginBottom: SPACING.lg,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  body: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  btn: {
    backgroundColor: COLORS.primaryFill,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    marginLeft: SPACING.sm,
  },
  btnText: {
    color: COLORS.textInverse,
    fontSize: 12,
    fontWeight: '700',
  },
}));
