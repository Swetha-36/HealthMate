import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, ShieldAlert } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { SAFETY_DISCLAIMER } from '../../utils/drugSafetyEngine';

export default function MedicationSafetyBanner({ evaluation }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  if (!evaluation || evaluation.level === 'SAFE' || !evaluation.alerts?.length) {
    return null;
  }

  const isRed = evaluation.level === 'RED';
  const Icon = isRed ? ShieldAlert : AlertTriangle;
  const fg = isRed ? COLORS.danger : COLORS.warningText;
  const bg = isRed ? COLORS.dangerBg : COLORS.warningBg;
  const border = isRed ? COLORS.danger : COLORS.warningBorder;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.container, { backgroundColor: bg, borderColor: border }]}
    >
      <View style={styles.header}>
        <Icon size={18} color={fg} />
        <Text style={[styles.headerTitle, { color: fg }]}>
          {isRed ? 'Safety Alert Detected' : 'Clinical Caution'}
        </Text>
      </View>

      {evaluation.alerts.map((alert) => {
        const alertColor = alert.severity === 'RED' ? COLORS.danger : COLORS.warningText;
        return (
          <View key={alert.code} style={styles.item}>
            <Text style={[styles.itemTitle, { color: alertColor }]}>{alert.title}</Text>
            <Text style={[styles.itemDetail, { color: fg }]}>{alert.detail}</Text>
            <Text style={[styles.itemRec, { color: alertColor }]}>{alert.recommendation}</Text>
          </View>
        );
      })}

      <Text style={[styles.disclaimer, { color: fg }]}>
        {evaluation.disclaimer || SAFETY_DISCLAIMER}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ TYPOGRAPHY }) =>
  StyleSheet.create({
    container: {
      borderRadius: RADIUS.lg,
      borderWidth: 1.5,
      padding: SPACING.md,
      marginBottom: SPACING.lg,
      gap: SPACING.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerTitle: {
      ...TYPOGRAPHY.h3,
      fontWeight: '700',
    },
    item: {
      gap: 2,
      paddingTop: 4,
    },
    itemTitle: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
    },
    itemDetail: {
      ...TYPOGRAPHY.caption,
      lineHeight: 17,
    },
    itemRec: {
      ...TYPOGRAPHY.caption,
      fontWeight: '700',
      lineHeight: 17,
      marginTop: 1,
    },
    disclaimer: {
      fontSize: 11,
      opacity: 0.9,
      marginTop: 2,
      lineHeight: 15,
    },
  })
);
