// macromate-backend/controllers/appointmentController.js
const db = require('../config/db');
const crypto = require('crypto');

function generateCuid() {
  return 'apt_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

// Get appointments for authenticated user (Client or Trainer)
const getAppointments = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;
  const userRole = req.user ? (req.user.role || '').toLowerCase() : 'client';

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  try {
    let queryStr = `
      SELECT a.*, u_t.name as trainer_name, u_t.member_id as trainer_member_id,
             u_c.name as client_name, u_c.member_id as client_member_id
      FROM appointments a
      JOIN users u_t ON a.trainer_id = u_t.id
      JOIN users u_c ON a.client_id = u_c.id
    `;
    let params = [];

    if (userRole === 'trainer') {
      queryStr += ' WHERE a.trainer_id = ?';
      params.push(userId);
    } else {
      queryStr += ' WHERE a.client_id = ?';
      params.push(userId);
    }

    queryStr += ' ORDER BY a.scheduled_at ASC';

    const [appointments] = await db.query(queryStr, params);

    return res.json({ count: appointments.length, data: appointments || [] });
  } catch (err) {
    console.error(`[getAppointments Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve appointments' });
  }
};

// Create a new appointment
const createAppointment = async (req, res, next) => {
  const currentUserId = req.user ? req.user.id : null;
  const { trainer_id, client_id, title, scheduled_at, duration_minutes, notes } = req.body;

  if (!currentUserId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  const targetTrainerId = trainer_id || currentUserId;
  const targetClientId = client_id || currentUserId;

  if (!scheduled_at) {
    return res.status(400).json({ message: 'Scheduled date and time are required' });
  }

  try {
    const aptId = generateCuid();

    const [userRows] = await db.query('SELECT gym_id FROM users WHERE id = ?', [currentUserId]);
    const gymId = (userRows && userRows.length > 0) ? userRows[0].gym_id : null;

    await db.query(
      `INSERT INTO appointments (id, trainer_id, client_id, gym_id, title, scheduled_at, duration_minutes, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, NOW())`,
      [
        aptId,
        targetTrainerId,
        targetClientId,
        gymId,
        title || '1-on-1 Personal Training Session',
        scheduled_at,
        parseInt(duration_minutes) || 45,
        notes || ''
      ]
    );

    return res.status(201).json({
      message: 'Appointment scheduled successfully!',
      appointment: {
        id: aptId,
        trainer_id: targetTrainerId,
        client_id: targetClientId,
        scheduled_at,
        status: 'scheduled'
      }
    });
  } catch (err) {
    console.error(`[createAppointment Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to schedule appointment' });
  }
};

module.exports = {
  getAppointments,
  createAppointment,
};
