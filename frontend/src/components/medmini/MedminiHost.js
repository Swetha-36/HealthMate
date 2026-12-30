import React, { useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, Text, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, ChevronLeft, Compass } from 'lucide-react-native';
import { isMedminiEnabled } from '../../constants/featureFlags';
import { useAppTheme, createThemedStyles } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { MedminiProvider, useMedmini } from '../../contexts/MedminiContext';
import { guides, patientTabs } from '../../services/medminiGuides';
import { SpotlightProvider, SPOTLIGHT_TOURS, useSpotlightRegistry } from './SpotlightRegistry';
import MedminiSpotlightOverlay from './MedminiSpotlightOverlay';
import MedminiChatModal from './MedminiChatModal';
import MedminiLauncher from './MedminiLauncher';
import CareSurface from '../common/CareSurface';

export default function MedminiHost({ children, navigation, screen }) {
  const {
    profile,
    medicines,
    todaySchedule,
    appointments,
    documents,
    activePharmacyOrder,
    activeCareBooking,
    diagnosticBookings,
    activeRecoveryPlan,
    session,
    authSession,
  } = useAppData();
  const readOnlyData = useMemo(
    () => ({
      profile,
      medicines,
      todaySchedule,
      appointments,
      documents,
      activePharmacyOrder,
      activeCareBooking,
      diagnosticBookings,
      activeRecoveryPlan,
      session,
      authSession,
    }),
    [
      profile,
      medicines,
      todaySchedule,
      appointments,
      documents,
      activePharmacyOrder,
      activeCareBooking,
      diagnosticBookings,
      activeRecoveryPlan,
      session,
      authSession,
    ],
  );
  if (!isMedminiEnabled()) return children;
  return (
    <SpotlightProvider>
      <MedminiProvider readOnlyData={readOnlyData} navigation={navigation} screen={screen}>
        <View style={hostStyles.flex}>
          <View style={hostStyles.flex}>{children}</View>
          <GuideDock />
          <SpotlightTourController />
          <MedminiChatModal />
        </View>
      </MedminiProvider>
    </SpotlightProvider>
  );
}

function SpotlightTourController() {
  const registry = useSpotlightRegistry();
  const {
    screen,
    authorized,
    chatOpen,
    launcherVisible,
    spotlightTour,
    startSpotlightTour,
    nextSpotlightStep,
    prevSpotlightStep,
    closeSpotlightTour,
  } = useMedmini();
  const autoLaunchedRef = useRef(new Set());

  // First-visit auto-launch (600ms settle delay) on Home & Appointments only when unobstructed
  useEffect(() => {
    if (!registry?.toursLoaded || !authorized || !launcherVisible || chatOpen || spotlightTour) {
      return undefined;
    }
    const tourDef = SPOTLIGHT_TOURS[screen];
    if (!tourDef) return undefined;
    if (registry.hasSeenTour(tourDef.id) || autoLaunchedRef.current.has(tourDef.id)) {
      return undefined;
    }
    const timer = setTimeout(() => {
      autoLaunchedRef.current.add(tourDef.id);
      startSpotlightTour(tourDef.id, 0);
    }, 600);
    return () => clearTimeout(timer);
  }, [authorized, chatOpen, launcherVisible, registry, screen, spotlightTour, startSpotlightTour]);

  const activeTourDef = spotlightTour ? SPOTLIGHT_TOURS[spotlightTour.tourId] : null;
  if (!activeTourDef) return null;

  const finishTour = () => {
    registry?.markTourSeen(activeTourDef.id);
    closeSpotlightTour();
  };

  return (
    <MedminiSpotlightOverlay
      tour={activeTourDef}
      stepIndex={spotlightTour.index}
      onNext={nextSpotlightStep}
      onBack={prevSpotlightStep}
      onSkip={finishTour}
      onComplete={finishTour}
    />
  );
}

function GuideDock() {
  const s = useStyles();
  const { guide, screen, launcherVisible, spotlightTour } =
    useMedmini();
  const { bottom } = useSafeAreaInsets();
  const tab = patientTabs.includes(screen);
  if (!launcherVisible || spotlightTour) return null;
  if (tab || !guides[screen]) {
    return (
      <>
        {tab && guide && <GuidePanel />}
        <View pointerEvents="box-none" style={[s.float, {bottom: bottom + (tab ? 88 : 18)}]}>
          <MedminiLauncher />
        </View>
      </>
    );
  }
  return <GuidePanel />;
}

function GuidePanel() {
  const { COLORS } = useAppTheme();
  const s = useStyles();
  const { guide, screen, startGuide, moveGuide, endGuide } = useMedmini();
  const { bottom } = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const tab = patientTabs.includes(screen);
  const plan = guide?.route === screen ? guide : null;
  return (
    <View style={[s.wrap, { paddingBottom: tab ? 6 : Math.max(6, bottom) }]}>
      {plan ? (
        <View style={s.panel}>
          <CareSurface radius={18} />
          <View style={s.row}>
            <Text style={s.title} numberOfLines={1}>
              {width < 365 && !tab && plan.steps.length > 1 ? 'Step' : plan.label}
              {plan.steps.length > 1 ? '  ·  ' + (plan.index + 1) + ' / ' + plan.steps.length : ''}
            </Text>
            {plan.index > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                style={s.control}
                onPress={() => moveGuide(-1)}
              >
                <ChevronLeft color="white" size={20} />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" style={s.control} onPress={() => moveGuide(1)}>
              <Text style={s.next}>{plan.index + 1 === plan.steps.length ? 'Done' : 'Next'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close guide"
              style={s.control}
              onPress={endGuide}
            >
              <X color="white" size={18} />
            </Pressable>
          </View>
          <React.Fragment key={plan.index}>
            <ScrollView style={{ maxHeight: Math.max(54, height * 0.16), flexGrow: 0 }}>
              <Text accessibilityLiveRegion="polite" style={s.body}>
                {plan.steps[plan.index]}
              </Text>
            </ScrollView>
          </React.Fragment>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => startGuide(screen)} style={s.help}>
          <Compass size={20} color={COLORS.primary} />
          <View style={s.helpCopy}>
            <Text style={s.helpTitle}>Guide me here</Text>
            <Text numberOfLines={1} style={s.sub}>
              {guides[screen]?.label}
            </Text>
          </View>
        </Pressable>
      )}
      {!tab && <MedminiLauncher />}
    </View>
  );
}

const hostStyles = StyleSheet.create({
  flex: { flex: 1 },
});

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    float: { position: 'absolute', right: 14, zIndex: 30 },
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      width: '100%',
      maxWidth: 800,
      paddingHorizontal: 10,
      paddingTop: 4,
      gap: 4,
      backgroundColor: COLORS.background,
    },
    panel: {
      flex: 1,
      minWidth: 0,
      borderRadius: 18,
      backgroundColor: COLORS.navyPrimary,
      paddingLeft: 13,
      paddingRight: 4,
      paddingBottom: 12,
    },
    row: { flexDirection: 'row', alignItems: 'center' },
    title: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.tealOnDark },
    body: { color: COLORS.textOnDark, fontSize: 14, lineHeight: 20, paddingRight: 8 },
    control: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    next: {
      color: COLORS.textPrimary,
      fontWeight: '700',
      fontSize: 13,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 12,
    },
    help: {
      flex: 1,
      borderRadius: 16,
      backgroundColor: COLORS.primaryLight,
      gap: 10,
      paddingHorizontal: 16,
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
    },
    helpCopy: { flexShrink: 1 },
    helpTitle: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
    sub: { fontSize: 12, color: COLORS.textSecondary },
  }),
);
