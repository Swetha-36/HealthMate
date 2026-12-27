import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Building2,
  CalendarClock,
  MapPin,
  ShieldCheck,
  Star,
  Video,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { formatConsultFee, getSystemMeta } from '../../features/medicalSystems/medicalSystemsCatalog';
import PrimaryButton from '../common/PrimaryButton';
import SecondaryButton from '../common/SecondaryButton';
import DoctorAvatar from './DoctorAvatar';

export default function DoctorCard({
  doctor,
  preferredConsultationType = 'All',
  onViewProfile,
  onBookAppointment,
  style,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const supportsVideo = doctor.consultationTypes?.includes('Video');
  const supportsInPerson = doctor.consultationTypes?.includes('In-Person');

  const displayFee =
    preferredConsultationType === 'Video' && doctor.videoFee != null
      ? doctor.videoFee
      : doctor.inPersonFee ?? doctor.videoFee ?? 0;

  const isAvailableToday = doctor.availabilityStatus === 'Available Today';
  const sysMeta = getSystemMeta(doctor.medicalSystemKey || 'allopathy');
  const councilShort = String(doctor.registrationCouncil || sysMeta.councilName || '')
    .split('—')[0]
    .trim();
  const degreeShort = String(doctor.degreeQualification || doctor.qualifications || '')
    .split('(')[0]
    .trim();
  const langLabel = Array.isArray(doctor.languages) && doctor.languages.length
    ? doctor.languages.slice(0, 3).join(', ')
    : '';
  const currency = doctor.currency || 'USD';

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.card, style]}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onViewProfile}
        accessibilityRole="button"
        accessibilityLabel={`Doctor card for ${doctor.fullName}, ${doctor.specialization}`}
      >
        {/* Top Row: Avatar, Identity, Rating */}
      <View style={styles.topRow}>
        <DoctorAvatar
          doctorId={doctor.id}
          name={doctor.fullName}
          photoUrl={doctor.photoUrl}
          size={58}
          fallbackColor={doctor.avatarTone || COLORS.primaryFill}
        />

        <View style={styles.identityCol}>
          <View style={styles.nameRow}>
            <Text style={styles.doctorName} numberOfLines={1}>
              {doctor.fullName}
            </Text>
            <ShieldCheck size={15} color={COLORS.primary} />
          </View>
          <Text style={styles.specialization} numberOfLines={1}>
            {doctor.specialization}
          </Text>
          {!doctor.isChildcare ? (
            <View style={styles.systemBadge}>
              <Text style={styles.systemBadgeText} numberOfLines={1}>
                {sysMeta.shortLabel}
                {degreeShort ? ` · ${degreeShort}` : ''}
                {councilShort ? ` · ${councilShort}` : ''}
              </Text>
            </View>
          ) : null}
          {doctor.domain && doctor.isChildcare ? (
            <Text style={styles.domainMeta} numberOfLines={1}>
              {doctor.domain}
              {doctor.ageRangeLabel ? ` • ${doctor.ageRangeLabel}` : ''}
            </Text>
          ) : null}
          <Text style={styles.qualifications} numberOfLines={1}>
            {doctor.experienceYears} yrs exp.
            {langLabel ? ` • ${langLabel}` : ''}
          </Text>
        </View>

        <View style={styles.ratingBox}>
          <Star size={13} color={COLORS.warning} fill={COLORS.warning} />
          <Text style={styles.ratingValue}>{Number(doctor.rating || 0).toFixed(1)}</Text>
          <Text style={styles.reviewCount}>({doctor.reviewCount || 0})</Text>
        </View>
      </View>

      {/* Hospital + Location + Distance */}
      <View style={styles.clinicBox}>
        <View style={styles.clinicRow}>
          <Building2 size={14} color={COLORS.primary} />
          <Text style={styles.hospitalName} numberOfLines={1}>
            {doctor.hospitalName}
          </Text>
        </View>
        <View style={styles.clinicRow}>
          <MapPin size={14} color={COLORS.textMuted} />
          <Text style={styles.locationText} numberOfLines={1}>
            {doctor.area ? `${doctor.area}, ` : ''}
            {doctor.city || doctor.hospitalAddress}
            {typeof doctor.distanceKm === 'number'
              ? ` • ${doctor.distanceKm} km away`
              : ''}
          </Text>
        </View>
      </View>

      {doctor.roleSummary && !doctor.isChildcare ? (
        <Text style={styles.roleSummary} numberOfLines={1}>
          {doctor.roleSummary}
        </Text>
      ) : null}

      {/* Consultation Modes & Availability Status */}
      <View style={styles.badgesRow}>
        {supportsInPerson ? (
          <View style={styles.modeBadge}>
            <Building2 size={12} color={COLORS.primary} />
            <Text style={styles.modeBadgeText}>
              In-Person {formatConsultFee(doctor.inPersonFee, currency)}
            </Text>
          </View>
        ) : null}
        {supportsVideo ? (
          <View style={[styles.modeBadge, styles.videoModeBadge]}>
            <Video size={12} color={COLORS.secondaryDark} />
            <Text style={styles.videoModeText}>
              Video {formatConsultFee(doctor.videoFee ?? doctor.inPersonFee, currency)}
            </Text>
          </View>
        ) : null}
        <View
          style={[
            styles.availBadge,
            isAvailableToday ? styles.availBadgeToday : styles.availBadgeLater,
          ]}
        >
          <View
            style={[
              styles.availDot,
              {
                backgroundColor: isAvailableToday
                  ? COLORS.primary
                  : COLORS.warningText,
              },
            ]}
          />
          <Text
            style={[
              styles.availText,
              {
                color: isAvailableToday ? COLORS.primary : COLORS.warningText,
              },
            ]}
          >
            {doctor.availabilityStatus || 'Available'}
          </Text>
        </View>
      </View>

      {/* Next Slot + Fee Strip */}
      <View style={styles.slotStrip}>
        <View style={styles.nextSlotWrap}>
          <CalendarClock size={14} color={COLORS.primary} />
          <View>
            <Text style={styles.nextSlotLabel}>Next Available Slot</Text>
            <Text style={styles.nextSlotValue}>
              {doctor.nextSlot?.label || 'Check schedule'}
            </Text>
          </View>
        </View>
        <View style={styles.feeWrap}>
          <Text style={styles.feeLabel}>Consultation</Text>
          <Text style={styles.feeValue}>{formatConsultFee(displayFee, currency)}</Text>
        </View>
      </View>
      </TouchableOpacity>

      {/* Action Buttons */}
      <View style={styles.actionsRow}>
        <SecondaryButton
          title="View Profile"
          size="sm"
          onPress={onViewProfile}
          style={styles.actionBtn}
        />
        <PrimaryButton
          title="Book Appointment"
          size="sm"
          onPress={onBookAppointment}
          style={styles.actionBtn}
        />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  identityCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  doctorName: {
    ...TYPOGRAPHY.h3,
    fontSize: 16,
    flexShrink: 1,
  },
  specialization: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 2,
  },
  domainMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  systemBadge: {
    alignSelf: 'flex-start',
    marginTop: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.infoBg,
    maxWidth: '100%',
  },
  systemBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.infoText,
  },
  roleSummary: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs + 2,
  },
  qualifications: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.warningBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  ratingValue: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  reviewCount: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  clinicBox: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 5,
  },
  clinicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hospitalName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  locationText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    flex: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.md,
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    fontVariant: ['tabular-nums'],
  },
  videoModeBadge: {
    backgroundColor: COLORS.secondaryLight,
  },
  videoModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondaryDark,
    fontVariant: ['tabular-nums'],
  },
  availBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  availBadgeToday: {
    backgroundColor: COLORS.successBg,
  },
  availBadgeLater: {
    backgroundColor: COLORS.warningBg,
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  availText: {
    fontSize: 11,
    fontWeight: '700',
  },
  slotStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.md,
  },
  nextSlotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  nextSlotLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  nextSlotValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  feeWrap: {
    alignItems: 'flex-end',
  },
  feeLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  feeValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  actionBtn: {
    flex: 1,
  },
}));
