// macromate-backend/routes/trainerDiscoveryRoutes.js
const express = require('express');
const router = express.Router();
const {
  getTrainers,
  getTrainerById,
  requestTrainerAssignment
} = require('../controllers/trainerDiscoveryController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', getTrainers);
router.get('/:id', getTrainerById);
router.post('/:id/request', protect, requestTrainerAssignment);

module.exports = router;
