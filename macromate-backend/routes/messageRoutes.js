const express = require('express');
const router = express.Router();
const { getMessages, sendMessage } = require('../controllers/messageController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/:otherUserId', protect, getMessages);
router.post('/send', protect, sendMessage);

module.exports = router;
