// macromate-backend/routes/healthRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { getHealthMetrics, logHealthMetrics, uploadBloodReport } = require('../controllers/healthController');
const { protect } = require('../middlewares/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/blood_reports/');
  },
  filename: (req, file, cb) => {
    cb(null, `${req.user.id}_${Date.now()}${path.extname(file.originalname || 'report.jpg')}`);
  },
});

const allowedMimeTypes = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'application/octet-stream'
];

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.bmp'];

    if (allowedMimeTypes.includes(mime) || allowedExts.includes(ext) || !ext) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Please upload a PDF document or lab report photo (JPG, PNG, WEBP).'), false);
    }
  },
});

router.get('/metrics', protect, getHealthMetrics);
router.post('/metrics', protect, logHealthMetrics);
router.post('/blood-report', protect, upload.single('blood_report'), uploadBloodReport);

module.exports = router;
