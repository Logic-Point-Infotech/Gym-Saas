// macromate-backend/index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');

const app = express();
app.disable('x-powered-by');

// Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// Lightweight IP Rate Limiter for Auth Routes
const authRateBuckets = new Map();
const authRateLimiter = (req, res, next) => {
  const ip = (req.headers['x-forwarded-for'] || req.ip || 'unknown').toString().split(',')[0].trim();
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 40;
  const entry = authRateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    authRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    return res.status(429).json({ message: 'Too many authentication attempts. Please try again in a few minutes.' });
  }
  return next();
};

// Enable CORS & JSON Parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check & Google Play Legal / Account Deletion Web Pages
app.get('/api/health-check', (req, res) => {
  res.json({ status: 'ok', service: 'VyayamAI API', timestamp: new Date().toISOString() });
});

app.get('/legal/privacy', (req, res) => {
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VyayamAI Privacy Policy</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1f2937}h1,h2{color:#111827}</style></head><body><h1>VyayamAI Privacy Policy</h1><p>Last updated: December 2026</p><h2>1. Data We Collect</h2><p>VyayamAI collects account details (name, email, phone), fitness &amp; body biometrics (age, gender, height, weight, BMI), workout logs, meal logs, and optional lab report documents you choose to upload.</p><h2>2. On-Device MealAI Processing</h2><p>Meal photos captured in the Nutrition scanner are processed on-device using ONNX Runtime models. Meal macros are saved to your account only when you confirm and log a meal.</p><h2>3. Consent-Gated Trainer Sharing</h2><p>Your health metrics and nutrition logs are shared with an assigned gym coach only when you are enrolled in their gym and have enabled consent.</p><h2>4. Data Deletion &amp; Contact</h2><p>You may permanently delete your account and associated health data at any time from the VyayamAI mobile app (Profile &rarr; Delete Account) or by emailing <a href="mailto:support@vyayamai.com">support@vyayamai.com</a>.</p></body></html>`);
});

app.get('/legal/terms', (req, res) => {
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VyayamAI Terms of Service</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1f2937}h1,h2{color:#111827}</style></head><body><h1>VyayamAI Terms of Service</h1><p>Last updated: December 2026</p><h2>1. Wellness Disclaimer</h2><p>VyayamAI provides fitness tracking, nutrition estimates, workout routines, and educational lab summaries for informational and wellness purposes only. It is NOT a medical device and does NOT provide medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional before making medical or dietary decisions.</p><h2>2. Account Responsibility</h2><p>You are responsible for maintaining the confidentiality of your login credentials and Member/Trainer ID.</p><h2>3. Contact</h2><p>Questions? Contact <a href="mailto:support@vyayamai.com">support@vyayamai.com</a>.</p></body></html>`);
});

app.get('/legal/delete-account', (req, res) => {
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Delete Your VyayamAI Account</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1f2937}h1,h2{color:#111827}</style></head><body><h1>Delete Your VyayamAI Account</h1><p>You can permanently delete your VyayamAI account and personal health data directly inside the app:</p><ol><li>Open <strong>VyayamAI</strong> and sign in.</li><li>Go to <strong>Profile &rarr; Delete Account</strong>.</li><li>Enter your password to confirm permanent deletion.</li></ol><p>Alternatively, email <a href="mailto:support@vyayamai.com?subject=VyayamAI%20Account%20Deletion%20Request">support@vyayamai.com</a> from your registered email address with your Member/Trainer ID. Deletion requests are processed within 7 business days.</p></body></html>`);
});

// Ensure upload directories exist safely in serverless & local environments
const uploadDir = path.join(os.tmpdir(), 'uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  console.warn('[Directory Init Warning]', e.message);
}

// Serve uploaded files statically
app.use('/uploads', express.static(uploadDir));

// Import Routes
const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const healthRoutes = require('./routes/healthRoutes');
const nutritionRoutes = require('./routes/nutritionRoutes');
const workoutRoutes = require('./routes/workoutRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const trainerApiRoutes = require('./routes/trainerApiRoutes');
const membershipRoutes = require('./routes/membershipRoutes');
const trainerDiscoveryRoutes = require('./routes/trainerDiscoveryRoutes');
const dietRoutes = require('./routes/dietRoutes');
const messageRoutes = require('./routes/messageRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const integrationRoutes = require('./routes/integrationRoutes');
const exerciseRoutes = require('./routes/exerciseRoutes');

// Mount Routes & Aliases
app.use('/api/auth', authRateLimiter, authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/health-metrics', healthRoutes);
app.use('/api/nutrition', nutritionRoutes);
app.use('/api/workout', workoutRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/trainers', trainerDiscoveryRoutes);
app.use('/api/diet', dietRoutes);
app.use('/api/diet-plans', dietRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/integration', integrationRoutes);
app.use('/api/exercises', exerciseRoutes);
app.use('/api', trainerApiRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';

  const response = { message };
  if (process.env.NODE_ENV === 'development') {
    response.error = err.message;
    response.stack = err.stack;
  }

  res.status(status).json(response);
});

// Export app for Vercel Serverless Functions
module.exports = app;

if (require.main === module) {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    console.error('Fatal DB Startup Error: DATABASE_URL environment variable is missing.');
    process.exit(1);
  }
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
}
