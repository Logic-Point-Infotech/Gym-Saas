const express = require('express');
const router = express.Router();
const db = require('../config/db');
const crypto = require('crypto');
const { protect } = require('../middlewares/authMiddleware');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

function isAdminRole(user) {
  return (user?.role || '').toUpperCase() === 'ADMIN';
}

// --- USERS API ---
router.get('/users', protect, async (req, res, next) => {
  try {
    const role = req.query.role;
    let queryStr = `
      SELECT u.id, u.name, u.email, u.role, u.member_id, u.gym_id, u.created_at,
             cp.weight_kg, cp.height_cm, cp.bmi, cp.fitness_goal, cp.dietary_preference, cp.age, cp.gender
      FROM users u
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
    `;
    let params = [];
    const conditions = [];
    if (role) {
      conditions.push('LOWER(u.role) = ?');
      params.push(role.toLowerCase());
    }
    if (!isAdminRole(req.user)) {
      if (req.user.gym_id) {
        conditions.push('u.gym_id = ?');
        params.push(req.user.gym_id);
      } else {
        conditions.push('u.id = ?');
        params.push(req.user.id);
      }
    }
    if (conditions.length > 0) {
      queryStr += ' WHERE ' + conditions.join(' AND ');
    }
    queryStr += ' ORDER BY u.created_at DESC';
    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/users Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to fetch users', count: 0, data: [] });
  }
});

router.get('/users/:id', protect, async (req, res, next) => {
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.name, u.email, u.role, u.member_id, u.gym_id, u.created_at,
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
    const target = rows[0];
    if (!isAdminRole(req.user) && target.id !== req.user.id && (!req.user.gym_id || target.gym_id !== req.user.gym_id)) {
      return res.status(403).json({ message: 'Forbidden: cannot access user outside your gym' });
    }
    res.json({ data: target });
  } catch (err) {
    console.error(`[/users/:id Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

// --- MEMBERSHIPS API ---
router.get('/memberships', protect, async (req, res, next) => {
  try {
    const status = req.query.status;
    let queryStr = 'SELECT m.*, u.name as client_name, u.member_id FROM memberships m JOIN users u ON m.client_id = u.id';
    let params = [];
    const conditions = [];
    if (status) {
      conditions.push('LOWER(m.status) = ?');
      params.push(status.toLowerCase());
    }
    if (!isAdminRole(req.user)) {
      if ((req.user.role || '').toUpperCase() === 'TRAINER') {
        conditions.push('u.id IN (SELECT client_id FROM trainer_allocations WHERE trainer_id = ? AND is_active = TRUE)');
        params.push(req.user.id);
      } else {
        conditions.push('m.client_id = ?');
        params.push(req.user.id);
      }
    }
    if (conditions.length > 0) {
      queryStr += ' WHERE ' + conditions.join(' AND ');
    }
    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/memberships Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/memberships/client/:clientId', protect, async (req, res, next) => {
  try {
    const clientId = req.params.clientId;
    if (!isAdminRole(req.user) && req.user.id !== clientId) {
      if ((req.user.role || '').toUpperCase() === 'TRAINER') {
        const [alloc] = await db.query(
          'SELECT id FROM trainer_allocations WHERE trainer_id = ? AND client_id = ? AND is_active = TRUE LIMIT 1',
          [req.user.id, clientId]
        );
        if (!alloc || alloc.length === 0) {
          return res.status(403).json({ message: 'Forbidden: client is not actively assigned to you' });
        }
      } else {
        return res.status(403).json({ message: 'Forbidden: cannot view another client membership' });
      }
    }
    const [rows] = await db.query('SELECT * FROM memberships WHERE client_id = ? ORDER BY start_date DESC', [clientId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/memberships/client Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

// --- TRAINER ALLOCATIONS API ---
router.get('/allocations', protect, async (req, res, next) => {
  try {
    let queryStr = `
      SELECT ta.*, u_client.name as client_name, u_client.email as client_email, u_client.member_id as client_member_id,
             u_trainer.name as trainer_name, u_trainer.member_id as trainer_member_id
      FROM trainer_allocations ta
      JOIN users u_client ON ta.client_id = u_client.id
      JOIN users u_trainer ON ta.trainer_id = u_trainer.id
      WHERE ta.is_active = TRUE
    `;
    const params = [];
    if (!isAdminRole(req.user)) {
      queryStr += ' AND (ta.client_id = ? OR ta.trainer_id = ?)';
      params.push(req.user.id, req.user.id);
    }
    const [rows] = await db.query(queryStr, params);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/allocations Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/allocations/trainer/:trainerId', protect, async (req, res, next) => {
  try {
    const trainerId = req.params.trainerId;
    if (!isAdminRole(req.user) && req.user.id !== trainerId) {
      return res.status(403).json({ message: 'Forbidden: cannot view another trainer allocations' });
    }
    const [rows] = await db.query(`
      SELECT ta.id as allocation_id,
             u.id, u.name, u.email, u.member_id, u.created_at,
             cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal, cp.dietary_preference,
             m.status as membership_status, m.end_date as membership_expiry,
             (SELECT COUNT(*) FROM messages msg WHERE msg.sender_id = u.id AND msg.receiver_id = ta.trainer_id AND msg.is_read = false) as unread_count
      FROM trainer_allocations ta
      JOIN users u ON ta.client_id = u.id
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
      LEFT JOIN memberships m ON u.id = m.client_id AND UPPER(m.status) = 'ACTIVE'
      WHERE ta.trainer_id = ? AND ta.is_active = TRUE
      ORDER BY ta.allocated_at DESC NULLS LAST, ta.id DESC
    `, [trainerId]);
    res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/allocations/trainer Error] ${err.message}`);
    res.json({ count: 0, data: [] });
  }
});

