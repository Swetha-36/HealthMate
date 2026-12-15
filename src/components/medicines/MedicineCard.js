import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Clock, Pill, Utensils, ChevronRight } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatTime12h } from '../../utils/dateUtils';
import Badge from '../common/Badge';
import Card from '../common/Card';

export default function MedicineCard({ medicine, onPress }) {
  const timingsText = (medicine.timings || [])
    .map((t) => formatTime12h(t))
    .join(' • ');

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconWrap,
            medicine.status !== 'Active' && styles.iconWrapMuted,
          ]}
        >
          <Pill
            size={20}
            color={medicine.status === 'Active' ? COLORS.primary : COLORS.neutral}
          />
        </View>
        <View style={styles.titleWrap}>
          <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
            {medicine.name}
          </Text>
          <Text style={styles.subtitle}>
            {medicine.dosage} • {medicine.type}
          </Text>
        </View>
        <Badge label={medicine.status} />
      </View>

      <View style={styles.detailsRow}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{medicine.category}</Text>
        </View>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{medicine.frequency}</Text>
        </View>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.metaGroup}>
          <View style={styles.metaItem}>
            <Clock size={14} color={COLORS.primary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {timingsText || 'No timings set'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Utensils size={14} color={COLORS.secondaryDark} />
            <Text style={styles.metaText}>{medicine.foodInstruction}</Text>
          </View>
        </View>
        <ChevronRight size={18} color={COLORS.textMuted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  iconWrapMuted: {
    backgroundColor: COLORS.neutralBg,
  },
  titleWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  detailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: SPACING.md,
  },
  tag: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  metaGroup: {
    flex: 1,
    gap: 4,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
    flexShrink: 1,
  },
});
