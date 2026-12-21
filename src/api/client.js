// src/api/client.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/helpers';

const BASE_URL = 'https://gym-saas-src.vercel.app/api';

let onUnauthorizedCallback = null;

export const setOnUnauthorized = (cb) => {
  onUnauthorizedCallback = cb;
};

async function apiRequest(endpoint, method = 'GET', data = null, customHeaders = {}, customTimeout = null) {
  const token = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...customHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${cleanEndpoint}`;

  console.log(`[API Request] ${method} ${url}`);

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
  const timeoutMs = customTimeout || (isFormData ? 30000 : 12000);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  config.signal = controller.signal;

  try {
    const response = await fetch(url, config);

    console.log(`[API Response] ${response.status} ${url}`);

    const resData = await response.json().catch(() => ({}));

    if (response.status === 401) {
      console.warn(`[API 401] Unauthorized on ${url}`);
      await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER]);
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      throw new Error(resData.message || 'Not authorized, please login again.');
    }

    if (!response.ok) {
      console.warn(`[API Error] ${response.status} on ${url}: ${resData.message}`);
      throw new Error(resData.message || `Server Error (${response.status})`);
    }

    return { data: resData, status: response.status };
  } catch (error) {
    console.error(`[API Exception] ${method} ${url} - ${error.message}`);
    if (error.name === 'AbortError') {
      throw new Error('Connection timed out. Please check your internet connection and try again.');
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
  delete: (url, config = {}) => apiRequest(url, 'DELETE', null, config?.headers, config?.timeout),
  request: (options) => apiRequest(options.url, options.method, options.data, options.headers, options.timeout),
};

export default client;
