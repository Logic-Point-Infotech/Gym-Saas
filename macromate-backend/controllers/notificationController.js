// macromate-backend/controllers/notificationController.js
const db = require('../config/db');

const getNotifications = async (req, res) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY sent_at DESC LIMIT 30',
      [userId]
    );

    return res.json(rows || []);
  } catch (error) {
    console.warn(`[getNotifications Error] ${error.message}`);
    return res.json([]);
  }
};

const markAsRead = async (req, res) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    await db.query(
      'UPDATE notifications SET is_read = true WHERE id = ? AND user_id = ?',
      [req.params.id, userId]
    );
    return res.json({ message: 'Notification marked as read' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to mark notification as read' });
  }
};

module.exports = { getNotifications, markAsRead };
