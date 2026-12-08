// macromate-backend/controllers/messageController.js
const db = require('../config/db');
const crypto = require('crypto');

function generateCuid() {
  return 'msg_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

// Get messages between current user and target user
const getMessages = async (req, res, next) => {
  const currentUserId = req.user ? req.user.id : null;
  const targetUserId = req.params.otherUserId;

  if (!currentUserId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!targetUserId) {
    return res.status(400).json({ message: 'Target user ID is required' });
  }

  try {
    const [messages] = await db.query(
      `SELECT m.*, u_sender.name as sender_name, u_receiver.name as receiver_name
       FROM messages m
       JOIN users u_sender ON m.sender_id = u_sender.id
       JOIN users u_receiver ON m.receiver_id = u_receiver.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
      [currentUserId, targetUserId, targetUserId, currentUserId]
    );

    // Mark unread messages sent by target user as read
    await db.query(
      'UPDATE messages SET is_read = TRUE WHERE sender_id = ? AND receiver_id = ? AND is_read = FALSE',
      [targetUserId, currentUserId]
    );

    return res.json({ count: messages.length, data: messages || [] });
  } catch (err) {
    console.error(`[getMessages Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve messages' });
  }
};

const getConversation = async (req, res, next) => {
  const user1 = req.query.user1 || (req.user ? req.user.id : null);
  const user2 = req.query.user2;

  if (!user1 || !user2) {
    return res.status(400).json({ message: 'user1 and user2 parameters are required' });
  }

  try {
    const [messages] = await db.query(
      `SELECT m.*, u_sender.name as sender_name, u_receiver.name as receiver_name
       FROM messages m
       JOIN users u_sender ON m.sender_id = u_sender.id
       JOIN users u_receiver ON m.receiver_id = u_receiver.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
      [user1, user2, user2, user1]
    );

    return res.json({ count: messages.length, data: messages || [] });
  } catch (err) {
    console.error(`[getConversation Error] ${err.message}`);
    return res.json({ count: 0, data: [] });
  }
};

// Send a direct message
const sendMessage = async (req, res, next) => {
  const currentUserId = req.user ? req.user.id : null;
  const receiver_id = req.body.receiver_id || req.body.recipient_id || req.body.target_user_id;
  const message = req.body.message || req.body.content || req.body.text;

  if (!currentUserId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!receiver_id || !message || !message.trim()) {
    return res.status(400).json({ message: 'Receiver ID and message content are required' });
  }

  try {
    const msgId = generateCuid();
    const cleanMessage = message.trim();

    // Check sender gym_id
    const [userRows] = await db.query('SELECT gym_id FROM users WHERE id = ?', [currentUserId]);
    const gymId = (userRows && userRows.length > 0) ? userRows[0].gym_id : null;

    await db.query(
      `INSERT INTO messages (id, sender_id, receiver_id, gym_id, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, FALSE, NOW())`,
      [msgId, currentUserId, receiver_id, gymId, cleanMessage]
    );

    return res.status(201).json({
      message: 'Message sent successfully!',
      data: {
        id: msgId,
        sender_id: currentUserId,
        receiver_id,
        gym_id: gymId,
        message: cleanMessage,
        is_read: false,
        created_at: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error(`[sendMessage Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to send message' });
  }
};

module.exports = {
  getMessages,
  getConversation,
  sendMessage,
};
