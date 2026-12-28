import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  ArrowRight,
  Baby,
  Bone,
  Brain,
  Building2,
  Calendar,
  ChevronRight,
  Droplets,
  Ear,
  Eye,
  HeartPulse,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,
  Thermometer,
  Users,
  Video,
  Wind,
} from 'lucide-react-native';
import {
  CHILDCARE_AGE_BANDS,
  CHILDCARE_OTC_MEDICATIONS,
  CHILDHOOD_VACCINES_0_TO_3,
  PEDIATRIC_DOMAINS,
  PEDIATRIC_PROBLEMS,
  PEDIATRIC_SPECIALTIES,
} from '../../constants/childcareData';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { doctorService } from '../../services/doctorService';
import { hospitalService } from '../../services/hospitalService';
import { appointmentService } from '../../services/appointmentService';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import { usePressMotion } from '../../utils/motion';
import CareSurface from '../common/CareSurface';
import SectionHeader from '../common/SectionHeader';
import EmptyState from '../common/EmptyState';
import DoctorCard from '../appointments/DoctorCard';
import DoctorAvatar from '../appointments/DoctorAvatar';
import HospitalCard from '../hospitals/HospitalCard';

const PROBLEM_ICON_MAP = {
  Thermometer,
  Baby,
  Wind,
  Ear,
  Droplets,
  Sparkles,
  HeartPulse,
  Brain,
  Eye,
  Bone,
  Smile,
  ShieldAlert,
  Users,
};

