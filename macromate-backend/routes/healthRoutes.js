// macromate-backend/routes/healthRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { getHealthMetrics, logHealthMetrics, uploadBloodReport } = require('../controllers/healthController');
const { getVitals, upsertVitals } = require('../controllers/progressVitalsController');
const { protect } = require('../middlewares/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(os.tmpdir(), 'blood_reports');
    try {
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
    } catch (e) {
      console.warn(`[Multer Destination Warning] ${e.message}`);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const userId = req.user ? req.user.id : 'anon';
    cb(null, `${userId}_${Date.now()}${path.extname(file.originalname || 'report.jpg')}`);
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
router.get('/vitals', protect, getVitals);
router.post('/vitals', protect, upsertVitals);
router.post('/blood-report', protect, upload.single('blood_report'), uploadBloodReport);

module.exports = router;
