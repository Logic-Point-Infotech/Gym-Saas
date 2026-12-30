import React from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import TrainerDashboardScreen from '../screens/TrainerDashboardScreen';
import TrainerConnectionScreen from '../screens/TrainerConnectionScreen';
import TrainerWorkoutsScreen from '../screens/TrainerWorkoutsScreen';
import TrainerInsightsScreen from '../screens/TrainerInsightsScreen';
import TrainerProfileScreen from '../screens/TrainerProfileScreen';
import TopNavBar from '../components/TopNavBar';
import AnimatedTabIcon from '../../components/AnimatedTabIcon';
import FloatingGlassTabBar from '../../components/FloatingGlassTabBar';
import { AIProvider } from '../context/AIContext';

const Tab = createBottomTabNavigator();

export default function TrainerTabNavigator({ onSwitchRole }) {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 10);

  const ProfileScreenWithRole = (props) => (
    <TrainerProfileScreen {...props} onSwitchRole={onSwitchRole} />
  );

  return (
    <AIProvider>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <TopNavBar onSwitchRole={onSwitchRole} />
        <Tab.Navigator
          tabBar={(props) => (
            <FloatingGlassTabBar
              {...props}
              activeTintColor={colors.accent}
              inactiveTintColor={colors.textSecondary}
            />
          )}
          screenOptions={({ route }) => ({
            headerShown: false,
            animation: 'shift',
            tabBarShowLabel: true,
            tabBarHideOnKeyboard: true,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.textSecondary,
            tabBarLabelStyle: {
              fontSize: 10.5,
              fontWeight: '600',
              marginTop: 1,
            },
            tabBarItemStyle: {
              paddingVertical: 2,
            },
            tabBarStyle: [
              styles.tabBar,
              {
                height: 58 + bottomInset,
                paddingBottom: bottomInset,
              },
            ],
            tabBarIcon: ({ focused, color, size }) => {
              let iconName = 'grid-outline';
              if (route.name === 'Dashboard') iconName = focused ? 'grid' : 'grid-outline';
              else if (route.name === 'My Clients') iconName = focused ? 'people' : 'people-outline';
              else if (route.name === 'Workouts') iconName = focused ? 'barbell' : 'barbell-outline';
              else if (route.name === 'Insights') iconName = focused ? 'analytics' : 'analytics-outline';
              else if (route.name === 'Profile') iconName = focused ? 'person-circle' : 'person-circle-outline';

              return (
                <AnimatedTabIcon focused={focused}>
                  <Ionicons name={iconName} size={size || 21} color={color} />
                </AnimatedTabIcon>
              );
            },
          })}
        >
          <Tab.Screen name="Dashboard" component={TrainerDashboardScreen} />
          <Tab.Screen name="My Clients" component={TrainerConnectionScreen} />
          <Tab.Screen name="Workouts" component={TrainerWorkoutsScreen} />
          <Tab.Screen name="Insights" component={TrainerInsightsScreen} />
          <Tab.Screen name="Profile" component={ProfileScreenWithRole} />
        </Tab.Navigator>
      </View>
    </AIProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 6,
    elevation: 0,
  },
});
