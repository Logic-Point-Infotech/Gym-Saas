// macromate-backend/routes/profileRoutes.js
const express = require('express');
const router = express.Router();
const { getProfile, updateProfile, getMemberHistory, getConsent, updateConsent } = require('../controllers/profileController');
const { getProgressSummary } = require('../controllers/progressVitalsController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, getProfile);
router.put('/', protect, updateProfile);
router.get('/progress', protect, getProgressSummary);
router.get('/member-history', protect, getMemberHistory);
router.get('/consent', protect, getConsent);
router.put('/consent', protect, updateConsent);

module.exports = router;
