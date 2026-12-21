// src/context/AuthContext.js
import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, safeParseJson } from '../utils/helpers';
import { setOnUnauthorized } from '../api/client';
import { getMe } from '../api/authApi';

export const AUTH_STATES = {
  INITIALIZING: 'INITIALIZING',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  CLIENT_AUTHENTICATED: 'CLIENT_AUTHENTICATED',
  TRAINER_AUTHENTICATED: 'TRAINER_AUTHENTICATED',
  EMAIL_VERIFICATION_REQUIRED: 'EMAIL_VERIFICATION_REQUIRED',
  ONBOARDING_REQUIRED: 'ONBOARDING_REQUIRED',
};

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [authState, setAuthState] = useState(AUTH_STATES.INITIALIZING);
  const [userToken, setUserToken] = useState(null);
  const [user, setUser] = useState(null);
  const [activeRole, setActiveRole] = useState(null); // 'client' | 'trainer' | null

  useEffect(() => {
    setOnUnauthorized(() => {
      logout();
    });
    loadStorageData();
  }, []);

  const loadStorageData = async () => {
    try {
      const token = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
      const userData = await AsyncStorage.getItem(STORAGE_KEYS.USER);

      if (token) {
        try {
          const res = await getMe();
          if (res && res.user) {
            const verifiedUser = res.user;
            setUserToken(token);
            setUser(verifiedUser);
            const userRole = (verifiedUser.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
            setActiveRole(userRole);
            setAuthState(userRole === 'trainer' ? AUTH_STATES.TRAINER_AUTHENTICATED : AUTH_STATES.CLIENT_AUTHENTICATED);
            await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(verifiedUser));
            await AsyncStorage.setItem('macromate_active_role', userRole);
            return;
          }
        } catch (meErr) {
          console.warn('[Session Validation Warning]', meErr.message);
        }

        // If local user exists and token still valid
        if (userData) {
          const parsedUser = safeParseJson(userData, null);
          if (parsedUser) {
            setUserToken(token);
            setUser(parsedUser);
            const userRole = (parsedUser.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
            setActiveRole(userRole);
            setAuthState(userRole === 'trainer' ? AUTH_STATES.TRAINER_AUTHENTICATED : AUTH_STATES.CLIENT_AUTHENTICATED);
            return;
          }
        }
      }

      // No token or invalid token
      await logoutSilent();
    } catch (e) {
      console.log('Error loading auth data', e);
      await logoutSilent();
    }
  };

  const logoutSilent = async () => {
    setUserToken(null);
    setUser(null);
    setActiveRole(null);
    setAuthState(AUTH_STATES.UNAUTHENTICATED);
    await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER, 'macromate_active_role']);
  };

  const selectRole = async (role) => {
    if (!role || (user && (user.role || '').toLowerCase() !== role.toLowerCase())) {
      setUserToken(null);
      setUser(null);
      setAuthState(AUTH_STATES.UNAUTHENTICATED);
      await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER]);
    }
    setActiveRole(role);
    if (role) {
      await AsyncStorage.setItem('macromate_active_role', role);
    } else {
      await AsyncStorage.removeItem('macromate_active_role');
    }
  };

  const login = async (token, userData) => {
    setUserToken(token);
    setUser(userData);
    const role = (userData?.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
    setActiveRole(role);
    setAuthState(role === 'trainer' ? AUTH_STATES.TRAINER_AUTHENTICATED : AUTH_STATES.CLIENT_AUTHENTICATED);

    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));
    await AsyncStorage.setItem('macromate_active_role', role);
  };

  const logout = async () => {
    await logoutSilent();
  };

  return (
    <AuthContext.Provider value={{ authState, isLoading: authState === AUTH_STATES.INITIALIZING, userToken, user, activeRole, selectRole, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
