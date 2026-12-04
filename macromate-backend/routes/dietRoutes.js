// macromate-backend/routes/dietRoutes.js
const express = require('express');
const router = express.Router();
const {
  getDietPlan,
  publishDietPlan
} = require('../controllers/dietPlanController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/plan', protect, getDietPlan);
router.post('/plan', protect, publishDietPlan);

module.exports = router;
