// src/config/appConfig.js
import pkg from '../../package.json';

const API_ORIGIN = 'https://gym-saas-src.vercel.app';

export const APP_CONFIG = {
  APP_NAME: 'VyayamAI',
  APP_VERSION: pkg?.version || '3.2.0',
  API_ORIGIN,
  API_BASE_URL: `${API_ORIGIN}/api`,
  SUPPORT_EMAIL: 'support@vyayamai.com',
  PASSWORD_MIN_LENGTH: 8,
  LEGAL_URLS: {
    PRIVACY_POLICY: `${API_ORIGIN}/legal/privacy`,
    TERMS_OF_SERVICE: `${API_ORIGIN}/legal/terms`,
    ACCOUNT_DELETION: `${API_ORIGIN}/legal/delete-account`,
  },
  WELLNESS_DISCLAIMER:
    'For informational and wellness purposes only. VyayamAI does not provide medical advice, diagnosis, or treatment. Always consult a qualified physician regarding any medical condition or lab report.',
};

export default APP_CONFIG;
