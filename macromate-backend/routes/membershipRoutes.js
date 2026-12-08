// macromate-backend/routes/membershipRoutes.js
const express = require('express');
const router = express.Router();
const {
  getPlans,
  getCurrentMembership,
  selectMembership,
  createCashPaymentRequest,
  getPaymentStatus
} = require('../controllers/membershipController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/plans', getPlans);
router.get('/current', protect, getCurrentMembership);
router.post('/select', protect, selectMembership);
router.post('/cash-request', protect, createCashPaymentRequest);
router.get('/payment-status', protect, getPaymentStatus);

module.exports = router;
