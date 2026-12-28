// macromate-backend/controllers/messageController.js
const db = require('../config/db');
const { encryptChatMessage, decryptChatMessage } = require('../utils/chatCrypto');

function decryptMessageRow(row) {
  if (!row) return row;
  const plain = decryptChatMessage(row.content || row.message || '');
  return {
    ...row,
    content: plain,
    message: plain,
    encrypted: true,
  };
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
      `SELECT m.id, m.sender_id, m.receiver_id, m.content, m.content as message, m.is_read, m.created_at,
              u_sender.name as sender_name, u_receiver.name as receiver_name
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
    ).catch(() => {});

    const decrypted = (messages || []).map(decryptMessageRow);
    return res.json({ count: decrypted.length, data: decrypted });
  } catch (err) {
    console.error(`[getMessages Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve messages' });
  }
};

const getConversation = async (req, res, next) => {
  const currentUserId = req.user ? req.user.id : null;
  const user1 = req.query.user1 || currentUserId;
  const user2 = req.query.user2;

  if (!user1 || !user2) {
    return res.status(400).json({ message: 'user1 and user2 parameters are required' });
  }

  const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
  if (!isAdmin && currentUserId !== user1 && currentUserId !== user2) {
    return res.status(403).json({ message: 'Forbidden: cannot read another user conversation' });
  }

  try {
    const [messages] = await db.query(
      `SELECT m.id, m.sender_id, m.receiver_id, m.content, m.content as message, m.is_read, m.created_at,
              u_sender.name as sender_name, u_receiver.name as receiver_name
       FROM messages m
       JOIN users u_sender ON m.sender_id = u_sender.id
       JOIN users u_receiver ON m.receiver_id = u_receiver.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
      [user1, user2, user2, user1]
    );

    const decrypted = (messages || []).map(decryptMessageRow);
    return res.json({ count: decrypted.length, data: decrypted });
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
    // Only allow messaging between actively linked trainer & client (or admin)
    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    if (!isAdmin) {
      const [alloc] = await db.query(
        `SELECT id FROM trainer_allocations
         WHERE is_active = TRUE
           AND ((trainer_id = ? AND client_id = ?) OR (trainer_id = ? AND client_id = ?))
         LIMIT 1`,
        [currentUserId, receiver_id, receiver_id, currentUserId]
      );
      if (!alloc || alloc.length === 0) {
        return res.status(403).json({
          message: 'Messaging unavailable: you are not actively linked with this user.'
        });
      }
    }

    const cleanMessage = message.trim();
    const encryptedContent = encryptChatMessage(cleanMessage);

    const [result] = await db.query(
      `INSERT INTO messages (sender_id, receiver_id, content, is_read, created_at)
       VALUES (?, ?, ?, FALSE, NOW())`,
      [currentUserId, receiver_id, encryptedContent]
    );

    const insertedMsgId = result.insertId || Date.now();

    return res.status(201).json({
      message: 'Message sent successfully!',
      data: {
        id: insertedMsgId,
        sender_id: currentUserId,
        receiver_id,
        content: cleanMessage,
        message: cleanMessage,
        encrypted: true,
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
