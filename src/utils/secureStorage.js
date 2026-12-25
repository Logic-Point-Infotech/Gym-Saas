// src/utils/secureStorage.js
// Hardware-backed Keystore/Keychain storage for auth tokens when react-native-keychain
// is linked, with automatic AsyncStorage fallback and seamless migration from legacy keys.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, LEGACY_STORAGE_KEYS } from './helpers';

let Keychain = null;
try {
  // Optional native module: uses Android Keystore / iOS Keychain when installed
  Keychain = require('react-native-keychain');
} catch {
  Keychain = null;
}

const TOKEN_SERVICE = 'com.vyayamai.auth.token';

export async function getAuthToken() {
  try {
    if (Keychain && typeof Keychain.getGenericPassword === 'function') {
      const creds = await Keychain.getGenericPassword({ service: TOKEN_SERVICE });
      if (creds && creds.password) {
        return creds.password;
      }
    }
  } catch {
    // Fall through to AsyncStorage migration/fallback
  }

  const current = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
  if (current) {
    if (Keychain && typeof Keychain.setGenericPassword === 'function') {
      Keychain.setGenericPassword('vyayamai', current, { service: TOKEN_SERVICE }).catch(() => {});
    }
    return current;
  }

  // Seamless migration from legacy macromate_token
  const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEYS.TOKEN);
  if (legacy) {
    await setAuthToken(legacy);
    await AsyncStorage.removeItem(LEGACY_STORAGE_KEYS.TOKEN).catch(() => {});
    return legacy;
  }

  return null;
}

export async function setAuthToken(token) {
  if (!token) {
    return removeAuthToken();
  }
  let savedToKeychain = false;
  try {
    if (Keychain && typeof Keychain.setGenericPassword === 'function') {
      await Keychain.setGenericPassword('vyayamai', String(token), { service: TOKEN_SERVICE });
      savedToKeychain = true;
    }
  } catch {
    savedToKeychain = false;
  }

  if (savedToKeychain) {
    await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, LEGACY_STORAGE_KEYS.TOKEN]).catch(() => {});
  } else {
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, String(token));
    await AsyncStorage.removeItem(LEGACY_STORAGE_KEYS.TOKEN).catch(() => {});
  }
}

export async function removeAuthToken() {
  try {
    if (Keychain && typeof Keychain.resetGenericPassword === 'function') {
      await Keychain.resetGenericPassword({ service: TOKEN_SERVICE });
    }
  } catch {
    // Ignore Keychain reset errors
  }
  await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, LEGACY_STORAGE_KEYS.TOKEN]).catch(() => {});
}

export async function getStoredItemWithMigration(newKey, legacyKey) {
  const value = await AsyncStorage.getItem(newKey);
  if (value !== null) return value;
  if (!legacyKey) return null;
  const legacy = await AsyncStorage.getItem(legacyKey);
  if (legacy !== null) {
    await AsyncStorage.setItem(newKey, legacy).catch(() => {});
    await AsyncStorage.removeItem(legacyKey).catch(() => {});
    return legacy;
  }
  return null;
}
