import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import {
  Award,
  Building2,
  Calendar,
  ExternalLink,
  Globe,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  Stethoscope,
  Video,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { doctorService } from '../services/doctorService';
import {
  formatConsultFee,
  getSystemMeta,
} from '../features/medicalSystems/medicalSystemsCatalog';
import { addDays, formatDisplayDate, toLocalDateString } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import PrimaryButton from '../components/common/PrimaryButton';
import EmptyState from '../components/common/EmptyState';

function ClinicLocationMapCard({ doctor, hospital }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const openExternalMaps = () => {
    const query = encodeURIComponent(
      `${doctor.hospitalName}, ${doctor.hospitalAddress || doctor.city || ''}`
    );
    const coords = doctor.coordinates;
    const url =
      coords && typeof coords.latitude === 'number'
        ? Platform.select({
            ios: `maps:0,0?q=${query}@${coords.latitude},${coords.longitude}`,
            android: `geo:${coords.latitude},${coords.longitude}?q=${query}`,
            default: `https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`,
          })
        : `https://www.google.com/maps/search/?api=1&query=${query}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View style={styles.mapCard}>
      <View style={styles.mapPreview}>
        <Svg width="100%" height="118" viewBox="0 0 320 118" preserveAspectRatio="none">
          <Rect x="0" y="0" width="320" height="118" fill={COLORS.primaryLight} />
          <Path d="M0 30 L320 55" stroke={COLORS.textInverse} strokeWidth="6" />
          <Path d="M0 86 L320 68" stroke={COLORS.textInverse} strokeWidth="5" />
          <Path d="M75 0 L95 118" stroke={COLORS.textInverse} strokeWidth="6" />
          <Path d="M210 0 L195 118" stroke={COLORS.textInverse} strokeWidth="5" />
          <Line x1="135" y1="0" x2="155" y2="118" stroke={COLORS.mintBorder} strokeWidth="3" />
          <Circle cx="160" cy="58" r="24" fill="rgba(0, 110, 102, 0.14)" />
          <Circle cx="160" cy="58" r="8" fill={COLORS.primary} stroke={COLORS.textInverse} strokeWidth="2.5" />
        </Svg>
        <View style={styles.mapPinLabel}>
          <MapPin size={12} color={COLORS.primary} />
          <Text style={styles.mapPinText} numberOfLines={1}>
            {doctor.hospitalName}
          </Text>
        </View>
      </View>

      <View style={styles.mapInfoBody}>
        <View style={styles.mapInfoTextCol}>
          <Text style={TYPOGRAPHY.h3}>{doctor.hospitalName}</Text>
          <Text style={styles.addressText}>{doctor.hospitalAddress}</Text>
          {hospital?.facilities?.length ? (
            <View style={styles.facilityWrap}>
              {hospital.facilities
                .filter((f) => typeof f === 'string' || f?.available !== false)
                .map((f) => {
                  const label = typeof f === 'string' ? f : f.label;
                  const key = typeof f === 'string' ? f : f.code || label;
                  return (
                    <View key={key} style={styles.facilityChip}>
                      <Text style={styles.facilityText}>{label}</Text>
                    </View>
                  );
                })}
            </View>
          ) : null}
          {doctor.hospitalPhone ? (
            <View style={styles.phoneRow}>
              <Phone size={13} color={COLORS.primary} />
              <Text style={styles.phoneText}>{doctor.hospitalPhone}</Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          onPress={openExternalMaps}
          style={styles.directionsBtn}
          accessibilityRole="button"
          accessibilityLabel="Open clinic location in maps"
        >
          <ExternalLink size={14} color={COLORS.primary} />
          <Text style={styles.directionsText}>Open Maps</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function DoctorProfileScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { doctorId, preferredConsultationType = 'All' } = route.params || {};
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [doctor, setDoctor] = useState(null);
  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(toLocalDateString(new Date()));
  const [selectedMode, setSelectedMode] = useState('In-Person');
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const dateStrip = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(toLocalDateString(new Date()), i);
    const parsed = new Date(`${d}T00:00:00`);
    return {
      dateStr: d,
      dayName:
        i === 0
          ? 'Today'
          : i === 1
            ? 'Tomorrow'
            : parsed.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: parsed.getDate(),
      month: parsed.toLocaleDateString('en-US', { month: 'short' }),
    };
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      doctorService.getDoctorById(doctorId),
      doctorService.getHospitals(),
    ])
      .then(([doc, hospitals]) => {
        if (!active) return;
        setDoctor(doc);
        if (doc) {
          const matchedHospital =
            hospitals.find((h) => h.id === doc.hospitalId) || null;
          setHospital(matchedHospital);

          const defaultMode =
            preferredConsultationType !== 'All' &&
            doc.consultationTypes?.includes(preferredConsultationType)
              ? preferredConsultationType
              : doc.consultationTypes?.[0] || 'In-Person';
          setSelectedMode(defaultMode);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [doctorId, preferredConsultationType]);

  useEffect(() => {
    let active = true;
    if (!doctor) return undefined;
    doctorService
      .getAvailableSlotsForDoctor(doctor.id, selectedDate, selectedMode)
      .then((list) => {
        if (active) {
          setSlots(list);
          setSlotsLoading(false);
        }
      })
      .catch(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [doctor, selectedDate, selectedMode]);

  const startBooking = (preselectedTime = null) => {
    if (!doctor) return;
    navigation.navigate('BookAppointment', {
      doctorId: doctor.id,
      preferredConsultationType: selectedMode,
      preselectedDate: selectedDate,
      preselectedTime,
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Doctor Profile" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading clinician profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!doctor) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Doctor Profile" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <EmptyState
            icon={<Stethoscope size={24} color={COLORS.primary} />}
            title="Doctor profile not found"
            message="The requested doctor record could not be loaded."
            actionTitle="Go Back"
            onAction={() => navigation.goBack()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const supportsVideo = doctor.consultationTypes?.includes('Video');
  const supportsInPerson = doctor.consultationTypes?.includes('In-Person');
  const systemMeta = getSystemMeta(doctor.medicalSystemKey || 'allopathy');
  const isNonAllopathy = systemMeta.key !== 'allopathy';
  const currency = doctor.currency || 'USD';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Doctor Profile"
        subtitle={doctor.specialization}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Identity Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>

            <View style={styles.heroPortraitFrame}>
              <DoctorAvatar
                doctorId={doctor.id}
                name={doctor.fullName}
                photoUrl={doctor.photoUrl}
                size={92}
                fallbackColor={doctor.avatarTone || COLORS.primaryFill}
                borderColor={COLORS.mintBorder}
                borderWidth={2}
              />
            </View>
            <View style={styles.heroMeta}>
              <View style={styles.nameRow}>
                <Text style={TYPOGRAPHY.h1}>{doctor.fullName}</Text>
                <ShieldCheck size={18} color={COLORS.primary} />
              </View>
              {doctor.domain ? (
                <Text style={styles.domainOverline} numberOfLines={1}>
                  {doctor.category && doctor.category !== doctor.domain
                    ? `${doctor.category} • ${doctor.domain}`
                    : doctor.domain}
                </Text>
              ) : null}
              <Text style={styles.specialization}>{doctor.specialization}</Text>
              <View style={styles.systemMetaPill}>
                <Text style={styles.systemMetaPillText}>
                  {systemMeta.shortLabel}
                  {doctor.degreeQualification ? ` · ${doctor.degreeQualification}` : ''}
                </Text>
              </View>
              <Text style={styles.qualifications}>{doctor.qualifications}</Text>
              <View style={styles.statRow}>
                <View style={styles.statPill}>
                  <Award size={13} color={COLORS.primary} />
                  <Text style={styles.statPillText}>
                    {doctor.experienceYears} yrs experience
                  </Text>
                </View>
                <View style={[styles.statPill, styles.ratingPill]}>
                  <Star size={13} color={COLORS.warning} fill={COLORS.warning} />
                  <Text style={styles.ratingText}>
                    {Number(doctor.rating || 0).toFixed(1)} ({doctor.reviewCount} reviews)
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Registration & Languages */}
          <View style={styles.regBox}>
            <View style={styles.regRow}>
              <ShieldCheck size={15} color={COLORS.primary} />
              <Text style={styles.regText}>
                Reg. {doctor.registrationNumber} • {doctor.registrationCouncil}
              </Text>
            </View>
            <View style={styles.regRow}>
              <Globe size={15} color={COLORS.secondaryDark} />
              <Text style={styles.regText}>
                Languages: {(doctor.languages || ['English']).join(', ')}
              </Text>
            </View>
          </View>
        </View>

        {/* Calm Respectful Scope Notice for Non-Allopathy Practitioners */}
        {isNonAllopathy ? (
          <View style={styles.scopeDisclaimerCard}>
            <ShieldCheck size={16} color={COLORS.infoText} />
            <Text style={styles.scopeDisclaimerText}>
              {doctor.scopeDisclaimer || systemMeta.scopeDisclaimer}
            </Text>
          </View>
        ) : null}

        {/* Consultation Fees */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Consultation Fees</Text>
          <View style={styles.feeCardsRow}>
            <View
              style={[
                styles.feeCard,
                !supportsInPerson && styles.feeCardDisabled,
              ]}
            >
              <View style={styles.feeCardHead}>
                <Building2 size={16} color={COLORS.primary} />
                <Text style={styles.feeCardTitle}>In-Person Visit</Text>
              </View>
              <Text style={styles.feeAmount}>
                {supportsInPerson ? formatConsultFee(doctor.inPersonFee, currency) : 'Unavailable'}
              </Text>
              <Text style={styles.feeSub}>{doctor.hospitalName}</Text>
            </View>

            <View
              style={[
                styles.feeCard,
                styles.feeCardVideo,
                !supportsVideo && styles.feeCardDisabled,
              ]}
            >
              <View style={styles.feeCardHead}>
                <Video size={16} color={COLORS.secondaryDark} />
                <Text style={styles.feeCardTitle}>Video Consult</Text>
              </View>
              <Text style={styles.feeAmount}>
                {supportsVideo
                  ? formatConsultFee(doctor.videoFee ?? doctor.inPersonFee, currency)
                  : 'Unavailable'}
              </Text>
              <Text style={styles.feeSub}>
                {supportsVideo ? 'Encrypted waiting room' : 'Clinic visit only'}
              </Text>
            </View>
          </View>
        </View>

        {/* About & Expertise */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>About {doctor.fullName}</Text>
          <Text style={styles.aboutText}>{doctor.about}</Text>

          {doctor.subSpecialties?.length ? (
            <View style={styles.tagBlock}>
              <Text style={styles.tagHeading}>Areas of Expertise</Text>
              <View style={styles.chipWrap}>
                {doctor.subSpecialties.map((item) => (
                  <View key={item} style={styles.chip}>
                    <Text style={styles.chipText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {doctor.diseasesTreated?.length ? (
            <View style={styles.tagBlock}>
              <Text style={styles.tagHeading}>Diseases & Conditions Treated</Text>
              <View style={styles.chipWrap}>
                {doctor.diseasesTreated.map((item) => (
                  <View key={item} style={[styles.chip, styles.chipSoft]}>
                    <Text style={[styles.chipText, styles.chipSoftText]}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {doctor.symptomsHandled?.length ? (
            <View style={styles.tagBlock}>
              <Text style={styles.tagHeading}>Common Symptoms Addressed</Text>
              <View style={styles.chipWrap}>
                {doctor.symptomsHandled.map((item) => (
                  <View key={item} style={styles.chip}>
                    <Text style={styles.chipText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {doctor.subTags?.length ? (
            <View style={styles.tagBlock}>
              <Text style={styles.tagHeading}>Searchable Conditions & Triage Tags</Text>
              <View style={styles.chipWrap}>
                {doctor.subTags.map((tag) => (
                  <View key={tag} style={styles.chip}>
                    <Text style={styles.chipText}>{tag}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {/* Hospital & Location Map */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Hospital & Clinic Location</Text>
          <ClinicLocationMapCard doctor={doctor} hospital={hospital} />
        </View>

        {/* Available Appointment Dates & Time Slots */}
        <View style={styles.sectionCard}>
          <View style={styles.slotsHeaderRow}>
            <View style={styles.slotsTitleWrap}>
              <Calendar size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitleNoMargin}>Available Time Slots</Text>
            </View>
            {supportsInPerson && supportsVideo ? (
              <View style={styles.modeSwitch}>
                {['In-Person', 'Video'].map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    onPress={() => setSelectedMode(mode)}
                    style={[
                      styles.modeSwitchBtn,
                      selectedMode === mode && styles.modeSwitchBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeSwitchText,
                        selectedMode === mode && styles.modeSwitchTextActive,
                      ]}
                    >
                      {mode}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dateStrip}
          >
            {dateStrip.map((item) => {
              const active = item.dateStr === selectedDate;
              return (
                <TouchableOpacity
                  key={item.dateStr}
                  onPress={() => setSelectedDate(item.dateStr)}
                  style={[styles.datePill, active && styles.datePillActive]}
                >
                  <Text style={[styles.datePillDay, active && styles.datePillTextActive]}>
                    {item.dayName}
                  </Text>
                  <Text style={[styles.datePillNum, active && styles.datePillTextActive]}>
                    {item.dayNum} {item.month}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {slotsLoading ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 16 }} />
          ) : slots.length === 0 ? (
            <Text style={styles.noSlotsText}>
              No consultation slots on {formatDisplayDate(selectedDate)}. Try another day.
            </Text>
          ) : (
            <View style={styles.slotsGrid}>
              {slots.map((slot) => (
                <TouchableOpacity
                  key={slot.time}
                  disabled={!slot.available}
                  onPress={() => startBooking(slot.time)}
                  accessibilityRole="button"
                  accessibilityLabel={`${slot.label}, ${slot.available ? 'Available' : slot.reason}`}
                  style={[
                    styles.slotBtn,
                    !slot.available && styles.slotBtnDisabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.slotBtnText,
                      !slot.available && styles.slotBtnTextDisabled,
                    ]}
                  >
                    {slot.label}
                  </Text>
                  {slot.booked ? (
                    <Text style={styles.slotBookedTag}>Booked</Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Patient Reviews */}
        <View style={styles.sectionCard}>
          <View style={styles.reviewsHeader}>
            <Text style={styles.sectionTitleNoMargin}>Patient Reviews</Text>
            <View style={styles.ratingSummary}>
              <Star size={15} color={COLORS.warning} fill={COLORS.warning} />
              <Text style={styles.ratingSummaryText}>
                {Number(doctor.rating || 0).toFixed(1)} out of 5 ({doctor.reviewCount})
              </Text>
            </View>
          </View>

          {(doctor.reviews || []).map((rev, idx) => (
            <View
              key={rev.id || idx}
              style={[
                styles.reviewItem,
                idx < (doctor.reviews || []).length - 1 && styles.reviewBorder,
              ]}
            >
              <View style={styles.reviewTop}>
                <Text style={styles.reviewerName}>{rev.patientName}</Text>
                <Text style={styles.reviewDate}>{rev.date}</Text>
              </View>
              <View style={styles.reviewStars}>
                <Star size={12} color={COLORS.warning} fill={COLORS.warning} />
                <Text style={styles.reviewScore}>{rev.rating}</Text>
              </View>
              <Text style={styles.reviewComment}>{rev.comment}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Sticky Bottom Book CTA */}
      <View style={styles.stickyFooter}>
        <View style={[styles.footerInner, isWide && styles.footerInnerWide]}>
          <View>
            <Text style={styles.footerFeeLabel}>
              {selectedMode} Fee
            </Text>
            <Text style={styles.footerFeeVal}>
              {formatConsultFee(
                selectedMode === 'Video' ? (doctor.videoFee ?? doctor.inPersonFee) : doctor.inPersonFee,
                currency
              )}
            </Text>
          </View>
          <PrimaryButton
            title="Book Appointment"
            onPress={() => startBooking(null)}
            style={styles.bookBtn}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 110,
    gap: SPACING.md,
  },
  scrollContentWide: {
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    backgroundColor: COLORS.background,
  },
  loadingText: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.md,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.card,
  },
  heroTop: {
    flexDirection: 'row',

    alignItems: 'center',
    gap: SPACING.md,
  },
  heroPortraitFrame: {
    padding: 3,
    borderRadius: 52,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },

  heroMeta: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  domainOverline: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  specialization: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 2,
  },
  systemMetaPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.infoBg,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 4,
  },
  systemMetaPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.infoText,
  },
  scopeDisclaimerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.infoBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  scopeDisclaimerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: COLORS.infoText,
  },
  qualifications: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: SPACING.sm,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  ratingPill: {
    backgroundColor: COLORS.warningBg,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  regBox: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 6,
  },
  regRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  regText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
    flex: 1,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.subtle,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    marginBottom: SPACING.md,
  },
  sectionTitleNoMargin: {
    ...TYPOGRAPHY.h2,
  },
  feeCardsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  feeCard: {
    flex: 1,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  feeCardVideo: {
    backgroundColor: COLORS.secondaryLight,
    borderColor: COLORS.secondary,
  },
  feeCardDisabled: {
    opacity: 0.55,
  },
  feeCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  feeCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  feeAmount: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  feeSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  aboutText: {
    ...TYPOGRAPHY.body,
    lineHeight: 21,
  },
  tagBlock: {
    marginTop: SPACING.md,
  },
  tagHeading: {
    ...TYPOGRAPHY.label,
    marginBottom: SPACING.xs + 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  chipSoft: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryLight,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chipSoftText: {
    color: COLORS.primary,
  },
  mapCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
    backgroundColor: COLORS.background,
  },
  mapPreview: {
    height: 118,
    position: 'relative',
  },
  mapPinLabel: {
    position: 'absolute',
    bottom: 8,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    ...SHADOWS.subtle,
  },
  mapPinText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
    maxWidth: 200,
  },
  mapInfoBody: {
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  mapInfoTextCol: {
    flex: 1,
  },
  addressText: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    marginTop: 2,
  },
  facilityWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.sm,
  },
  facilityChip: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  facilityText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm,
  },
  phoneText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  directionsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  directionsText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  slotsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    gap: 8,
  },
  slotsTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  modeSwitchBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  modeSwitchBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  modeSwitchText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeSwitchTextActive: {
    color: COLORS.textInverse,
  },
  dateStrip: {
    gap: 8,
    paddingBottom: SPACING.md,
  },
  datePill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    minWidth: 74,
  },
  datePillActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  datePillDay: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  datePillNum: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  datePillTextActive: {
    color: COLORS.textInverse,
  },
  noSlotsText: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotBtn: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
  },
  slotBtnDisabled: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.borderLight,
    opacity: 0.6,
  },
  slotBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  slotBtnTextDisabled: {
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  slotBookedTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.danger,
    marginTop: 2,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  ratingSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ratingSummaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reviewItem: {
    paddingVertical: SPACING.sm,
  },
  reviewBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  reviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewerName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reviewDate: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  reviewStars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  reviewScore: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  reviewComment: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    marginTop: 4,
  },
  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    ...SHADOWS.elevated,
  },
  footerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  footerInnerWide: {
    maxWidth: 840,
    width: '100%',
    alignSelf: 'center',
  },
  footerFeeLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  footerFeeVal: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
    fontVariant: ['tabular-nums'],
  },
  bookBtn: {
    flex: 1,
    maxWidth: 260,
  },
}));
