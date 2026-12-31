import PrivacyScreen from '../screens/PrivacyScreen';
import { ecosystemRoute } from './ecosystemRoutes';
import { isRemoteEnabled } from '../services/apiClient';
import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import BloodBankPortalScreen from '../screens/BloodBankPortalScreen';
import CaretakerDashboardScreen from '../screens/CaretakerDashboardScreen';
import ProviderDashboardScreen from '../screens/ProviderDashboardScreen';
import BloodSearchScreen from '../screens/BloodSearchScreen';
import CaretakerBookingScreen from '../screens/CaretakerBookingScreen';
import CaretakerDirectoryScreen from '../screens/CaretakerDirectoryScreen';
import DonorRegistrationScreen from '../screens/DonorRegistrationScreen';
import ServiceBookingScreen from '../screens/ServiceBookingScreen';
import ServicesDirectoryScreen from '../screens/ServicesDirectoryScreen';
import AmbulanceBookingScreen from '../screens/AmbulanceBookingScreen';
import {Hub,RequestScreen,Tracker,Donor,Desk,Incoming} from '../features/lifeline/Blood';
import {LifelineNotificationBridge} from '../features/lifeline/notifications';
import {Transport,Pharmacy} from '../features/lifeline/Operations';

import MedminiHost from '../components/medmini/MedminiHost';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { DefaultTheme, DarkTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { STORAGE_KEYS, storageService } from '../services/storageService';

import TabNavigator from './TabNavigator';

import AddMedicineScreen from '../screens/AddMedicineScreen';
import MedicineDetailsScreen from '../screens/MedicineDetailsScreen';
import MedicineHistoryScreen from '../screens/MedicineHistoryScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import EmergencyCardScreen from '../screens/EmergencyCardScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import FamilyHubScreen from '../screens/FamilyHubScreen';
import FamilyMemberDetailScreen from '../screens/FamilyMemberDetailScreen';
import AddFamilyMemberScreen from '../screens/AddFamilyMemberScreen';
import DoctorProfileScreen from '../screens/DoctorProfileScreen';
import NearbyHospitalsScreen from '../screens/NearbyHospitalsScreen';
import HospitalDetailsScreen from '../screens/HospitalDetailsScreen';
import EmergencySosScreen from '../screens/EmergencySosScreen';
import StaffPortalAuthScreen from '../screens/StaffPortalAuthScreen';
import HospitalDashboardScreen from '../screens/HospitalDashboardScreen';
import AmbulanceDashboardScreen from '../screens/AmbulanceDashboardScreen';
import BookAppointmentScreen from '../screens/BookAppointmentScreen';
import VideoConsultationScreen from '../screens/VideoConsultationScreen';
import ConsultationChatScreen from '../screens/ConsultationChatScreen';
import DoctorDashboardScreen from '../screens/DoctorDashboardScreen';
import MedicineReminderScreen from '../screens/MedicineReminderScreen';
import MedicineReminderSettingsScreen from '../screens/MedicineReminderSettingsScreen';
import MedicineReminderController from '../components/medicines/MedicineReminderController';
import MedicalCareScreen from '../screens/services/MedicalCareScreen';
import HomeHealthcareScreen from '../screens/services/HomeHealthcareScreen';
import PharmacyScreen from '../screens/services/PharmacyScreen';
import DiagnosticsScreen from '../screens/services/DiagnosticsScreen';
import FamilyCareScreen from '../screens/services/FamilyCareScreen';
import EmergencyServicesScreen from '../screens/services/EmergencyServicesScreen';
import ChildcareMedsScreen from '../screens/ChildcareMedsScreen';
import ChildcareVaccinesScreen from '../screens/ChildcareVaccinesScreen';
import NewbornScreeningScreen from '../screens/NewbornScreeningScreen';
import PregnancyCareHubScreen from '../screens/pregnancy/PregnancyCareHubScreen';
import VitalsScreen from '../screens/VitalsScreen';
import VisitSummaryScreen from '../screens/VisitSummaryScreen';
import RecoveryAtHomeScreen from '../features/recovery/RecoveryAtHomeScreen';

import PrimaryButton from '../components/common/PrimaryButton';
import SkeletonLoader from '../components/common/SkeletonLoader';

import SimpleOnboardingScreen from '../screens/onboarding/SimpleOnboardingScreen';
import FeaturesIntroScreen from '../screens/onboarding/FeaturesIntroScreen';
import LoginScreen from '../screens/onboarding/LoginScreen';
import SignUpScreen from '../screens/onboarding/SignUpScreen';
import ForgotPasswordScreen from '../screens/onboarding/ForgotPasswordScreen';
import PatientDetailsScreen from '../screens/onboarding/PatientDetailsScreen';
import OnboardingHomeScreen from '../screens/onboarding/OnboardingHomeScreen';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { COLORS, TYPOGRAPHY, dark } = useAppTheme();
  const styles = useStyles();
  const { loading, error, session, authSession, refreshAll } = useAppData();
  const reduceMotion = useReducedMotion();
  const navigationTheme=React.useMemo(()=>{
    const base=dark?DarkTheme:DefaultTheme;
    return {...base,colors:{...base.colors,background:COLORS.background,card:COLORS.surface,text:COLORS.textPrimary,border:COLORS.border,primary:COLORS.primary,notification:COLORS.danger}};
  },[COLORS,dark]);
  const navigationRef = useNavigationContainerRef();
  const [navReady, setNavReady] = useState(false);
  const openedLink = React.useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !navReady || openedLink.current || !navigationRef.isReady()) return;
    const path = window.location.pathname.replace(/\/$/, '');
    const tracker = /^\/emergency\/blood-tracker\/([a-zA-Z0-9_-]{1,64})$/.exec(path);
    const name = tracker ? 'BloodTracker' : {
      '/emergency': 'Lifeline',
      '/emergency/blood-request': 'BloodRequest',
      '/emergency/donor-onboarding': 'LifeDonor',
      '/emergency/ambulance': 'LifeTransport',
      '/emergency/medical-id': 'EmergencyCard',
      '/emergency/pharmacy-stock': 'LifeStock',
      '/hospital/blood-desk': 'BloodDesk',
      '/pharmacy/stock-portal': 'StockPortal',
    }[path];
    if (!name || (!session?.signedIn && name !== 'LifeTransport')) return;
    openedLink.current = true;
    navigationRef.navigate(name, tracker ? {caseId: tracker[1]} : undefined);
  }, [navReady, navigationRef, session?.signedIn]);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(null);
  const [screen, setScreen] = useState('');
  const trackScreen = () =>
    setScreen(/** @type {{name:string}|undefined} */ (navigationRef.getCurrentRoute())?.name || '');


  useEffect(() => {
    let active = true;
    storageService
      .getItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, false)
      .then((val) => {
        if (active) setHasCompletedOnboarding(Boolean(val));
      })
      .catch(() => {
        if (active) setHasCompletedOnboarding(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || hasCompletedOnboarding === null) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.loadingTitle}>HealthMate</Text>
        <Text style={styles.loadingSub}>Preparing your care summary...</Text>
        <SkeletonLoader rows={3} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={TYPOGRAPHY.h2}>Unable to Load Health Data</Text>
        <Text style={styles.errorText}>{error}</Text>
        <PrimaryButton title="Try Again" onPress={refreshAll} />
      </View>
    );
  }

  const portal = authSession?.authenticated && ecosystemRoute(authSession.role);
  const patient = session?.signedIn && authSession?.role === 'patient';
  const demo = patient && session?.isDemo && !isRemoteEnabled();
  const initialRoute = portal || (!hasCompletedOnboarding
    ? 'SimpleOnboarding'
    : session?.signedIn
      ? 'MainTabs'
      : 'FeaturesIntro');

  return (
    <NavigationContainer key={portal || 'standard'} theme={navigationTheme}
      ref={navigationRef}
      onStateChange={trackScreen}
      onReady={() => {
        setNavReady(true);
        trackScreen();
      }}
    >
      {navReady && <Incoming navigation={navigationRef} screen={screen} />}
      <LifelineNotificationBridge navigationRef={navigationRef} ready={navReady} />
      {patient && <MedicineReminderController navigationRef={navigationRef} ready={navReady} />}
      <MedminiHost navigation={navigationRef} screen={screen}>
        <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
          animation: reduceMotion ? 'none' : 'slide_from_right',
        }}
      >
          {(demo || portal === 'AdminDashboard') && <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />}
          {(demo || portal === 'BloodBankPortal') && <Stack.Screen name="BloodBankPortal" component={BloodBankPortalScreen} />}
          {(demo || portal === 'CaretakerDashboard') && <Stack.Screen name="CaretakerDashboard" component={CaretakerDashboardScreen} />}
          {(demo || portal === 'ProviderDashboard') && <Stack.Screen name="ProviderDashboard" component={ProviderDashboardScreen} />}
          {!portal && <Stack.Group>
        <Stack.Screen name="SimpleOnboarding" component={SimpleOnboardingScreen} />
        <Stack.Screen name="FeaturesIntro" component={FeaturesIntroScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="SignUp" component={SignUpScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="PatientDetails" component={PatientDetailsScreen} />
        <Stack.Screen name="OnboardingHome" component={OnboardingHomeScreen} />
          {patient && <Stack.Screen name="Privacy" component={PrivacyScreen} />}
          {patient && <Stack.Screen name="BloodSearch" component={BloodSearchScreen} />}
          {patient && <Stack.Screen name="CaretakerBooking" component={CaretakerBookingScreen} />}
          {patient && <Stack.Screen name="CaretakerDirectory" component={CaretakerDirectoryScreen} />}
          {patient && <Stack.Screen name="DonorRegistration" component={DonorRegistrationScreen} />}
          {patient && <Stack.Screen name="ServiceBooking" component={ServiceBookingScreen} />}
          {patient && <Stack.Screen name="ServicesDirectory" component={ServicesDirectoryScreen} />}
          {(patient || authSession?.role === 'ambulance_staff') && <Stack.Screen name="AmbulanceBooking" component={AmbulanceBookingScreen} />}
          <Stack.Screen name="MainTabs" component={TabNavigator} />

          <Stack.Screen name="AddMedicine" component={AddMedicineScreen} />
          <Stack.Screen name="MedicineDetails" component={MedicineDetailsScreen} />
          <Stack.Screen name="MedicineHistory" component={MedicineHistoryScreen} />
          <Stack.Screen name="EditProfile" component={EditProfileScreen} />
          <Stack.Screen name="Lifeline" component={Hub} />
          <Stack.Screen name="BloodRequest" component={RequestScreen} />
          <Stack.Screen name="BloodTracker" component={Tracker} />
          <Stack.Screen name="LifeDonor" component={Donor} />
          <Stack.Screen name="BloodDesk" component={Desk} />
          <Stack.Screen name="LifeTransport" component={Transport} />
          <Stack.Screen name="LifeStock" component={Pharmacy} />
          <Stack.Screen name="StockPortal" component={Pharmacy} />
          <Stack.Screen name="EmergencyCard" component={EmergencyCardScreen} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="FamilyHub" component={FamilyHubScreen} />
          <Stack.Screen name="FamilyMemberDetail" component={FamilyMemberDetailScreen} />
          <Stack.Screen name="AddFamilyMember" component={AddFamilyMemberScreen} />
          <Stack.Screen name="DoctorProfile" component={DoctorProfileScreen} />
          <Stack.Screen name="NearbyHospitals" component={NearbyHospitalsScreen} />
          <Stack.Screen name="HospitalDetails" component={HospitalDetailsScreen} />
          <Stack.Screen name="EmergencySos" component={EmergencySosScreen} />
          <Stack.Screen name="StaffPortalAuth" component={StaffPortalAuthScreen} />
          <Stack.Screen name="HospitalDashboard" component={HospitalDashboardScreen} />
          <Stack.Screen name="AmbulanceDashboard" component={AmbulanceDashboardScreen} />
          <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} />
          <Stack.Screen name="VideoConsultation" component={VideoConsultationScreen} />
          <Stack.Screen name="ConsultationChat" component={ConsultationChatScreen} />
          <Stack.Screen name="DoctorDashboard" component={DoctorDashboardScreen} />
          <Stack.Screen
            name="MedicineReminder"
            component={MedicineReminderScreen}
            options={{ presentation: 'fullScreenModal' }}
          />
          <Stack.Screen
            name="MedicineReminderSettings"
            component={MedicineReminderSettingsScreen}
          />
          <Stack.Screen name="MedicalCare" component={MedicalCareScreen} />
          <Stack.Screen name="HomeHealthcare" component={HomeHealthcareScreen} />
          <Stack.Screen name="Pharmacy" component={PharmacyScreen} />
          <Stack.Screen name="Diagnostics" component={DiagnosticsScreen} />
          <Stack.Screen name="FamilyCare" component={FamilyCareScreen} />
          <Stack.Screen name="EmergencyServices" component={EmergencyServicesScreen} />
          <Stack.Screen name="ChildcareMeds" component={ChildcareMedsScreen} />
          <Stack.Screen name="ChildcareVaccines" component={ChildcareVaccinesScreen} />
          <Stack.Screen name="NewbornScreening" component={NewbornScreeningScreen} />
          <Stack.Screen name="PregnancyCareHub" component={PregnancyCareHubScreen} />
          <Stack.Screen name="Vitals" component={VitalsScreen} />
          <Stack.Screen name="VisitSummary" component={VisitSummaryScreen} />
          <Stack.Screen name="RecoveryAtHome" component={RecoveryAtHomeScreen} />
          </Stack.Group>}
        </Stack.Navigator>
      </MedminiHost>
    </NavigationContainer>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  loadingWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 4,
  },
  loadingSub: {
    ...TYPOGRAPHY.body,
    marginBottom: SPACING.xl,
  },
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  errorText: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
}));
