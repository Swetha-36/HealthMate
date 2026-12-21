import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING, createThemedStyles } from '../../constants/theme';
import PrimaryButton from './PrimaryButton';

export default function EmptyState({
  icon,
  title,
  message,
  actionTitle,
  onAction,
  style,
}) {
  const styles = useStyles();
  return (
    <View style={[styles.container, style]}>
      {icon ? <View style={styles.iconBox}>{icon}</View> : null}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionTitle && onAction ? (
        <PrimaryButton
          title={actionTitle}
          onPress={onAction}
          size="sm"
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    ...TYPOGRAPHY.h3,
    textAlign: 'center',
    marginBottom: 6,
  },
  message: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    maxWidth: 280,
  },
  button: {
    marginTop: SPACING.lg,
  },
}));
