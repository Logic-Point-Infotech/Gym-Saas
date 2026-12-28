// macromate-backend/routes/dietRoutes.js
const express = require('express');
const router = express.Router();
const {
  getDietPlan,
  getDietPlanForClient,
  publishDietPlan
} = require('../controllers/dietPlanController');
const {
  getDietCompletions,
  toggleDietCompletion,
} = require('../controllers/completionController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/plan', protect, getDietPlan);
router.get('/completions', protect, getDietCompletions);
router.post('/completions/toggle', protect, toggleDietCompletion);
router.get('/client/:clientId', protect, getDietPlanForClient);
router.get('/client', protect, getDietPlanForClient);
router.get('/', protect, getDietPlan);
router.post('/plan', protect, publishDietPlan);
router.post('/publish', protect, publishDietPlan);
router.post('/', protect, publishDietPlan);

module.exports = router;
