import React from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { RADIUS, createThemedStyles } from '../../constants/theme';
import { useMedmini } from '../../contexts/MedminiContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';
import MedminiSprite from './MedminiSprite';

/** Keep the floating character beside the navigation surface, clear of scrollable actions. */
export default function MedminiLauncher() {
  const styles = useStyles();
  const { launcherVisible, openChat, pose } = useMedmini();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    disabled: !launcherVisible,
    pressScale: 0.94,
    pressTranslateY: 2,
  });

  if (!launcherVisible) {
    return null;
  }

  return (
    <Animated.View style={[styles.anchor, animatedStyle]}>
      <Pressable
        onPress={openChat}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel="Open chat with Medmini"
        accessibilityHint="Opens the read-only Medmini assistant conversation"
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <View pointerEvents="none" style={styles.pedestal} />
        <MedminiSprite pose={pose} width={width < 360 ? 36 : 45} active />
        <View pointerEvents="none" style={styles.labelPill}>
          <Text style={styles.labelText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            Medmini
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  anchor: {
    alignSelf: 'center',
    minWidth: 48,
    marginLeft: 4,
  },
  button: {
    alignItems: 'center',
    minHeight: 54,
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.94 },
  pedestal: {
    position: 'absolute',
    bottom: 10,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 2,
    borderColor: COLORS.surface,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.depthMintBase,
    ...SHADOWS.cardLayered,
  },
  labelPill: {
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.depthTealRim,
    ...SHADOWS.button,
  },
  labelText: {
    color: COLORS.textInverse,
    fontSize: 10,
    fontWeight: '700',
  },
}));
