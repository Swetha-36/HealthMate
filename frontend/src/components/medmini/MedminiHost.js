import React, { useMemo } from 'react';
import { View, StyleSheet, Text, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, ChevronLeft, Compass } from 'lucide-react-native';
import { isMedminiEnabled } from '../../constants/featureFlags';
import { useAppTheme, createThemedStyles } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { MedminiProvider, useMedmini } from '../../contexts/MedminiContext';
import { guides, patientTabs } from '../../services/medminiGuides';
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
    <MedminiProvider readOnlyData={readOnlyData} navigation={navigation} screen={screen}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>{children}</View>
        <GuideDock />
        <MedminiChatModal />
      </View>
    </MedminiProvider>
  );
}

function GuideDock() {
  const { COLORS } = useAppTheme();
  const s = useStyles();
  const { guide, screen, startGuide, moveGuide, endGuide, launcherVisible } = useMedmini();
  const { bottom } = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const tab = patientTabs.includes(screen);
  if (!launcherVisible || (tab && !guide)) return null;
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
          <View style={{ flexShrink: 1 }}>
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
const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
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
  body: { color: 'white', fontSize: 14, lineHeight: 20, paddingRight: 8 },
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
  helpTitle: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  sub: { fontSize: 12, color: COLORS.textSecondary },
}));
