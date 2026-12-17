import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { isMedminiEnabled } from '../constants/featureFlags';
import { useAppData } from '../hooks/useAppData';
import { MedminiProvider } from '../contexts/MedminiContext';
import BottomNavigation from '../components/common/BottomNavigation';
import MedminiLauncher from '../components/medmini/MedminiLauncher';
import MedminiChatModal from '../components/medmini/MedminiChatModal';
import HomeScreen from '../screens/HomeScreen';
import MedicinesScreen from '../screens/MedicinesScreen';
import HealthRecordsScreen from '../screens/HealthRecordsScreen';
import AppointmentsScreen from '../screens/AppointmentsScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Tab = createBottomTabNavigator();

/** @param {{ navigation?: any }} props */
export default function TabNavigator({ navigation = undefined }) {
  const medminiEnabled = isMedminiEnabled();
  const isTabShellFocused = useIsFocused();
  const {
    profile,
    medicines,
    todaySchedule,
    appointments,
    documents,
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
      session,
      authSession,
    }),
    [profile, medicines, todaySchedule, appointments, documents, session, authSession]
  );

  const tabsTree = (
    <Tab.Navigator
      tabBar={(props) => (
        <BottomNavigation
          {...props}
          assistant={medminiEnabled ? <MedminiLauncher /> : null}
        />
      )}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Home' }} />
      <Tab.Screen name="Medicines" component={MedicinesScreen} options={{ tabBarLabel: 'Medicines' }} />
      <Tab.Screen name="HealthRecords" component={HealthRecordsScreen} options={{ tabBarLabel: 'Records' }} />
      <Tab.Screen name="Appointments" component={AppointmentsScreen} options={{ tabBarLabel: 'Appointments' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );

  if (!medminiEnabled) {
    return tabsTree;
  }

  return (
    <MedminiProvider
      readOnlyData={readOnlyData}
      navigation={navigation}
      isTabShellFocused={isTabShellFocused}
    >
      <View style={styles.root}>
        {tabsTree}
        <MedminiChatModal />
      </View>
    </MedminiProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
