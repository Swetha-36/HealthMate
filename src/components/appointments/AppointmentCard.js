import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Building2, Calendar, Clock, Stethoscope } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import Badge from '../common/Badge';
import Card from '../common/Card';

export default function AppointmentCard({ appointment, onPress }) {
  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.iconBox}>
          <Stethoscope size={20} color={COLORS.primary} />
        </View>
        <View style={styles.titleWrap}>
          <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
            {appointment.doctorName}
          </Text>
          <View style={styles.clinicRow}>
            <Building2 size={13} color={COLORS.textMuted} />
            <Text style={styles.clinicText} numberOfLines={1}>
              {appointment.hospitalName}
            </Text>
          </View>
        </View>
        <Badge label={appointment.status} />
      </View>

      {appointment.reason ? (
        <Text style={styles.reason} numberOfLines={2}>
          {appointment.reason}
        </Text>
      ) : null}

      <View style={styles.footerRow}>
        <View style={styles.metaItem}>
          <Calendar size={14} color={COLORS.primary} />
          <Text style={styles.metaText}>{formatDisplayDate(appointment.date)}</Text>
        </View>
        <View style={styles.metaItem}>
          <Clock size={14} color={COLORS.secondaryDark} />
          <Text style={styles.metaText}>{formatTime12h(appointment.time)}</Text>
        </View>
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
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  titleWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  clinicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  clinicText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    flexShrink: 1,
  },
  reason: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
});
