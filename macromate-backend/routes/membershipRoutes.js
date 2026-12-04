// macromate-backend/routes/membershipRoutes.js
const express = require('express');
const router = express.Router();
const {
  getPlans,
  getCurrentMembership,
  selectMembership
} = require('../controllers/membershipController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/plans', getPlans);
router.get('/current', protect, getCurrentMembership);
router.post('/select', protect, selectMembership);

module.exports = router;