function ChildcareQuickTile({ item, depthEnabled, reduceMotion, width }) {
  const { LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    pressScale: 0.96,
    pressTranslateY: depthEnabled ? 2 : 0,
  });

  return (
    <Animated.View style={[styles.tileWrap, width < 368 && styles.tileHalf, animatedStyle]}>
      <Pressable
        onPress={item.onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={item.label.replace('\n', ' ')}
        style={({ pressed }) => [
          styles.tileItem,
          width < 368 && styles.tileItemCompact,
          depthEnabled && LAYER_STYLES.cardSubtle,
          pressed && depthEnabled && styles.tilePressed,
        ]}
      >
        <View
          style={[
            styles.tileIconBox,
            width < 368 && { marginBottom: 0 },
            { backgroundColor: item.bg },
            depthEnabled && (item.isDanger ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
          ]}
        >
          {item.icon}
        </View>
        <Text
          style={[styles.tileTitle, width < 368 && styles.tileTitleCompact]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.2}
        >
          {item.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Child-centric Home dashboard content displayed seamlessly when Childcare (0–14y)
 * mode is toggled on. Mirrors the exact MediConnect navy wave, mint plates, layered
 * white cards, and 2-column responsive architecture.
 */
export default function ChildcareHomeContent({
  navigation,
  childAgeBand = 'all',
  onSelectAgeBand,
  appointments = [],
  onSelectAppt,
}) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const reduceMotion = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 960 && fontScale < 1.4;
  const effectiveWidth = width / fontScale;

  const [featuredDoctors, setFeaturedDoctors] = useState([]);
  const [pediatricHospitals, setPediatricHospitals] = useState([]);
  const [activeDomainId, setActiveDomainId] = useState(PEDIATRIC_DOMAINS[0]?.id || 'primary_age');

  const activeDomain = useMemo(
    () => PEDIATRIC_DOMAINS.find((d) => d.id === activeDomainId) || PEDIATRIC_DOMAINS[0],
    [activeDomainId],
  );

  const domainSpecialties = useMemo(
    () => PEDIATRIC_SPECIALTIES.filter((s) => s.domainId === activeDomain?.id),
    [activeDomain],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      doctorService.searchPediatricDoctors({ ageBand: childAgeBand, sortBy: 'rating' }),
      hospitalService.searchPediatricHospitals({}),
    ])
      .then(([docs, hosps]) => {
        if (!active) return;
        setFeaturedDoctors(docs.slice(0, 3));
        setPediatricHospitals(hosps.slice(0, 2));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [childAgeBand]);

  const activeBandMeta = useMemo(
    () => CHILDCARE_AGE_BANDS.find((b) => b.key === childAgeBand) || CHILDCARE_AGE_BANDS[0],
    [childAgeBand],
  );

  const visibleProblems = useMemo(() => {
    if (!childAgeBand || childAgeBand === 'all') return PEDIATRIC_PROBLEMS;
    return PEDIATRIC_PROBLEMS.filter((p) => p.ageBands.includes(childAgeBand));
  }, [childAgeBand]);

  const pediatricAppts = useMemo(
    () =>
      appointments
        .filter(
          (a) =>
            a.status === 'Upcoming' &&
            (a.isChildcareLocal ||
              String(a.doctorId || '').startsWith('doc_ped_') ||
              /pediat|neonat|child/i.test(`${a.specialty || ''} ${a.reason || ''}`)),
        )
        .slice(0, 2),
    [appointments],
  );

  const openPediatricDoctors = ({ specialization = 'All', query = '', domainId = 'All' } = {}) => {
    navigation.navigate('Appointments', {
      initialSection: 'discover',
      childcareMode: true,
      pediatricDomainId: domainId,
      pediatricSpecialization: specialization,
      pediatricProblemQuery: query,
    });
  };

  const quickActions = [
    {
      label: 'Pediatric\nDoctors',
      icon: <Stethoscope size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: () => openPediatricDoctors(),
    },
    {
      label: 'Child\nHospitals',
      icon: <Building2 size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: () => navigation.navigate('NearbyHospitals', { childcareMode: true }),
    },
    {
      label: 'No-Rx OTC\nMeds',
      icon: <Pill size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: () => navigation.navigate('ChildcareMeds'),
    },
    {
      label: '0–3y\nVaccines',
      icon: <Syringe size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: () => navigation.navigate('ChildcareVaccines'),
    },
  ];

  return (
    <View style={[styles.columns, wide && styles.wide]}>
      <View style={wide && styles.mainColumn}>
        <View style={styles.welcome}>
          <Text style={styles.greeting}>Childcare Hub (0–14y)</Text>
          <Text style={TYPOGRAPHY.body}>
            Pediatric specialists by child problem, nearby kids hospitals, no-Rx OTC care & 0–3y vaccines
          </Text>
        </View>

        {/* Signature Layered Navy Wave Hero Card (matching DoseOverview aesthetic) */}
        <View style={styles.heroWrap}>
          {depthEnabled ? (
            <>
              <View style={[styles.heroPlate, styles.heroPlateTeal]} />
              <View style={styles.heroPlate} />
            </>
          ) : null}
          <View style={[styles.heroCard, depthEnabled && LAYER_STYLES.overview]}>
            <CareSurface variant="childcare" radius={22} />

            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <Baby size={14} color={COLORS.tealProgress} />
                <Text style={styles.heroBadgeText}>CHILDCARE MODE • AGES 0 TO 14</Text>
              </View>
              <View style={styles.heroCountPill}>
                <Text style={styles.heroCountText}>{PEDIATRIC_SPECIALTIES.length} Fields</Text>
              </View>
            </View>

            <Text style={styles.heroTitle}>{activeBandMeta.focusTitle}</Text>
            <Text style={styles.heroSubtitle}>{activeBandMeta.focusSummary}</Text>

            {/* Age Group Selector Rail matching DoseOverview translucent time rail */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.ageRail}
              contentContainerStyle={styles.ageRailContent}
            >
              {CHILDCARE_AGE_BANDS.map((band) => {
                const selected = band.key === childAgeBand;
                return (
                  <TouchableOpacity
                    key={band.key}
                    onPress={() => onSelectAgeBand?.(band.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.agePill, selected && styles.agePillActive]}
                  >
                    <Text style={[styles.agePillText, selected && styles.agePillTextActive]}>
                      {band.shortLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.heroActions}>
              <TouchableOpacity
                onPress={() => openPediatricDoctors()}
                accessibilityRole="button"
                style={[styles.heroPrimaryBtn, depthEnabled && LAYER_STYLES.btnSoftMint]}
              >
                <Stethoscope size={15} color={COLORS.navyDark} />
                <Text style={styles.heroPrimaryBtnText}>Find Pediatric Doctor</Text>
                <ArrowRight size={14} color={COLORS.navyDark} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate('ChildcareVaccines')}
                accessibilityRole="button"
                style={styles.heroSecondaryBtn}
              >
                <Syringe size={14} color={COLORS.textInverse} />
                <Text style={styles.heroSecondaryBtnText}>0–3y Vaccines</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 4 Layered Quick Action Tiles */}
        <View style={[styles.tilesRow, effectiveWidth < 368 && { flexWrap: 'wrap' }]}>
          {quickActions.map((item) => (
            <ChildcareQuickTile
              key={item.label}
              item={item}
              depthEnabled={depthEnabled}
              reduceMotion={reduceMotion}
              width={effectiveWidth}
            />
          ))}
        </View>

        {/* Navigable Child Problems -> Responsible Pediatric Specialists */}
        <View style={styles.section}>
          <SectionHeader
            title="What problem is your child facing?"
            actionLabel="All Doctors"
            onActionPress={() => openPediatricDoctors()}
          />
          <View style={styles.problemGrid}>
            {visibleProblems.map((prob) => {
              const IconComp = PROBLEM_ICON_MAP[prob.icon] || Stethoscope;
              const isDanger = prob.tone === 'danger';
              return (
                <TouchableOpacity
                  key={prob.id}
                  activeOpacity={0.85}
                  onPress={() => {
                    const specMeta = PEDIATRIC_SPECIALTIES.find(
                      (s) => s.specialization === prob.specialization,
                    );
                    openPediatricDoctors({
                      domainId: specMeta?.domainId || 'All',
                      specialization: prob.specialization,
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${prob.title} — ${prob.specialization}`}
                  style={[styles.problemCard, depthEnabled && LAYER_STYLES.cardSubtle]}
                >
                  <View
                    style={[
                      styles.problemIcon,
                      { backgroundColor: isDanger ? COLORS.dangerBg : COLORS.primaryLight },
                      depthEnabled && (isDanger ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
                    ]}
                  >
                    <IconComp size={18} color={isDanger ? COLORS.danger : COLORS.primary} />
                  </View>
                  <View style={styles.problemBody}>
                    <Text style={styles.problemTitle} numberOfLines={1}>
                      {prob.title}
                    </Text>
                    <Text style={styles.problemSub} numberOfLines={2}>
                      {prob.subtitle}
                    </Text>
                    <View style={styles.problemSpecPill}>
                      <Text style={styles.problemSpecText} numberOfLines={1}>
                        {prob.specialization}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 2-Tier Pediatric Domains & Specialties Explorer */}
        <View style={styles.section}>
          <SectionHeader
            title={`Pediatric Specialties (${PEDIATRIC_SPECIALTIES.length})`}
            actionLabel="Browse Domain"
            onActionPress={() => openPediatricDoctors({ domainId: activeDomain?.id || 'All' })}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.domainTabsRow}
          >
            {PEDIATRIC_DOMAINS.map((dom) => {
              const selected = dom.id === activeDomain?.id;
              const count = PEDIATRIC_SPECIALTIES.filter((s) => s.domainId === dom.id).length;
              return (
                <TouchableOpacity
                  key={dom.id}
                  onPress={() => setActiveDomainId(dom.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.domainPill, selected && styles.domainPillActive]}
                >
                  <Text style={[styles.domainPillText, selected && styles.domainPillTextActive]}>
                    {dom.label} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {activeDomain ? (
            <Text style={styles.domainSubtitle}>
              {activeDomain.fullLabel} — {activeDomain.shortDesc}
            </Text>
          ) : null}

          <View style={styles.fieldChipsWrap}>
            {domainSpecialties.map((spec) => (
              <TouchableOpacity
                key={spec.id}
                onPress={() =>
                  openPediatricDoctors({
                    domainId: spec.domainId,
                    specialization: spec.specialization,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`${spec.specialization}, ${spec.ageFocus}`}
                style={[
                  styles.fieldChip,
                  effectiveWidth >= 540 && styles.fieldChipHalf,
                  depthEnabled && LAYER_STYLES.cardSubtle,
                ]}
              >
                <View style={styles.fieldChipTop}>
                  <Text style={styles.fieldChipTitle}>{spec.specialization}</Text>
                  <View style={styles.fieldAgeBadge}>
                    <Text style={styles.fieldChipAge}>{spec.ageFocus}</Text>
                  </View>
                </View>
                {spec.clinicalFocus ? (
                  <Text style={styles.fieldChipDesc} numberOfLines={2}>
                    {spec.clinicalFocus}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Featured Pediatric Doctors */}
        <View style={styles.section}>
          <SectionHeader
            title="Available Pediatric Specialists"
            actionLabel="See All"
            onActionPress={() => openPediatricDoctors()}
          />
          {featuredDoctors.map((doc) => (
            <DoctorCard
              key={doc.id}
              doctor={doc}
              onViewProfile={() =>
                navigation.navigate('DoctorProfile', {
                  doctorId: doc.id,
                  preferredConsultationType: 'All',
                })
              }
              onBookAppointment={() =>
                navigation.navigate('BookAppointment', {
                  doctorId: doc.id,
                  preferredConsultationType: doc.consultationTypes?.[0] || 'In-Person',
                })
              }
            />
          ))}
        </View>
      </View>

      {/* Side / Secondary Column */}
      <View style={wide && styles.sideColumn}>
        {/* Newborn Screening & Birth Shield (0–60d) Callout */}
        <View style={styles.section}>
          <SectionHeader
            title="Newborn Screening & Birth Shield (0–60d)"
            actionLabel="Open Shield"
            onActionPress={() => navigation.navigate('NewbornScreening')}
          />
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('NewbornScreening')}
            accessibilityRole="button"
            style={[styles.eduCard, depthEnabled && LAYER_STYLES.card]}
          >
            <View style={styles.eduTop}>
              <View style={[styles.eduIconBox, depthEnabled && LAYER_STYLES.tileMint]}>
                <Baby size={18} color={COLORS.primary} />
              </View>
              <View style={styles.eduHeaderCopy}>
                <Text style={TYPOGRAPHY.h3}>Heel-Prick NBS & Jaundice Checker</Text>
                <Text style={styles.eduMeta}>
                  7 Disease Groups • Birth-Clock & 60d Kasai Window
                </Text>
              </View>
              <ChevronRight size={16} color={COLORS.primary} />
            </View>
            <Text style={styles.eduBody}>
              Coordinate 48–72h Heel-Prick DBS (CH, CAH, G6PD, LC-MS/MS IEM), CCHD oxygen,
              OAE hearing, Jaundice / 6-Swatch Stool Card & Home DBS kit booking.
            </Text>
            <View style={styles.eduTagRow}>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>Heel-Prick NBS</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>Stool Card</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>CCHD & OAE</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>Home DBS Kit</Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* 0–3 Years Vaccination Educator Callout */}
        <View style={styles.section}>
          <SectionHeader
            title="Newborn to 3y Vaccines"
            actionLabel="Open Guide"
            onActionPress={() => navigation.navigate('ChildcareVaccines')}
          />
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ChildcareVaccines')}
            accessibilityRole="button"
            style={[styles.eduCard, depthEnabled && LAYER_STYLES.card]}
          >
            <View style={styles.eduTop}>
              <View style={[styles.eduIconBox, depthEnabled && LAYER_STYLES.tileMint]}>
                <Syringe size={18} color={COLORS.primary} />
              </View>
              <View style={styles.eduHeaderCopy}>
                <Text style={TYPOGRAPHY.h3}>0–3 Years Immunization Educator</Text>
                <Text style={styles.eduMeta}>
                  {CHILDHOOD_VACCINES_0_TO_3.length} milestones • Birth to 3 Years
                </Text>
              </View>
              <ChevronRight size={16} color={COLORS.primary} />
            </View>
            <Text style={styles.eduBody}>
              Learn which vaccines are required from birth (BCG, Hep B, Polio) through age 3 (DTaP,
              Rotavirus, Hib, PCV, MMR, Varicella) and exactly which diseases each vaccine prevents.
            </Text>
            <View style={styles.eduTagRow}>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>At Birth</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>6–14 Wks</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>9–24 Mo</Text>
              </View>
              <View style={styles.eduTag}>
                <Text style={styles.eduTagText}>2–3 Yrs</Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* Emergency No-Prescription Medications Callout */}
        <View style={styles.section}>
          <SectionHeader
            title="Emergency OTC Relief (No Rx)"
            actionLabel="View All"
            onActionPress={() => navigation.navigate('ChildcareMeds')}
          />
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ChildcareMeds')}
            accessibilityRole="button"
            style={[styles.eduCard, depthEnabled && LAYER_STYLES.card]}
          >
            <View style={styles.eduTop}>
              <View style={[styles.eduIconBox, depthEnabled && LAYER_STYLES.tileMint]}>
                <ShieldCheck size={18} color={COLORS.primary} />
              </View>
              <View style={styles.eduHeaderCopy}>
                <Text style={TYPOGRAPHY.h3}>Safe Over-the-Counter Kid Kit</Text>
                <Text style={styles.eduMeta}>
                  {CHILDCARE_OTC_MEDICATIONS.length} no-prescription options • Ages 0–14y
                </Text>
              </View>
              <ChevronRight size={16} color={COLORS.primary} />
            </View>
            <Text style={styles.eduBody}>
              ORS hydration, newborn saline drops, weight-checked pediatric fever relief, barrier
              creams, and clear red-flag signs when not to wait.
            </Text>
          </TouchableOpacity>
        </View>

        {/* Nearby Pediatric / Children's Hospitals */}
        <View style={styles.section}>
          <SectionHeader
            title="Nearby Children’s Hospitals"
            actionLabel="All Hospitals"
            onActionPress={() => navigation.navigate('NearbyHospitals', { childcareMode: true })}
          />
          {pediatricHospitals.map((hosp) => (
            <HospitalCard
              key={hosp.id}
              hospital={hosp}
              onPress={() => navigation.navigate('HospitalDetails', { hospitalId: hosp.id })}
              onBookOrSos={() => navigation.navigate('EmergencySos')}
              actionLabel="Child Hospital Details"
            />
          ))}
        </View>

        {/* Upcoming Childcare Appointments */}
        <View style={styles.section}>
          <SectionHeader
            title="Childcare Visits"
            actionLabel="Manage"
            onActionPress={() =>
              navigation.navigate('Appointments', {
                initialSection: 'myAppointments',
                childcareMode: true,
              })
            }
          />
          {pediatricAppts.length === 0 ? (
            <EmptyState
              icon={<Calendar size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No upcoming pediatric visits"
              message="Book an in-person or video visit with a pediatrician or sub-specialist."
              actionTitle="Find Pediatrician"
              onAction={() => openPediatricDoctors()}
            />
          ) : (
            <View style={[styles.apptListCard, depthEnabled && LAYER_STYLES.card]}>
              {pediatricAppts.map((appt, index) => {
                const isVideo = appt.consultationType === 'Video';
                const videoStatus = appointmentService.isVideoJoinEligible(appt);
                return (
                  <TouchableOpacity
                    key={appt.id}
                    activeOpacity={0.8}
                    onPress={() => onSelectAppt?.(appt)}
                    style={[
                      styles.apptRow,
                      index < pediatricAppts.length - 1 && styles.apptRowBorder,
                    ]}
                  >
                    <DoctorAvatar
                      doctorId={appt.doctorId}
                      name={appt.doctorName}
                      size={44}
                      style={{ marginRight: SPACING.md }}
                    />
                    <View style={styles.apptInfo}>
                      <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
                        {appt.doctorName}
                      </Text>
                      <Text style={styles.apptClinic} numberOfLines={1}>
                        {appt.specialty ? `${appt.specialty} • ` : ''}
                        {isVideo ? 'Video Consultation' : appt.hospitalName}
                      </Text>
                      <Text style={styles.apptDateTime}>
                        {formatDisplayDate(appt.date)} • {formatTime12h(appt.time)}
                      </Text>
                    </View>
                    {videoStatus.eligible && videoStatus.windowStatus === 'ready' ? (
                      <TouchableOpacity
                        onPress={() =>
                          navigation.navigate('VideoConsultation', {
                            appointmentId: appt.id,
                            role: 'patient',
                          })
                        }
                        style={[styles.apptActionPill, { backgroundColor: COLORS.primaryFill }]}
                      >
                        <Video size={13} color={COLORS.textInverse} />
                        <Text style={[styles.apptActionText, { color: COLORS.textInverse }]}>
                          Join
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.apptActionPill}>
                        <Text style={styles.apptActionText}>Details</Text>
                        <ChevronRight size={14} color={COLORS.primary} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Emergency Pediatric SOS Shortcut */}
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => navigation.navigate('EmergencySos')}
          accessibilityRole="button"
          style={[styles.sosBanner, depthEnabled && LAYER_STYLES.card]}
        >
          <ShieldAlert size={18} color={COLORS.danger} />
          <View style={{ flex: 1 }}>
            <Text style={styles.sosTitle}>Pediatric Emergency SOS</Text>
            <Text style={styles.sosSub}>
              Immediate emergency hospital & ambulance dispatch when urgent red-flag signs appear
            </Text>
          </View>
          <ChevronRight size={16} color={COLORS.danger} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) =>
  StyleSheet.create({
    columns: { width: '100%', maxWidth: 1160, alignSelf: 'center' },
    wide: { flexDirection: 'row', gap: 26 },
    mainColumn: { flex: 1, minWidth: 0 },
    sideColumn: { width: '34%' },
    welcome: { gap: 4, marginBottom: 16 },
    greeting: { color: COLORS.textPrimary, fontSize: 25, fontWeight: '700', letterSpacing: -0.7 },
    heroWrap: {
      marginBottom: 14,
      paddingBottom: 9,
      position: 'relative',
    },
    heroPlate: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 4,
      height: 18,
      borderRadius: 14,
      backgroundColor: COLORS.overviewPlateMint,
    },
    heroPlateTeal: {
      left: 28,
      right: 28,
      bottom: 0,
      backgroundColor: COLORS.overviewPlateTeal,
    },
    heroCard: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: 22,
      padding: SPACING.xl,
      overflow: 'hidden',
      position: 'relative',
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: SPACING.sm,
    },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    heroBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: COLORS.tealOnDark,
    },
    heroCountPill: {
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    heroCountText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    heroTitle: {
      fontSize: 21,
      fontWeight: '700',
      color: COLORS.textOnDark,
      letterSpacing: -0.3,
    },
    heroSubtitle: {
      fontSize: 13.5,
      lineHeight: 19,
      color: COLORS.textMutedOnDark,
      marginTop: 4,
    },
    ageRail: {
      marginTop: SPACING.md,
      backgroundColor: COLORS.navyDark,
      borderRadius: RADIUS.md,
      padding: 4,
    },
    ageRailContent: {
      gap: 4,
      flexDirection: 'row',
    },
    agePill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: RADIUS.sm,
      minHeight: 34,
      justifyContent: 'center',
    },
    agePillActive: {
      backgroundColor: COLORS.selectedTime,
      borderBottomWidth: 2,
      borderBottomColor: COLORS.selectedRim,
    },
    agePillText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textMutedOnDark,
    },
    agePillTextActive: {
      color: COLORS.navyDark,
    },
    heroActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: SPACING.md + 2,
    },
    heroPrimaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.selectedTime,
      paddingHorizontal: SPACING.md + 2,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      minHeight: 42,
    },
    heroPrimaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.navyDark,
    },
    heroSecondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      paddingHorizontal: SPACING.md,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      minHeight: 42,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.22)',
    },
    heroSecondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    tilesRow: {
      flexDirection: 'row',
      gap: SPACING.sm + 2,
      marginBottom: SPACING.xl,
    },
    tileWrap: {
      flex: 1,
      minWidth: 0,
    },
    tileHalf: {
      flex: 0,
      flexBasis: '48%',
    },
    tileItem: {
      flex: 1,
      minHeight: 106,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      paddingVertical: SPACING.md,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      ...SHADOWS.subtle,
    },
    tileItemCompact: {
      minHeight: 74,
      flexDirection: 'row',
      justifyContent: 'flex-start',
      paddingHorizontal: 10,
      gap: 8,
    },
    tilePressed: {
      borderBottomWidth: 1.5,
      ...SHADOWS.subtle,
    },
    tileIconBox: {
      width: 42,
      height: 42,
      borderRadius: RADIUS.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    tileTitle: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.textPrimary,
      textAlign: 'center',
      lineHeight: 15,
    },
    tileTitleCompact: {
      flex: 1,
      textAlign: 'left',
      lineHeight: 14,
    },
    section: {
      marginBottom: SPACING.xl,
    },
    problemGrid: {
      gap: SPACING.sm + 2,
    },
    problemCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
    },
    problemIcon: {
      width: 42,
      height: 42,
      borderRadius: RADIUS.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    problemBody: {
      flex: 1,
      minWidth: 0,
    },
    problemTitle: {
      fontSize: 14.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    problemSub: {
      fontSize: 12,
      color: COLORS.textSecondary,
      lineHeight: 16,
      marginTop: 2,
    },
    problemSpecPill: {
      alignSelf: 'flex-start',
      marginTop: 6,
      backgroundColor: COLORS.primarySoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    problemSpecText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.primary,
    },
    domainTabsRow: {
      gap: 8,
      paddingBottom: 8,
    },
    domainPill: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      minHeight: 36,
      justifyContent: 'center',
    },
    domainPillActive: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    domainPillText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.textSecondary,
    },
    domainPillTextActive: {
      color: COLORS.textInverse,
    },
    domainSubtitle: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginBottom: 10,
      lineHeight: 17,
    },
    fieldChipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    fieldChip: {
      width: '100%',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 4,
    },
    fieldChipHalf: {
      width: '48.8%',
    },
    fieldChipTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    fieldChipTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textPrimary,
      flex: 1,
    },
    fieldAgeBadge: {
      backgroundColor: COLORS.primarySoft,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    fieldChipAge: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.primary,
    },
    fieldChipDesc: {
      fontSize: 12,
      color: COLORS.textSecondary,
      lineHeight: 16,
    },
    eduCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.lg,
      gap: SPACING.sm,
      ...SHADOWS.card,
    },
    eduTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    eduIconBox: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    eduHeaderCopy: {
      flex: 1,
      minWidth: 0,
    },
    eduMeta: {
      ...TYPOGRAPHY.caption,
      color: COLORS.primary,
      fontWeight: '700',
      marginTop: 1,
    },
    eduBody: {
      fontSize: 13,
      lineHeight: 18,
      color: COLORS.textSecondary,
    },
    eduTagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    eduTag: {
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    eduTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.primary,
    },
    apptListCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      ...SHADOWS.card,
    },
    apptRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: SPACING.lg,
    },
    apptRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    apptInfo: {
      flex: 1,
      marginRight: SPACING.sm,
    },
    apptClinic: {
      fontSize: 13,
      color: COLORS.textSecondary,
      marginTop: 1,
    },
    apptDateTime: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.primary,
      marginTop: 4,
    },
    apptActionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      gap: 2,
    },
    apptActionText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.primary,
    },
    sosBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: COLORS.dangerBg,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
      padding: SPACING.md + 2,
    },
    sosTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.danger,
    },
    sosSub: {
      fontSize: 12,
      color: COLORS.textSecondary,
      marginTop: 2,
      lineHeight: 16,
    },
  }),
);
