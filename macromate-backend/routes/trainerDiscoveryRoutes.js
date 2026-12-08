// macromate-backend/routes/trainerDiscoveryRoutes.js
const express = require('express');
const router = express.Router();
const {
  getTrainers,
  getTrainerById,
  requestTrainerAssignment,
  unassignTrainer
} = require('../controllers/trainerDiscoveryController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', getTrainers);
router.post('/unassign', protect, unassignTrainer);
router.get('/:id', getTrainerById);
router.post('/:id/request', protect, requestTrainerAssignment);

module.exports = router;
