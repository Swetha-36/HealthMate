import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { COLORS, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import TabNavigator from './TabNavigator';
import AddMedicineScreen from '../screens/AddMedicineScreen';
import MedicineDetailsScreen from '../screens/MedicineDetailsScreen';
import MedicineHistoryScreen from '../screens/MedicineHistoryScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import EmergencyCardScreen from '../screens/EmergencyCardScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import Button from '../components/common/Button';
import FeaturesIntroScreen from '../screens/onboarding/FeaturesIntroScreen';
import LoginScreen from '../screens/onboarding/LoginScreen';
import SignUpScreen from '../screens/onboarding/SignUpScreen';
import ForgotPasswordScreen from '../screens/onboarding/ForgotPasswordScreen';
import PatientDetailsScreen from '../screens/onboarding/PatientDetailsScreen';
import OnboardingHomeScreen from '../screens/onboarding/OnboardingHomeScreen';

const Stack = createNativeStackNavigator();

function ExistingAppGate() {
  const { loading, error, refreshAll } = useAppData();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading HealthMate...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={TYPOGRAPHY.h2}>Unable to Load Health Data</Text>
        <Text style={styles.errorText}>{error}</Text>
        <Button title="Try Again" onPress={refreshAll} />
      </View>
    );
  }

  return <TabNavigator />;
}

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="FeaturesIntro"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="FeaturesIntro" component={FeaturesIntroScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="SignUp" component={SignUpScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="PatientDetails" component={PatientDetailsScreen} />
        <Stack.Screen name="OnboardingHome" component={OnboardingHomeScreen} />
        <Stack.Screen name="MainTabs" component={ExistingAppGate} />
        <Stack.Screen name="AddMedicine" component={AddMedicineScreen} />
        <Stack.Screen name="MedicineDetails" component={MedicineDetailsScreen} />
        <Stack.Screen name="MedicineHistory" component={MedicineHistoryScreen} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen name="EmergencyCard" component={EmergencyCardScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    ...TYPOGRAPHY.body,
    marginTop: 12,
  },
  errorText: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
});
