// macromate-backend/routes/messageRoutes.js
const express = require('express');
const router = express.Router();
const { getMessages, getConversation, sendMessage } = require('../controllers/messageController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/conversation', protect, getConversation);
router.get('/:otherUserId', protect, getMessages);
router.post('/send', protect, sendMessage);
router.post('/', protect, sendMessage);

module.exports = router;
