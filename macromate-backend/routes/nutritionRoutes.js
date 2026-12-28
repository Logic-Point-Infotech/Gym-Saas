// macromate-backend/routes/nutritionRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const os = require('os');
const upload = multer({ dest: path.join(os.tmpdir(), 'uploads') });
const {
  getTodayLog,
  logMeal,
  getNutritionHistory,
  analyzeMealImage,
  estimateMealText
} = require('../controllers/nutritionController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/log/today', protect, getTodayLog);
router.post('/meal', protect, logMeal);
router.get('/history', protect, getNutritionHistory);
router.post('/analyze-image', protect, upload.single('image'), analyzeMealImage);
router.post('/analyze', protect, upload.single('image'), analyzeMealImage);
router.post('/estimate-text', protect, estimateMealText);

module.exports = router;
