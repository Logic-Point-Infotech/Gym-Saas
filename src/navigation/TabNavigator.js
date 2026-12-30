// src/navigation/TabNavigator.js
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import HomeScreen from '../screens/HomeScreen';
import NutritionScreen from '../screens/NutritionScreen';
import WorkoutScreen from '../screens/WorkoutScreen';
import DietPlanScreen from '../screens/DietPlanScreen';
import TrainerScreen from '../screens/TrainerScreen';
import ProfileScreen from '../screens/ProfileScreen';
import MemberHistoryScreen from '../screens/MemberHistoryScreen';
import { useTheme } from '../constants/ThemeContext';
import AnimatedTabIcon from '../components/AnimatedTabIcon';
import FloatingGlassTabBar from '../components/FloatingGlassTabBar';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const ProfileStack = () => {
  const { theme } = useTheme();
  return (
    <Stack.Navigator>
      <Stack.Screen name="ProfileMain" component={ProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="MemberHistory"
        component={MemberHistoryScreen}
        options={{
          title: 'Member History',
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.heading,
        }}
      />
    </Stack.Navigator>
  );
};

const TabNavigator = () => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 10);

  return (
    <Tab.Navigator
      tabBar={(props) => (
        <FloatingGlassTabBar
          {...props}
          activeTintColor={theme.primary}
          inactiveTintColor={theme.textSecondary}
        />
      )}
      screenOptions={({ route }) => ({
        animation: 'shift',
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Home') iconName = 'view-dashboard';
          else if (route.name === 'Nutrition') iconName = 'food-apple';
          else if (route.name === 'Workouts') iconName = 'dumbbell';
          else if (route.name === 'Diet Plan') iconName = 'silverware-fork-knife';
          else if (route.name === 'Trainer') iconName = 'account-tie';
          else if (route.name === 'Profile') iconName = 'account';

          return (
            <AnimatedTabIcon focused={focused}>
              <Icon name={iconName} size={size || 22} color={color} />
            </AnimatedTabIcon>
          );
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginTop: 1,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 58 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
          elevation: 0,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Nutrition" component={NutritionScreen} />
      <Tab.Screen name="Workouts" component={WorkoutScreen} />
      <Tab.Screen name="Diet Plan" component={DietPlanScreen} />
      <Tab.Screen name="Trainer" component={TrainerScreen} />
      <Tab.Screen name="Profile" component={ProfileStack} />
    </Tab.Navigator>
  );
};

export default TabNavigator;
