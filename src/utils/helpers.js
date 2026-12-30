// src/utils/helpers.js
export const STORAGE_KEYS = {
  TOKEN: 'vyayamai_token',
  USER: 'vyayamai_user',
  ACTIVE_ROLE: 'vyayamai_active_role',
};

export const LEGACY_STORAGE_KEYS = {
  TOKEN: 'macromate_token',
  USER: 'macromate_user',
  ACTIVE_ROLE: 'macromate_active_role',
};

export const validateEmail = (email) => {
  const trimmed = String(email || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
};

export const getPasswordChecks = (password) => {
  const s = String(password || '');
  return {
    length: s.length >= 8,
    upper: /[A-Z]/.test(s),
    lower: /[a-z]/.test(s),
    digit: /\d/.test(s),
    symbol: /[^A-Za-z0-9]/.test(s),
  };
};

export const validatePassword = (password) => {
  const checks = getPasswordChecks(password);
  if (!checks.length) return 'Password must be at least 8 characters long.';
  if (!checks.upper) return 'Password must include at least one uppercase letter (A-Z).';
  if (!checks.lower) return 'Password must include at least one lowercase letter (a-z).';
  if (!checks.digit) return 'Password must include at least one number (0-9).';
  if (!checks.symbol) return 'Password must include at least one symbol (e.g. !@#$%).';
  return null;
};

export const safeParseJson = (value, fallback = null) => {
  if (typeof value !== 'string') return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export const safeFormatFoods = (detectedFoods, fallback = 'Meal Log') => {
  if (Array.isArray(detectedFoods)) {
    const names = detectedFoods
      .map((item) => (typeof item === 'string' ? item : item?.name || item?.food || ''))
      .filter(Boolean);
    return names.length > 0 ? names.join(', ') : fallback;
  }
  if (typeof detectedFoods === 'string') {
    const parsed = safeParseJson(detectedFoods, null);
    if (Array.isArray(parsed)) {
      return safeFormatFoods(parsed, fallback);
    }
    return detectedFoods.trim() || fallback;
  }
  return fallback;
};

export const formatCurrency = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

export const calculateBMI = (weight, heightCm) => {
  const w = Number(weight);
  const h = Number(heightCm);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return '0.0';
  }
  const heightM = h / 100;
  return (w / (heightM * heightM)).toFixed(1);
};

export const getTimeAgo = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'just now';
  const now = new Date();
  const seconds = Math.max(0, Math.floor((now - date) / 1000));

  let interval = Math.floor(seconds / 31536000);
  if (interval >= 1) return `${interval}y ago`;

  interval = Math.floor(seconds / 2592000);
  if (interval >= 1) return `${interval}mo ago`;

  interval = Math.floor(seconds / 86400);
  if (interval >= 1) return `${interval}d ago`;

  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return `${interval}h ago`;

  interval = Math.floor(seconds / 60);
  if (interval >= 1) return `${interval}m ago`;

  return 'just now';
};
