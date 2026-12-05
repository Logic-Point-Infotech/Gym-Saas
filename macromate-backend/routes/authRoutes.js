const express = require('express');
const router = express.Router();
const {
  registerClient,
  loginClient,
  registerTrainer,
  loginTrainer,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  completeOnboarding
} = require('../controllers/authController');
const { protect } = require('../middlewares/authMiddleware');

// Client Authentication Routes
router.post('/register', registerClient);
router.post('/login', loginClient);
router.post('/client/register', registerClient);
router.post('/client/login', loginClient);

// Trainer Authentication Routes
router.post('/trainer/register', registerTrainer);
router.post('/trainer/login', loginTrainer);

// Session & Recovery Routes
router.get('/me', protect, getMe);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/verify-email', verifyEmail);
router.post('/onboarding', protect, completeOnboarding);

module.exports = router;
