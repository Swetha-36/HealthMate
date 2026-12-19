import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Card from '../common/Card';

export default function FormSection({ icon, title, subtitle, children }) {
  const { TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>{icon}</View>
        <View style={styles.textWrap}>
          <Text style={TYPOGRAPHY.h3}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </Card>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    marginBottom: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  textWrap: {
    flex: 1,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
}));
