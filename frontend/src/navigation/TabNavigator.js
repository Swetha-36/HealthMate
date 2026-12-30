import { useReducedMotion } from '../hooks/useReducedMotion';
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAppTheme } from '../constants/theme';
import BottomNavigation from '../components/common/BottomNavigation';
import HomeScreen from '../screens/HomeScreen';
import MedicinesScreen from '../screens/MedicinesScreen';
import HealthRecordsScreen from '../screens/HealthRecordsScreen';
import AppointmentsScreen from '../screens/AppointmentsScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Tab = createBottomTabNavigator();

export default function TabNavigator() {
  const { COLORS } = useAppTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Tab.Navigator
      tabBar={(props) => (
        <BottomNavigation {...props} />
      )}
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? 'none' : 'fade',
        sceneStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Home' }} />
      <Tab.Screen
        name="Medicines"
        component={MedicinesScreen}
        options={{ tabBarLabel: 'Medicines' }}
      />
      <Tab.Screen
        name="HealthRecords"
        component={HealthRecordsScreen}
        options={{ tabBarLabel: 'Records' }}
      />
      <Tab.Screen
        name="Appointments"
        component={AppointmentsScreen}
        options={{ tabBarLabel: 'Appointments' }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}
