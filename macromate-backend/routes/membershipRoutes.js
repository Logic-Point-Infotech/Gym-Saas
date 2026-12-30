// macromate-backend/routes/membershipRoutes.js
const express = require('express');
const router = express.Router();
const {
  getAvailableGyms,
  joinGym,
  getPlans,
  getCurrentMembership,
  selectMembership,
  createCashPaymentRequest,
  getPaymentStatus
} = require('../controllers/membershipController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/gyms', getAvailableGyms);
router.post('/join-gym', protect, joinGym);
router.get('/plans', getPlans);
router.get('/current', protect, getCurrentMembership);
router.post('/select', protect, selectMembership);
router.post('/cash-request', protect, createCashPaymentRequest);
router.get('/payment-status', protect, getPaymentStatus);

module.exports = router;
