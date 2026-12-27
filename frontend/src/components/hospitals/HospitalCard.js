import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  BedDouble,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { getSystemMeta } from '../../features/medicalSystems/medicalSystemsCatalog';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';
import PrimaryButton from '../common/PrimaryButton';
import HospitalPhoto from './HospitalPhoto';

export default function HospitalCard({ hospital, onPress, onBookOrSos, actionLabel = 'View Details', style }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  const activeFacilities = (hospital.facilities || []).filter(
    (f) => typeof f === 'string' || f?.available !== false
  );
  const availableBeds = hospital.bedSummary?.availableBeds ?? 0;
  const icuAvailable = hospital.bedSummary?.icuAvailable ?? 0;
  const supportedSystems =
    Array.isArray(hospital.supportedSystems) && hospital.supportedSystems.length > 0
      ? hospital.supportedSystems
      : ['allopathy'];

  return (
    <Card onPress={onPress} style={[styles.card, style]}>
      <View style={styles.topRow}>
        <HospitalPhoto
          hospital={hospital}
          width={64}
          height={64}
          borderRadius={RADIUS.md}
          iconSize={24}
        />

        <View style={styles.headerMeta}>
          <Text style={styles.name} numberOfLines={2}>
            {hospital.name}
          </Text>
          {hospital.facilityType ? (
            <Text style={styles.facilityTypeText} numberOfLines={1}>
              {hospital.facilityType}
            </Text>
          ) : null}
          <View style={styles.badgesRow}>
            <StatusBadge
              label={hospital.isOpen ? 'Open' : 'Closed'}
              tone={hospital.isOpen ? 'success' : 'neutral'}
              showDot
            />
            {hospital.emergencyAvailable ? (
              <StatusBadge label="24/7 Emergency" tone="danger" showDot />
            ) : null}
          </View>
          <View style={styles.systemsRow}>
            {supportedSystems.slice(0, 4).map((sysKey) => (
              <View key={sysKey} style={styles.systemPill}>
                <Text style={styles.systemPillText}>
                  {getSystemMeta(sysKey).shortLabel}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {typeof hospital.distanceKm === 'number' ? (
          <View style={styles.distancePill}>
            <Text style={styles.distanceText}>{hospital.distanceKm} km</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.infoBlock}>
        <View style={styles.infoLine}>
          <MapPin size={14} color={COLORS.textMuted} />
          <Text style={styles.infoText} numberOfLines={2}>
            {hospital.address}
            {hospital.city ? `, ${hospital.city}` : ''}
            {hospital.pinCode ? ` - ${hospital.pinCode}` : ''}
          </Text>
        </View>
        <View style={styles.infoLine}>
          <Phone size={14} color={COLORS.primary} />
          <Text style={styles.infoText}>{hospital.phone}</Text>
          <Clock size={14} color={COLORS.textMuted} style={{ marginLeft: 8 }} />
          <Text style={styles.infoText} numberOfLines={1}>
            {hospital.operatingHours || 'Open 24 Hours'}
          </Text>
        </View>
      </View>

      <View style={styles.statsStrip}>
        <View style={styles.statPill}>
          <BedDouble size={14} color={availableBeds > 0 ? COLORS.primary : COLORS.danger} />
          <Text style={styles.statText}>
            {availableBeds} Beds Free ({icuAvailable} ICU)
          </Text>
        </View>
        <View style={styles.statPill}>
          <Stethoscope size={14} color={COLORS.primary} />
          <Text style={styles.statText}>
            {hospital.availableDoctorsCount ?? hospital.totalDoctors ?? 0} Doctors
          </Text>
        </View>
      </View>

      {activeFacilities.length > 0 ? (
        <View style={styles.facilityRow}>
          {activeFacilities.slice(0, 4).map((f) => {
            const label = typeof f === 'string' ? f : f.label;
            const key = typeof f === 'string' ? f : f.code || label;
            return (
              <View key={key} style={styles.facilityChip}>
                <Text style={styles.facilityText}>{label}</Text>
              </View>
            );
          })}
          {activeFacilities.length > 4 ? (
            <View style={styles.facilityChip}>
              <Text style={styles.facilityText}>+{activeFacilities.length - 4} more</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.footerActions}>
        <PrimaryButton
          title={actionLabel}
          size="sm"
          onPress={onPress}
          style={styles.flexBtn}
        />
        {onBookOrSos ? (
          <PrimaryButton
            title="Emergency"
            danger
            size="sm"
            icon={<ShieldAlert size={14} color={COLORS.textInverse} />}
            onPress={onBookOrSos}
          />
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
    padding: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
  },
  iconThumb: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    ...TYPOGRAPHY.h3,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  facilityTypeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 5,
  },
  systemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  systemPill: {
    backgroundColor: COLORS.infoBg,
    borderRadius: RADIUS.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  systemPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.infoText,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  distancePill: {
    backgroundColor: COLORS.navySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  distanceText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.infoText,
    fontVariant: ['tabular-nums'],
  },
  infoBlock: {
    marginTop: SPACING.md,
    gap: 5,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    flexShrink: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: SPACING.md,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  facilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.sm + 2,
  },
  facilityChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  facilityText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  flexBtn: {
    flex: 1,
  },
}));