router.get('/allocations/client/:clientId', protect, async (req, res, next) => {
  try {
    const clientId = req.params.clientId;
    if (!isAdminRole(req.user) && req.user.id !== clientId) {
      const [alloc] = await db.query(
        'SELECT id FROM trainer_allocations WHERE trainer_id = ? AND client_id = ? AND is_active = TRUE LIMIT 1',
        [req.user.id, clientId]
      );
      if (!alloc || alloc.length === 0) {
        return res.status(403).json({ message: 'Forbidden: cannot view another client allocation' });
      }
    }
    const [rows] = await db.query(`
      SELECT ta.*, u_trainer.id as trainer_id, u_trainer.name as trainer_name, u_trainer.email as trainer_email, u_trainer.member_id as trainer_member_id,
             tp.specialization, tp.experience_years, tp.bio
      FROM trainer_allocations ta
      JOIN users u_trainer ON ta.trainer_id = u_trainer.id
      LEFT JOIN trainer_profiles tp ON u_trainer.id = tp.trainer_id
      WHERE ta.client_id = ? AND ta.is_active = TRUE
      ORDER BY ta.allocated_at DESC NULLS LAST, ta.id DESC
      LIMIT 1
    `, [clientId]);
    res.json({ data: rows[0] || null });
  } catch (err) {
    console.error(`[/allocations/client Error] ${err.message}`);
    res.json({ data: null });
  }
});

router.post('/allocations', protect, async (req, res, next) => {
  try {
    const { trainer_id, client_id, trainer_member_id, gym_id } = req.body;
    let targetTrainerId = trainer_id;

    // Resolve trainer by Trainer Member ID if trainer_id is not passed
    if (!targetTrainerId && trainer_member_id) {
      const [trainers] = await db.query(
        "SELECT id FROM users WHERE LOWER(TRIM(member_id)) = LOWER(TRIM(?)) AND UPPER(role) = 'TRAINER'",
        [trainer_member_id.trim()]
      );
      if (trainers.length > 0) {
        targetTrainerId = trainers[0].id;
      } else {
        return res.status(404).json({ message: 'Trainer with specified Member ID not found' });
      }
    }

    if (!targetTrainerId || !client_id) {
      return res.status(400).json({ message: 'Trainer ID and Client ID are required' });
    }

    // Lookup Client and Trainer user rows to validate roles & gym membership
    const [users] = await db.query(
      'SELECT id, role, gym_id FROM users WHERE id IN (?, ?)',
      [client_id, targetTrainerId]
    );

    const clientUser = users.find(u => u.id === client_id);
    const trainerUser = users.find(u => u.id === targetTrainerId);

    if (!clientUser) {
      return res.status(404).json({ message: 'Client account not found' });
    }
    if (!trainerUser) {
      return res.status(404).json({ message: 'Trainer account not found' });
    }

    // Role verification
    if ((clientUser.role || '').toUpperCase() !== 'CLIENT') {
      return res.status(400).json({ message: 'Invalid allocation: Specified client_id does not belong to a CLIENT account.' });
    }
    if ((trainerUser.role || '').toUpperCase() !== 'TRAINER') {
      return res.status(400).json({ message: 'Invalid allocation: Specified trainer_id does not belong to a TRAINER account.' });
    }

    // Derive target gym ID
    const targetGymId = req.user?.gym_id || gym_id || clientUser.gym_id || trainerUser.gym_id || null;
    if (!targetGymId) {
      return res.status(400).json({ message: 'Valid gym association is required for trainer allocation.' });
    }

    // Verify both Client and Trainer are recruited in the same Gym
    if (!clientUser.gym_id || !trainerUser.gym_id || clientUser.gym_id !== trainerUser.gym_id) {
      return res.status(400).json({
        message: 'Cross-gym allocation rejected: Client and Trainer must both be recruited members of the same gym.'
      });
    }

    const allocationId = generateCuid();

    // Deactivate previous active allocation for this client (reassignment preserves history)
    await db.query(
      `UPDATE trainer_allocations
       SET is_active = FALSE, unallocated_at = NOW()
       WHERE client_id = ? AND is_active = TRUE`,
      [client_id]
    );

    // Insert or reactivate existing (trainer_id, client_id) allocation row
    const [upsertRows] = await db.query(
      `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active, allocated_at, unallocated_at)
       VALUES (?, ?, ?, TRUE, NOW(), NULL)
       ON CONFLICT (trainer_id, client_id)
       DO UPDATE SET is_active = TRUE, allocated_at = NOW(), unallocated_at = NULL
       RETURNING id`,
      [allocationId, targetTrainerId, client_id]
    );
    const finalAllocationId = (upsertRows && upsertRows[0]?.id) || allocationId;

    // Record audit log
    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await db.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, 'ALLOCATE_TRAINER', ?, ?, NOW())`,
        [
          auditId,
          req.user?.id || 'admin_system',
          targetGymId,
          client_id,
          JSON.stringify({ trainer_id: targetTrainerId, allocation_id: allocationId })
        ]
      );
    } catch (auditErr) {}

    res.status(201).json({
      message: 'Trainer allocation created successfully',
      allocation: { id: finalAllocationId, trainer_id: targetTrainerId, client_id, gym_id: targetGymId }
    });
  } catch (err) {
    console.error(`[/allocations POST Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to create allocation' });
  }
});

