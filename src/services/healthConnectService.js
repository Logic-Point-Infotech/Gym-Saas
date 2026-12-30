// src/services/healthConnectService.js
// Real Android Health Connect integration (bridges Google Fit, Samsung Health, Wear OS, Fitbit, Garmin, etc.)
import { Platform, Linking } from 'react-native';

let HC = null;
if (Platform.OS === 'android') {
  try {
    HC = require('react-native-health-connect');
  } catch (err) {
    console.warn('react-native-health-connect failed to load:', err?.message);
    HC = null;
  }
}

const READ_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'TotalCaloriesBurned' },
  { accessType: 'read', recordType: 'OxygenSaturation' },
];

const HEALTH_CONNECT_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

export function isHealthConnectSupported() {
  return Platform.OS === 'android' && HC != null;
}

export async function getHealthConnectAvailability() {
  if (Platform.OS !== 'android') {
    return {
      available: false,
      reason: 'ios_unsupported',
      message: 'Android Health Connect is only available on Android devices. On iOS, please enter readings manually for now.',
    };
  }
  if (!HC) {
    return {
      available: false,
      reason: 'module_missing',
      message: 'Health Connect module is not available in this build.',
    };
  }

  try {
    const status = await HC.getSdkStatus();
    const { SdkAvailabilityStatus } = HC;
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) {
      const initialized = await HC.initialize();
      return {
        available: Boolean(initialized),
        reason: initialized ? 'ok' : 'init_failed',
        message: initialized ? 'Health Connect is ready.' : 'Failed to initialize Health Connect.',
      };
    }
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return {
        available: false,
        reason: 'update_required',
        message: 'Health Connect needs an update from the Play Store to sync with Google Fit and smartwatches.',
      };
    }
    return {
      available: false,
      reason: 'not_installed',
      message: 'Health Connect is not installed on this device. Install it from the Play Store to sync Google Fit, Samsung Health, or Wear OS.',
    };
  } catch (err) {
    return {
      available: false,
      reason: 'error',
      message: err?.message || 'Unable to check Health Connect status.',
    };
  }
}

export function openHealthConnectStore() {
  Linking.openURL(HEALTH_CONNECT_PLAY_STORE_URL).catch(() => {});
}

export function openHealthConnectAppSettings() {
  if (Platform.OS === 'android' && HC?.openHealthConnectSettings) {
    try {
      HC.openHealthConnectSettings();
      return;
    } catch (_) {}
  }
  openHealthConnectStore();
}

