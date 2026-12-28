// App.js
import React from 'react';
import { StatusBar, LogBox } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from './src/constants/ThemeContext';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import ErrorBoundary from './src/components/ErrorBoundary';
import APP_CONFIG from './src/config/appConfig';

// Ignore specific benign navigation warnings
LogBox.ignoreLogs(['Non-serializable values were found in the navigation state']);

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#0A0A12',
    card: '#14141F',
    text: '#F5F5F7',
    border: '#272738',
    primary: '#E8E840',
  },
};

const linking = {
  prefixes: ['vyayamai://', APP_CONFIG.API_ORIGIN],
  config: {
    screens: {
      ResetPassword: 'reset-password',
      ForgotPassword: 'forgot-password',
      Notifications: 'notifications',
      Memberships: 'memberships',
    },
  },
};

const App = () => {
  return (
    <ErrorBoundary>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: '#0A0A12' }}>
        <AuthProvider>
          <ThemeProvider>
            <NavigationContainer theme={navTheme} linking={linking}>
              <StatusBar barStyle="light-content" backgroundColor="#0A0A12" translucent={false} />
              <AppNavigator />
            </NavigationContainer>
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
};

export default App;
