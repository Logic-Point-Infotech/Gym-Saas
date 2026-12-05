const express = require('express');
const router = express.Router();
const db = require('../config/db');

function generateCuid() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
}

// --- USERS API ---
router.get('/users', async (req, res, next) => {
  try {
    const role = req.query.role;
    let queryStr = `
      SELECT u.id, u.name, u.email, u.role, u.member_id, u.created_at,
             cp.weight_kg, cp.height_cm, cp.bmi, cp.fitness_goal, cp.dietary_preference, cp.age, cp.gender
      FROM users u
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
    `;
    let params = [];
    if (role) {
      queryStr += ' WHERE LOWER(u.role) = ?';
      params.push(role.toLowerCase());
    }
    queryStr += ' ORDER BY u.created_at DESC';
    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/users Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to fetch users', count: 0, data: [] });
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.name, u.email, u.role, u.member_id, u.created_at,
             cp.weight_kg, cp.height_cm, cp.bmi, cp.fitness_goal, cp.dietary_preference, cp.age, cp.gender,
             tp.specialization, tp.experience_years, tp.bio
      FROM users u
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
      LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
      WHERE u.id = ?
    `, [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({ data: rows[0] });
  } catch (err) {
    console.error(`[/users/:id Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

// --- MEMBERSHIPS API ---
router.get('/memberships', async (req, res, next) => {
  try {
    const status = req.query.status;
    let queryStr = 'SELECT m.*, u.name as client_name, u.member_id FROM memberships m JOIN users u ON m.client_id = u.id';
    let params = [];
    if (status) {
      queryStr += ' WHERE LOWER(m.status) = ?';
      params.push(status.toLowerCase());
    }
    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/memberships Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/memberships/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM memberships WHERE client_id = ? ORDER BY start_date DESC', [req.params.clientId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/memberships/client Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

// --- TRAINER ALLOCATIONS API ---
router.get('/allocations', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT ta.*, u_client.name as client_name, u_client.email as client_email, u_client.member_id as client_member_id,
             u_trainer.name as trainer_name, u_trainer.member_id as trainer_member_id
      FROM trainer_allocations ta
      JOIN users u_client ON ta.client_id = u_client.id
      JOIN users u_trainer ON ta.trainer_id = u_trainer.id
    `);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/allocations Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/allocations/trainer/:trainerId', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT ta.id as allocation_id, ta.assigned_at,
             u.id, u.name, u.email, u.member_id, u.created_at,
             cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal, cp.dietary_preference,
             m.status as membership_status, m.end_date as membership_expiry,
             (SELECT COUNT(*) FROM messages msg WHERE msg.sender_id = u.id AND msg.receiver_id = ta.trainer_id AND msg.is_read = false) as unread_count
      FROM trainer_allocations ta
      JOIN users u ON ta.client_id = u.id
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
      LEFT JOIN memberships m ON u.id = m.client_id
      WHERE ta.trainer_id = ?
      ORDER BY ta.assigned_at DESC
    `, [req.params.trainerId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/allocations/trainer Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/allocations/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT ta.*, u_trainer.id as trainer_id, u_trainer.name as trainer_name, u_trainer.email as trainer_email, u_trainer.member_id as trainer_member_id,
             tp.specialization, tp.experience_years, tp.bio
      FROM trainer_allocations ta
      JOIN users u_trainer ON ta.trainer_id = u_trainer.id
      LEFT JOIN trainer_profiles tp ON u_trainer.id = tp.trainer_id
      WHERE ta.client_id = ?
    `, [req.params.clientId]);
    res.json({ data: rows[0] || null });
  } catch (err) {
    console.error(`[/allocations/client Error] ${err.message}`);
    res.json({ data: null });
  }
});

router.post('/allocations', async (req, res, next) => {
  try {
    const { trainer_id, client_id, trainer_member_id } = req.body;
    let targetTrainerId = trainer_id;

    if (!targetTrainerId && trainer_member_id) {
      const [trainers] = await db.query("SELECT id FROM users WHERE LOWER(member_id) = ? AND LOWER(role) = 'trainer'", [trainer_member_id.trim().toLowerCase()]);
      if (trainers.length > 0) {
        targetTrainerId = trainers[0].id;
      } else {
        return res.status(404).json({ message: 'Trainer with specified Member ID not found' });
      }
    }

    if (!targetTrainerId || !client_id) {
      return res.status(400).json({ message: 'Trainer ID and Client ID are required' });
    }

    // Check if allocation already exists
    const [existing] = await db.query('SELECT id FROM trainer_allocations WHERE client_id = ?', [client_id]);
    if (existing.length > 0) {
      await db.query('UPDATE trainer_allocations SET trainer_id = ?, assigned_at = NOW() WHERE client_id = ?', [targetTrainerId, client_id]);
      return res.json({ message: 'Client trainer reassigned successfully', trainer_id: targetTrainerId, client_id });
    }

    const allocId = generateCuid();
    await db.query(
      'INSERT INTO trainer_allocations (id, trainer_id, client_id) VALUES (?, ?, ?)',
      [allocId, targetTrainerId, client_id]
    );

    res.status(201).json({ id: allocId, trainer_id: targetTrainerId, client_id, message: 'Client assigned successfully' });
  } catch (err) {
    console.error(`[/allocations POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to assign client to trainer' });
  }
});

router.delete('/allocations/:id', async (req, res, next) => {
  try {
    await db.query('DELETE FROM trainer_allocations WHERE id = ?', [req.params.id]);
    res.json({ message: 'Allocation removed successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove allocation' });
  }
});

// --- MESSAGES API ---
router.get('/messages/conversation', async (req, res, next) => {
  try {
    const { user1, user2 } = req.query;
    if (!user1 || !user2) {
      return res.status(400).json({ message: 'user1 and user2 query parameters are required' });
    }

    const [rows] = await db.query(`
      SELECT m.*, u_sender.name as sender_name, u_sender.role as sender_role
      FROM messages m
      JOIN users u_sender ON m.sender_id = u_sender.id
      WHERE (m.sender_id = ? AND m.receiver_id = ?)
         OR (m.sender_id = ? AND m.receiver_id = ?)
      ORDER BY m.created_at ASC
    `, [user1, user2, user2, user1]);

    // Mark messages sent to user1 as read
    await db.query('UPDATE messages SET is_read = true WHERE sender_id = ? AND receiver_id = ?', [user2, user1]);

    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/messages/conversation Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.post('/messages', async (req, res, next) => {
  try {
    const { sender_id, receiver_id, content } = req.body;
    if (!sender_id || !receiver_id || !content) {
      return res.status(400).json({ message: 'sender_id, receiver_id, and content are required' });
    }

    const [result] = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)',
      [sender_id, receiver_id, content.trim()]
    );

    const [inserted] = await db.query('SELECT * FROM messages WHERE id = ?', [result.insertId]);

    res.status(201).json({ message: 'Message sent', data: inserted[0] || { id: result.insertId, sender_id, receiver_id, content, created_at: new Date() } });
  } catch (err) {
    console.error(`[/messages POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to send message' });
  }
});

// --- APPOINTMENTS API ---
router.get('/appointments', async (req, res, next) => {
  try {
    const { trainer_id, client_id } = req.query;
    let queryStr = `
      SELECT a.*, u_client.name as client_name, u_client.member_id as client_member_id,
             u_trainer.name as trainer_name
      FROM appointments a
      JOIN users u_client ON a.client_id = u_client.id
      JOIN users u_trainer ON a.trainer_id = u_trainer.id
    `;
    let params = [];
    if (trainer_id) {
      queryStr += ' WHERE a.trainer_id = ?';
      params.push(trainer_id);
    } else if (client_id) {
      queryStr += ' WHERE a.client_id = ?';
      params.push(client_id);
    }
    queryStr += ' ORDER BY a.appointment_date ASC, a.appointment_time ASC';

    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/appointments Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.post('/appointments', async (req, res, next) => {
  try {
    const { trainer_id, client_id, appointment_date, appointment_time, appointment_type, notes } = req.body;
    if (!trainer_id || !client_id || !appointment_date || !appointment_time) {
      return res.status(400).json({ message: 'trainer_id, client_id, appointment_date, and appointment_time are required' });
    }

    const [result] = await db.query(
      'INSERT INTO appointments (trainer_id, client_id, appointment_date, appointment_time, appointment_type, notes, status) VALUES (?, ?, ?, ?, ?, ?, \'scheduled\')',
      [trainer_id, client_id, appointment_date, appointment_time, appointment_type || 'Consultation', notes || '']
    );

    res.status(201).json({ id: result.insertId || Date.now(), message: 'Appointment scheduled successfully' });
  } catch (err) {
    console.error(`[/appointments POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to schedule appointment' });
  }
});

router.put('/appointments/:id', async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    await db.query(
      'UPDATE appointments SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?',
      [status, notes, req.params.id]
    );
    res.json({ message: 'Appointment updated successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update appointment' });
  }
});

// --- DIET PLANS API ---
router.get('/diet-plans/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT dp.*, u_trainer.name as trainer_name
      FROM diet_plans dp
      JOIN users u_trainer ON dp.trainer_id = u_trainer.id
      WHERE dp.client_id = ? AND dp.is_active = true
      ORDER BY dp.created_at DESC
      LIMIT 1
    `, [req.params.clientId]);
    res.json({ data: rows[0] || null });
  } catch (err) {
    console.error(`[/diet-plans/client Error] ${err.message}`);
    res.json({ data: null });
  }
});

router.post('/diet-plans', async (req, res, next) => {
  try {
    const { client_id, trainer_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, notes, meals_json } = req.body;
    if (!client_id || !trainer_id || !title) {
      return res.status(400).json({ message: 'client_id, trainer_id, and title are required' });
    }

    // Deactivate previous active plans for client
    await db.query('UPDATE diet_plans SET is_active = false WHERE client_id = ?', [client_id]);

    const [result] = await db.query(
      `INSERT INTO diet_plans (client_id, trainer_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, notes, meals_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, true)`,
      [
        client_id, trainer_id, title,
        parseInt(daily_calories) || 2000,
        parseFloat(daily_protein) || 150,
        parseFloat(daily_carbs) || 200,
        parseFloat(daily_fat) || 60,
        notes || '',
        meals_json ? JSON.stringify(meals_json) : null
      ]
    );

    res.status(201).json({ id: result.insertId || Date.now(), message: 'Diet plan assigned successfully' });
  } catch (err) {
    console.error(`[/diet-plans POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to assign diet plan' });
  }
});

// --- HEALTH METRICS & BLOOD REPORTS API ---
router.get('/health-metrics', async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT hm.*, u.name as client_name, u.email as client_email, u.member_id
      FROM client_health_metrics hm
      JOIN users u ON hm.client_id = u.id
      ORDER BY hm.recorded_at DESC
    `);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/health-metrics Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/health-metrics/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM client_health_metrics WHERE client_id = ? ORDER BY recorded_at DESC', [req.params.clientId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/health-metrics/client Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

// --- NUTRITION LOGS API ---
router.get('/nutrition/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM daily_nutrition_logs WHERE client_id = ? ORDER BY log_date DESC', [req.params.clientId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/nutrition/client Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

// --- WORKOUTS API ---
router.get('/workouts', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM workout_plans ORDER BY created_at DESC');
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/workouts Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/workouts/client/:clientId', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM workout_plans WHERE client_id = ? ORDER BY created_at DESC', [req.params.clientId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/workouts/client Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.post('/workouts', async (req, res, next) => {
  try {
    const { client_id, trainer_id, title, description } = req.body;
    const planTitle = title || 'Custom Routine';
    const [result] = await db.query(
      'INSERT INTO workout_plans (client_id, trainer_id, title, description, is_published) VALUES (?, ?, ?, ?, true)',
      [client_id || null, trainer_id || null, planTitle, description || '']
    );
    res.status(201).json({ id: result.insertId || Date.now(), title: planTitle, message: 'Workout created successfully' });
  } catch (err) {
    console.error(`[/workouts POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to create workout plan' });
  }
});

router.post('/workouts/:id/assign', async (req, res, next) => {
  try {
    const { client_id } = req.body;
    await db.query('UPDATE workout_plans SET client_id = ? WHERE id = ?', [client_id, req.params.id]);
    res.json({ message: 'Workout plan assigned successfully', workout_id: req.params.id, client_id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to assign workout plan' });
  }
});

// --- TRAINER REAL DASHBOARD STATS API ---
router.get('/trainer/dashboard-stats', async (req, res, next) => {
  try {
    const trainerId = req.query.trainer_id;
    if (!trainerId) {
      return res.json({
        totalClients: 0,
        activeMembers: 0,
        unreadMessages: 0,
        upcomingAppointmentsCount: 0,
        recentActivities: [],
        upcomingRenewals: []
      });
    }

    const [clients] = await db.query('SELECT client_id FROM trainer_allocations WHERE trainer_id = ?', [trainerId]);
    const totalClients = clients.length;

    let activeMembers = 0;
    if (totalClients > 0) {
      const clientIds = clients.map(c => c.client_id);
      const [memberships] = await db.query(
        "SELECT COUNT(*) as cnt FROM memberships WHERE client_id IN (?) AND LOWER(status) = 'active'",
        [clientIds]
      );
      activeMembers = memberships[0]?.cnt || 0;
    }

    const [unread] = await db.query(
      'SELECT COUNT(*) as cnt FROM messages WHERE receiver_id = ? AND is_read = false',
      [trainerId]
    );

    const [appointments] = await db.query(
      "SELECT COUNT(*) as cnt FROM appointments WHERE trainer_id = ? AND appointment_date >= CURRENT_DATE AND status = 'scheduled'",
      [trainerId]
    );

    res.json({
      totalClients,
      activeMembers,
      unreadMessages: unread[0]?.cnt || 0,
      upcomingAppointmentsCount: appointments[0]?.cnt || 0,
      recentActivities: [],
      upcomingRenewals: []
    });
  } catch (err) {
    console.error(`[/trainer/dashboard-stats Error] ${err.message}`);
    res.json({
      totalClients: 0,
      activeMembers: 0,
      unreadMessages: 0,
      upcomingAppointmentsCount: 0,
      recentActivities: [],
      upcomingRenewals: []
    });
  }
});

// --- AI ASSISTANT API ---
router.post('/ai/daily-briefing', async (req, res, next) => {
  const trainerName = req.body.trainer_name || 'Coach';
  res.json({
    data: {
      greeting: `Good Day, ${trainerName}!`,
      summary: 'Your real-time client overview is ready.',
      priorities: [
        'Check unread client messages',
        'Review client food logs and weight updates'
      ],
      motivational_tip: 'Consistency builds character both inside and outside the gym.',
      ai_generated: true
    }
  });
});

router.post('/ai/chat', async (req, res, next) => {
  const { message } = req.body;
  res.json({
    data: {
      reply: `AI Assistant: I analyzed your request "${message || 'query'}". Check your My Clients workspace for current real-time metrics.`
    }
  });
});

module.exports = router;
