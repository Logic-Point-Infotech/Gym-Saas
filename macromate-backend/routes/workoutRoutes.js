// macromate-backend/routes/workoutRoutes.js
const express = require('express');
const router = express.Router();
const {
  getWorkoutPlan,
  getWorkoutPlanForClient,
  publishWorkoutPlan,
  logWorkout,
  getWorkoutHistory
} = require('../controllers/workoutController');
const {
  getWorkoutCompletions,
  toggleWorkoutCompletion,
} = require('../controllers/completionController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/plan', protect, getWorkoutPlan);
router.get('/completions', protect, getWorkoutCompletions);
router.post('/completions/toggle', protect, toggleWorkoutCompletion);
router.get('/client/:clientId', protect, getWorkoutPlanForClient);
router.get('/client', protect, getWorkoutPlanForClient);
router.get('/history', protect, getWorkoutHistory);
router.post('/log', protect, logWorkout);
router.post('/assign', protect, publishWorkoutPlan);
router.post('/publish', protect, publishWorkoutPlan);
router.get('/', protect, getWorkoutPlanForClient);
router.post('/', protect, publishWorkoutPlan);

module.exports = router;
