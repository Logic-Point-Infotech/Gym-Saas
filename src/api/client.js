// src/api/client.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, LEGACY_STORAGE_KEYS } from '../utils/helpers';
import { getAuthToken, removeAuthToken } from '../utils/secureStorage';
import APP_CONFIG from '../config/appConfig';

const BASE_URL = APP_CONFIG.API_BASE_URL;

let onUnauthorizedCallback = null;

export const setOnUnauthorized = (cb) => {
  onUnauthorizedCallback = cb;
};

async function apiRequest(endpoint, method = 'GET', data = null, customHeaders = {}, customTimeout = null, retryLeft = 1) {
  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...customHeaders,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${cleanEndpoint}`;

  if (__DEV__) {
    console.log(`[API Request] ${method} ${url}`);
  }

  const config = {
    method,
    headers,
  };

  if (data && !(data instanceof FormData)) {
    config.body = JSON.stringify(data);
  } else if (data instanceof FormData) {
    config.body = data;
    delete headers['Content-Type'];
  }

  const isFormData = data instanceof FormData;
  const timeoutMs = customTimeout || (isFormData ? 40000 : 25000);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  config.signal = controller.signal;

  const canRetry = retryLeft > 0 && !isFormData && (method === 'GET' || cleanEndpoint.includes('/auth/'));

  try {
    const response = await fetch(url, config);

    if (__DEV__) {
      console.log(`[API Response] ${response.status} ${url}`);
    }

    if (canRetry && [502, 503, 504].includes(response.status)) {
      await new Promise((r) => setTimeout(r, 900));
      return apiRequest(endpoint, method, data, customHeaders, customTimeout, retryLeft - 1);
    }

    const resData = await response.json().catch(() => ({}));

    if (response.status === 401) {
      if (__DEV__) {
        console.warn(`[API 401] Unauthorized on ${url}`);
      }
      await removeAuthToken();
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.USER,
        LEGACY_STORAGE_KEYS.USER,
      ]).catch(() => {});
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      const authError = new Error(resData.message || 'Session expired. Please sign in again.');
      authError.status = 401;
      throw authError;
    }

    if (!response.ok) {
      if (__DEV__) {
        console.warn(`[API Error] ${response.status} on ${url}: ${resData.message}`);
      }
      const apiError = new Error(resData.message || `Server Error (${response.status})`);
      apiError.status = response.status;
      throw apiError;
    }

    return { data: resData, status: response.status };
  } catch (error) {
    if (__DEV__) {
      console.error(`[API Exception] ${method} ${url} - ${error.message}`);
    }
    if (canRetry && (error.name === 'AbortError' || (!error.status && /network request failed|connection reset|econnreset/i.test(error.message || '')))) {
      await new Promise((r) => setTimeout(r, 900));
      return apiRequest(endpoint, method, data, customHeaders, customTimeout, retryLeft - 1);
    }
    if (error.name === 'AbortError') {
      const timeoutErr = new Error('Connection timed out. Please check your internet connection and try again.');
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    if (!error.status && /network request failed/i.test(error.message || '')) {
      const netErr = new Error('No internet connection. Please check your network and try again.');
      netErr.isNetworkError = true;
      throw netErr;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

const client = {
  get: (url, config = {}) => apiRequest(url, 'GET', null, config?.headers, config?.timeout),
  post: (url, data, config = {}) => apiRequest(url, 'POST', data, config?.headers, config?.timeout),
  put: (url, data, config = {}) => apiRequest(url, 'PUT', data, config?.headers, config?.timeout),
  delete: (url, config = {}) => apiRequest(url, 'DELETE', config?.data || null, config?.headers, config?.timeout),
  request: (options) => apiRequest(options.url, options.method, options.data, options.headers, options.timeout),
};

export default client;
