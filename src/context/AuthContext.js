// src/context/AuthContext.js
import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/helpers';
import { setOnUnauthorized } from '../api/client';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState(null);
  const [user, setUser] = useState(null);
  const [activeRole, setActiveRole] = useState(null); // 'client' | 'trainer' | null

  useEffect(() => {
    setOnUnauthorized(() => {
      setUserToken(null);
      setUser(null);
      setActiveRole(null);
    });
    loadStorageData();
  }, []);

  const loadStorageData = async () => {
    try {
      const token = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
      const userData = await AsyncStorage.getItem(STORAGE_KEYS.USER);
      const savedRole = await AsyncStorage.getItem('macromate_active_role');
      if (token) {
        const parsedUser = userData ? JSON.parse(userData) : null;
        setUserToken(token);
        setUser(parsedUser);
        // Ensure activeRole matches stored user's role
        const actualRole = parsedUser?.role === 'trainer' ? 'trainer' : 'client';
        setActiveRole(savedRole || actualRole);
      } else {
        setActiveRole(null);
      }
    } catch (e) {
      console.log('Error loading auth data', e);
    } finally {
      setIsLoading(false);
    }
  };

  const selectRole = async (role) => {
    // If resetting role or switching to a role that does not match logged in user, clear token & user!
    if (!role || (user && user.role !== role)) {
      setUserToken(null);
      setUser(null);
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
    const role = userData?.role === 'trainer' ? 'trainer' : 'client';
    setActiveRole(role);
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));
    await AsyncStorage.setItem('macromate_active_role', role);
  };

  const logout = async () => {
    setUserToken(null);
    setUser(null);
    setActiveRole(null);
    await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER, 'macromate_active_role']);
  };

  return (
    <AuthContext.Provider value={{ isLoading, userToken, user, activeRole, selectRole, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
