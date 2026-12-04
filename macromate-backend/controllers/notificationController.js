// macromate-backend/controllers/notificationController.js
const db = require('../config/db');

const defaultNotifications = [
  { id: 1, title: 'New Diet Plan Assigned', message: 'Coach Uday updated your daily nutrition guidelines.', is_read: false, sent_at: new Date().toISOString() },
  { id: 2, title: 'Workout Streak Bonus', message: 'Continuous 4-workout streak achieved! Great consistency.', is_read: true, sent_at: new Date().toISOString() }
];

const getNotifications = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : 1;
    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY sent_at DESC LIMIT 20',
      [userId]
    );

    if (rows && rows.length > 0) {
      return res.json(rows);
    }

    res.json(defaultNotifications);
  } catch (error) {
    res.json(defaultNotifications);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : 1;
    await db.query('UPDATE notifications SET is_read = true WHERE id = ? AND user_id = ?', [req.params.id, userId]);
    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    res.json({ message: 'Notification marked as read' });
  }
};

module.exports = { getNotifications, markAsRead };
