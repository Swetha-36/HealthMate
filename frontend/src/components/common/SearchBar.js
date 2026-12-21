import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View
      style={[
        styles.container,
        depthEnabled && styles.containerDepth,
        focused && styles.containerFocused,
        style,
      ]}
    >
      <Search size={ICON_SIZES.sm + 2} color={focused ? COLORS.primary : COLORS.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={COLORS.textMuted}
        selectionColor={COLORS.primary}
        cursorColor={COLORS.primary}
        accessibilityRole="search"
        style={styles.input}
      />
      {value && value.length > 0 ? (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <X size={ICON_SIZES.sm + 2} color={COLORS.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, LAYER_STYLES }) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.controlBorder,
    paddingHorizontal: SPACING.md,
    minHeight: 48,
    gap: 10,
  },
  containerDepth: {
    backgroundColor: COLORS.depthInputWell,
    borderTopWidth: 1.5,
    ...LAYER_STYLES.cardSubtle,
  },
  containerFocused: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderFocus,
    borderWidth: 2,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
}));
