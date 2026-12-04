// src/trainer/navigation/TrainerAuthNavigator.js
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import TrainerLoginScreen from '../screens/TrainerLoginScreen';
import TrainerRegisterScreen from '../screens/TrainerRegisterScreen';
import ForgotPasswordScreen from '../../screens/ForgotPasswordScreen';
import ResetPasswordScreen from '../../screens/ResetPasswordScreen';

const Stack = createNativeStackNavigator();

const TrainerAuthNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="TrainerLogin" component={TrainerLoginScreen} />
    <Stack.Screen name="TrainerRegister" component={TrainerRegisterScreen} />
    <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
  </Stack.Navigator>
);

export default TrainerAuthNavigator;
