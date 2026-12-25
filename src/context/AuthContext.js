// src/context/AuthContext.js
import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, LEGACY_STORAGE_KEYS, safeParseJson } from '../utils/helpers';
import {
  getAuthToken,
  setAuthToken,
  removeAuthToken,
  getStoredItemWithMigration,
} from '../utils/secureStorage';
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
      logoutSilent();
    });
    loadStorageData();
  }, []);

  const loadStorageData = async () => {
    try {
      const token = await getAuthToken();
      const userData = await getStoredItemWithMigration(STORAGE_KEYS.USER, LEGACY_STORAGE_KEYS.USER);

      if (token) {
        try {
          const res = await getMe();
          if (res && res.user) {
            const verifiedUser = res.user;
            setUserToken(token);
            setUser(verifiedUser);
            const userRole = (verifiedUser.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
            setActiveRole(userRole);
            setAuthState(
              userRole === 'trainer'
                ? AUTH_STATES.TRAINER_AUTHENTICATED
                : AUTH_STATES.CLIENT_AUTHENTICATED
            );
            await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(verifiedUser));
            await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_ROLE, userRole);
            return;
          }
        } catch (meErr) {
          if (__DEV__) {
            console.warn('[Session Validation Warning]', meErr.message);
          }
          // If server explicitly rejected token (401/403/404 deleted), NEVER fall back to stale cache
          if (meErr?.status === 401 || meErr?.status === 403 || meErr?.status === 404) {
            await logoutSilent();
            return;
          }
        }

        // Offline / transient network error only: allow cached session if token still present
        const stillHasToken = await getAuthToken();
        if (stillHasToken && userData) {
          const parsedUser = safeParseJson(userData, null);
          if (parsedUser) {
            setUserToken(stillHasToken);
            setUser(parsedUser);
            const userRole = (parsedUser.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
            setActiveRole(userRole);
            setAuthState(
              userRole === 'trainer'
                ? AUTH_STATES.TRAINER_AUTHENTICATED
                : AUTH_STATES.CLIENT_AUTHENTICATED
            );
            return;
          }
        }
      }

      await logoutSilent();
    } catch (e) {
      if (__DEV__) {
        console.log('Error loading auth data', e);
      }
      await logoutSilent();
    }
  };

  const logoutSilent = async () => {
    setUserToken(null);
    setUser(null);
    setActiveRole(null);
    setAuthState(AUTH_STATES.UNAUTHENTICATED);
    await removeAuthToken();
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.USER,
      STORAGE_KEYS.ACTIVE_ROLE,
      LEGACY_STORAGE_KEYS.USER,
      LEGACY_STORAGE_KEYS.ACTIVE_ROLE,
    ]).catch(() => {});
  };

  const selectRole = async (role) => {
    if (!role || (user && (user.role || '').toLowerCase() !== role.toLowerCase())) {
      setUserToken(null);
      setUser(null);
      setAuthState(AUTH_STATES.UNAUTHENTICATED);
      await removeAuthToken();
      await AsyncStorage.multiRemove([STORAGE_KEYS.USER, LEGACY_STORAGE_KEYS.USER]).catch(() => {});
    }
    setActiveRole(role);
    if (role) {
      await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_ROLE, role);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_ROLE);
    }
    await AsyncStorage.removeItem(LEGACY_STORAGE_KEYS.ACTIVE_ROLE).catch(() => {});
  };

  const login = async (token, userData) => {
    setUserToken(token);
    setUser(userData);
    const role = (userData?.role || '').toLowerCase() === 'trainer' ? 'trainer' : 'client';
    setActiveRole(role);
    setAuthState(
      role === 'trainer'
        ? AUTH_STATES.TRAINER_AUTHENTICATED
        : AUTH_STATES.CLIENT_AUTHENTICATED
    );

    await setAuthToken(token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));
    await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_ROLE, role);
  };

  const logout = async () => {
    await logoutSilent();
  };

  return (
    <AuthContext.Provider
      value={{
        authState,
        isLoading: authState === AUTH_STATES.INITIALIZING,
        userToken,
        user,
        setUser,
        activeRole,
        selectRole,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