export async function syncTodayFromHealthConnect() {
  const availability = await getHealthConnectAvailability();
  if (!availability.available) {
    const error = new Error(availability.message);
    error.reason = availability.reason;
    throw error;
  }

  const granted = await HC.requestPermission(READ_PERMISSIONS);
  if (!Array.isArray(granted) || granted.length === 0) {
    const error = new Error(
      'No Health Connect permissions were granted. Allow access to Steps, Heart Rate, Sleep, or Calories to sync automatically.'
    );
    error.reason = 'permission_denied';
    throw error;
  }

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const todayFilter = {
    operator: 'between',
    startTime: startOfDay.toISOString(),
    endTime: now.toISOString(),
  };

  const sleepFilter = {
    operator: 'between',
    startTime: last24h.toISOString(),
    endTime: now.toISOString(),
  };

  const hasPerm = (recordType) =>
    granted.some((p) => p?.recordType === recordType && p?.accessType === 'read');

  let steps = null;
  let heartRateBpm = null;
  let sleepHours = null;
  let caloriesBurned = null;
  let spo2Pct = null;

  // 1. Steps (aggregate preferred to avoid double-counting across Google Fit + watch)
  if (hasPerm('Steps')) {
    try {
      const agg = await HC.aggregateRecord({
        recordType: 'Steps',
        timeRangeFilter: todayFilter,
      });
      if (agg?.COUNT_TOTAL != null) {
        steps = Math.round(Number(agg.COUNT_TOTAL));
      }
    } catch (_) {
      try {
        const res = await HC.readRecords('Steps', { timeRangeFilter: todayFilter });
        const total = (res?.records || []).reduce((sum, r) => sum + (Number(r.count) || 0), 0);
        if (total > 0) steps = Math.round(total);
      } catch (__) {}
    }
  }

  // 2. Heart Rate (latest valid BPM sample today)
  if (hasPerm('HeartRate')) {
    try {
      const res = await HC.readRecords('HeartRate', { timeRangeFilter: todayFilter });
      const samples = [];
      for (const rec of res?.records || []) {
        for (const s of rec?.samples || []) {
          const bpm = Number(s?.beatsPerMinute);
          if (Number.isFinite(bpm) && bpm >= 30 && bpm <= 240) {
            samples.push({ bpm, time: s?.time || rec?.endTime || '' });
          }
        }
      }
      if (samples.length > 0) {
        samples.sort((a, b) => String(b.time).localeCompare(String(a.time)));
        heartRateBpm = Math.round(samples[0].bpm);
      }
    } catch (_) {}
  }

  // 3. Sleep (total hours across sessions ending in last 24h)
  if (hasPerm('SleepSession')) {
    try {
      const res = await HC.readRecords('SleepSession', { timeRangeFilter: sleepFilter });
      let totalMs = 0;
      for (const rec of res?.records || []) {
        const start = new Date(rec.startTime).getTime();
        const end = new Date(rec.endTime).getTime();
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
          totalMs += end - start;
        }
      }
      if (totalMs > 0) {
        sleepHours = Math.round((totalMs / (1000 * 60 * 60)) * 10) / 10;
      }
    } catch (_) {}
  }

  // 4. Active Calories Burned (aggregate preferred)
  if (hasPerm('ActiveCaloriesBurned')) {
    try {
      const agg = await HC.aggregateRecord({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter: todayFilter,
      });
      if (agg?.ACTIVE_CALORIES_TOTAL?.inKilocalories != null) {
        caloriesBurned = Math.round(Number(agg.ACTIVE_CALORIES_TOTAL.inKilocalories));
      }
    } catch (_) {
      try {
        const res = await HC.readRecords('ActiveCaloriesBurned', { timeRangeFilter: todayFilter });
        const total = (res?.records || []).reduce(
          (sum, r) => sum + (Number(r?.energy?.inKilocalories) || 0),
          0
        );
        if (total > 0) caloriesBurned = Math.round(total);
      } catch (__) {}
    }
  }

  // Fallback to TotalCaloriesBurned if ActiveCaloriesBurned returned nothing
  if (caloriesBurned == null && hasPerm('TotalCaloriesBurned')) {
    try {
      const agg = await HC.aggregateRecord({
        recordType: 'TotalCaloriesBurned',
        timeRangeFilter: todayFilter,
      });
      if (agg?.ENERGY_TOTAL?.inKilocalories != null) {
        caloriesBurned = Math.round(Number(agg.ENERGY_TOTAL.inKilocalories));
      }
    } catch (_) {}
  }

  // 5. Oxygen Saturation (SpO2 %)
  if (hasPerm('OxygenSaturation')) {
    try {
      const res = await HC.readRecords('OxygenSaturation', { timeRangeFilter: sleepFilter });
      const recs = (res?.records || []).filter((r) => Number.isFinite(Number(r?.percentage)));
      if (recs.length > 0) {
        recs.sort((a, b) => String(b.time).localeCompare(String(a.time)));
        spo2Pct = Math.round(Number(recs[0].percentage) * 10) / 10;
      }
    } catch (_) {}
  }

  return {
    steps,
    heart_rate_bpm: heartRateBpm,
    sleep_hours: sleepHours,
    calories_burned: caloriesBurned,
    spo2_pct: spo2Pct,
    source: 'Health Connect',
    grantedCount: granted.length,
    hasAnyData:
      steps != null ||
      heartRateBpm != null ||
      sleepHours != null ||
      caloriesBurned != null ||
      spo2Pct != null,
  };
}
