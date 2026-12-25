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
  changePassword,
  deleteAccount,
  verifyEmail,
  completeOnboarding
} = require('../controllers/authController');
const { recruitMember, removeMember } = require('../controllers/recruitmentController');
const { issueIntegrationApiKey, revokeIntegrationApiKey } = require('../controllers/integrationKeyController');
const { protect } = require('../middlewares/authMiddleware');

// Client Authentication Routes
router.post('/register', registerClient);
router.post('/login', loginClient);
router.post('/client/register', registerClient);
router.post('/client/login', loginClient);

// Trainer Authentication Routes
router.post('/trainer/register', registerTrainer);
router.post('/trainer/login', loginTrainer);

// Gym Admin Recruitment & Removal Operations
router.post('/admin/recruit', recruitMember);
router.post('/admin/remove', removeMember);
router.post('/owner/recruit', recruitMember); // Legacy alias
router.post('/owner/remove', removeMember);   // Legacy alias

// Admin Key Management Routes
router.post('/admin/keys/issue', protect, issueIntegrationApiKey);
router.post('/admin/keys/revoke', protect, revokeIntegrationApiKey);

// Session, Security & Account Lifecycle Routes
router.get('/me', protect, getMe);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/change-password', protect, changePassword);
router.delete('/account', protect, deleteAccount);
router.post('/account/delete', protect, deleteAccount);
router.post('/verify-email', verifyEmail);
router.post('/onboarding', protect, completeOnboarding);

module.exports = router;
