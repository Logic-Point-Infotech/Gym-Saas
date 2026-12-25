// App.js
import React from 'react';
import { StatusBar, LogBox } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from './src/constants/ThemeContext';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import ErrorBoundary from './src/components/ErrorBoundary';
import APP_CONFIG from './src/config/appConfig';

// Ignore specific benign navigation warnings
LogBox.ignoreLogs(['Non-serializable values were found in the navigation state']);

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
      <SafeAreaProvider>
        <AuthProvider>
          <ThemeProvider>
            <NavigationContainer linking={linking}>
              <StatusBar barStyle="light-content" backgroundColor="#0A0A12" />
              <AppNavigator />
            </NavigationContainer>
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
};

export default App;
