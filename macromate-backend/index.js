// macromate-backend/index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();

// Enable CORS & JSON Parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure upload directories exist safely in serverless & local environments
try {
  const uploadDir = path.join('/tmp', 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  console.warn('[Directory Init Warning]', e.message);
}

// Serve uploaded files statically
app.use('/uploads', express.static(path.join('/tmp', 'uploads')));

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

// Mount Routes & Aliases
app.use('/api/auth', authRoutes);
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
