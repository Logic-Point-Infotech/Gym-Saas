// src/navigation/AppNavigator.js
import React, { useContext } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SplashScreen from '../screens/SplashScreen';
import RoleSelectionScreen from '../screens/RoleSelectionScreen';
import AuthNavigator from './AuthNavigator';
import TrainerAuthNavigator from '../trainer/navigation/TrainerAuthNavigator';
import TabNavigator from './TabNavigator';
import TrainerTabNavigator from '../trainer/navigation/TrainerTabNavigator';
import NotificationsScreen from '../screens/NotificationsScreen';
import HealthReportScreen from '../screens/HealthReportScreen';
import BloodReportScreen from '../screens/BloodReportScreen';
import DietPlanScreen from '../screens/DietPlanScreen';
import TrainerScreen from '../screens/TrainerScreen';
import WorkoutScreen from '../screens/WorkoutScreen';
import MembershipScreen from '../screens/MembershipScreen';
import TrainerDiscoveryScreen from '../screens/TrainerDiscoveryScreen';
import { AuthContext, AUTH_STATES } from '../context/AuthContext';

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  const { authState, activeRole, selectRole } = useContext(AuthContext);

  if (authState === AUTH_STATES.INITIALIZING) {
    return <SplashScreen />;
  }

  // 1. Role Selection Screen (before selecting role)
  if (authState === AUTH_STATES.UNAUTHENTICATED && !activeRole) {
    return <RoleSelectionScreen />;
  }

  // 2. Unauthenticated Flows
  if (authState === AUTH_STATES.UNAUTHENTICATED) {
    if (activeRole === 'trainer') {
      return <TrainerAuthNavigator />;
    }
    return <AuthNavigator />;
  }

  // 3. Trainer Authenticated Flow
  if (authState === AUTH_STATES.TRAINER_AUTHENTICATED) {
    return <TrainerTabNavigator onSwitchRole={() => selectRole(null)} />;
  }

  // 4. Client Authenticated Flow
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: 240,
      }}
    >
      <Stack.Screen name="Main" component={TabNavigator} />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ headerShown: true, title: 'Notifications', animation: 'fade_from_bottom' }}
      />
      <Stack.Screen
        name="HealthReport"
        component={HealthReportScreen}
      />
      <Stack.Screen
        name="BloodReport"
        component={BloodReportScreen}
      />
      <Stack.Screen
        name="DietPlan"
        component={DietPlanScreen}
      />
      <Stack.Screen
        name="Trainer"
        component={TrainerScreen}
      />
      <Stack.Screen
        name="Membership"
        component={MembershipScreen}
      />
      <Stack.Screen
        name="Memberships"
        component={MembershipScreen}
      />
      <Stack.Screen
        name="TrainerDiscovery"
        component={TrainerDiscoveryScreen}
      />
      <Stack.Screen
        name="WorkoutDetail"
        component={WorkoutScreen}
        options={{ headerShown: true, title: 'Workout Routine' }}
      />
    </Stack.Navigator>
  );
};

export default AppNavigator;
