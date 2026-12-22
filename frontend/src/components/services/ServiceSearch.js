import React from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

/**
 * Lightweight local search field for filtering services inside ServicesDrawer.
 */
export default function ServiceSearch({ value, onChangeText, onClear }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  return (
    <View style={styles.container}>
      <Search size={18} color={COLORS.textMuted} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Search services"
        placeholderTextColor={COLORS.textMuted}
        selectionColor={COLORS.primary}
        cursorColor={COLORS.primary}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="never"
        accessibilityLabel="Search healthcare services"
        style={styles.input}
      />
      {value.length > 0 ? (
        <TouchableOpacity
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel="Clear service search"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.clearBtn}
        >
          <X size={16} color={COLORS.textSecondary} strokeWidth={2.2} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.depthInputWell,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      minHeight: 48,
      gap: SPACING.sm,
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: COLORS.textPrimary,
      paddingVertical: 10,
      minWidth: 0,
    },
    clearBtn: {
      width: 30,
      height: 30,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