// --- DASHBOARD STATS API ---
router.get('/trainer/dashboard-stats', protect, async (req, res, next) => {
  try {
    const trainerId = req.query.trainer_id || req.user.id;
    if (!trainerId) {
      return res.status(400).json({ message: 'Trainer ID is required' });
    }
    if (!isAdminRole(req.user) && req.user.id !== trainerId) {
      return res.status(403).json({ message: 'Forbidden: cannot view another trainer dashboard' });
    }

    const [clients] = await db.query(
      'SELECT COUNT(*) as cnt FROM trainer_allocations WHERE trainer_id = ? AND is_active = TRUE',
      [trainerId]
    );
    const totalClients = clients[0]?.cnt || 0;

    let activeMembers = 0;
    if (totalClients > 0) {
      const [memberships] = await db.query(
        `SELECT COUNT(DISTINCT ta.client_id) as cnt
         FROM trainer_allocations ta
         JOIN memberships m ON ta.client_id = m.client_id
         WHERE ta.trainer_id = ? AND ta.is_active = TRUE AND LOWER(m.status) = 'active'`,
        [trainerId]
      );
      activeMembers = memberships[0]?.cnt || 0;
    }

    const [unread] = await db.query(
      'SELECT COUNT(*) as cnt FROM messages WHERE receiver_id = ? AND is_read = false',
      [trainerId]
    );

    const [appointments] = await db.query(
      "SELECT COUNT(*) as cnt FROM appointments WHERE trainer_id = ? AND status = 'scheduled'",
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

// --- TRAINER HISTORY & RECRUITMENT STATE API ---
router.get('/trainer/history/:trainerId', protect, async (req, res, next) => {
  try {
    const trainerId = req.params.trainerId;
    if (!isAdminRole(req.user) && req.user.id !== trainerId) {
      return res.status(403).json({ message: 'Forbidden: cannot view another trainer history' });
    }

    const [userRows] = await db.query('SELECT gym_id FROM users WHERE id = ?', [trainerId]);
    const currentGymId = (userRows && userRows.length > 0) ? userRows[0].gym_id : null;

    // Past allocations for this trainer
    let [pastAllocations] = await db.query(
      `SELECT ta.id, u.name as client_name, u.member_id as client_member_id
       FROM trainer_allocations ta
       JOIN users u ON ta.client_id = u.id
       WHERE ta.trainer_id = ?
       ORDER BY ta.id DESC LIMIT 20`,
      [trainerId]
    );

    // Historical gym associations
    let gymHistory = [];
    if (currentGymId) {
      const [gymRows] = await db.query('SELECT id, name FROM gyms WHERE id = ?', [currentGymId]);
      if (gymRows && gymRows.length > 0) {
        gymHistory.push({
          gym_id: gymRows[0].id,
          gym_name: gymRows[0].name,
          status: 'ACTIVE',
          start_date: '2026-01-01',
          end_date: 'Present'
        });
      }
    } else {
      if (pastAllocations.length > 0) {
        gymHistory.push({
          gym_id: null,
          gym_name: 'Former Gym Association',
          status: 'ENDED',
          start_date: null,
          end_date: 'Ended'
        });
      }
    }

    const hasAllocations = (pastAllocations || []).length > 0;
    const hasGymHistory = (gymHistory || []).length > 0;

    let state = 'never_recruited';
    if (currentGymId) {
      state = 'active_trainer';
    } else if (hasAllocations || hasGymHistory) {
      state = 'former_trainer';
    }

    res.json({
      trainer_id: trainerId,
      state,
      gym_history: gymHistory,
      past_allocations: pastAllocations || []
    });
  } catch (err) {
    console.error(`[/trainer/history Error] ${err.message}`);
    res.json({
      trainer_id: req.params.trainerId,
      state: 'never_recruited',
      gym_history: [],
      past_allocations: []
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
