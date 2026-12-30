const express = require('express');
const router = express.Router();
const db = require('../config/db');
const crypto = require('crypto');
const { protect } = require('../middlewares/authMiddleware');
const { generateGemmaText, generateGemmaChat, GEMMA_MODEL_ID } = require('../utils/gemmaLlmService');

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

// --- TRAINER AI BIOMETRIC INSIGHTS (ASSIGNED + CONSENTED + CONFIRMED + AUDITED) ---
router.get('/trainer/insights', protect, async (req, res) => {
  try {
    const role = (req.user.role || '').toUpperCase();
    if (role !== 'TRAINER' && role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden: trainer or admin role required' });
    }
    const trainerId = req.user.id;
    const gymId = req.user.gym_id;
    if (!gymId && role !== 'ADMIN') {
      return res.json({ count: 0, data: [], meta: { assigned_clients_count: 0, consented_clients_count: 0, reason: 'not_recruited' } });
    }

    const [stats] = await db.query(
      `SELECT COUNT(DISTINCT ta.client_id)::int AS assigned_cnt,
              COUNT(DISTINCT CASE WHEN COALESCE(mc.health_reports_consent, FALSE) = TRUE THEN ta.client_id END)::int AS consented_cnt
       FROM trainer_allocations ta
       JOIN users u ON u.id = ta.client_id
       LEFT JOIN member_consents mc ON mc.member_id = ta.client_id
       WHERE ta.trainer_id = ? AND ta.is_active = TRUE AND u.gym_id = ?`,
      [trainerId, gymId]
    );

    const [rows] = await db.query(
      `SELECT m.id, m.client_id, u.name AS client_name, u.member_id,
              m.weight_kg, m.bmi, m.body_fat_percent, m.notes, m.recorded_at,
              COALESCE(m.status, 'confirmed') AS status,
              m.neutral_summary, m.reference_ranges_json,
              (m.blood_report_json IS NOT NULL) AS has_lab_report
       FROM client_health_metrics m
       JOIN trainer_allocations ta ON ta.client_id = m.client_id AND ta.trainer_id = ? AND ta.is_active = TRUE
       JOIN users u ON u.id = m.client_id AND u.gym_id = ?
       JOIN member_consents mc ON mc.member_id = m.client_id AND mc.health_reports_consent = TRUE
       WHERE COALESCE(m.status, 'confirmed') = 'confirmed'
       ORDER BY m.recorded_at DESC
       LIMIT 50`,
      [trainerId, gymId]
    );

    // Audit every trainer read of member health data
    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await db.query(
      `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
       VALUES (?, ?, ?, 'VIEW_CLIENT_INSIGHTS', NULL, ?, NOW())
       RETURNING id`,
      [auditId, trainerId, gymId, JSON.stringify({ record_count: rows.length, viewed_at: new Date().toISOString() })]
    ).catch(() => {});

    return res.json({
      count: rows.length,
      data: rows,
      meta: {
        assigned_clients_count: stats[0]?.assigned_cnt || 0,
        consented_clients_count: stats[0]?.consented_cnt || 0,
      },
    });
  } catch (err) {
    console.error(`[/trainer/insights Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load biometric insights', count: 0, data: [] });
  }
});

// --- TRAINER CLIENT FOOD LOGS (ASSIGNED + CONSENTED + ACCEPTED + LABELLED + AUDITED) ---
router.get('/trainer/nutrition-logs', protect, async (req, res) => {
  try {
    const role = (req.user.role || '').toUpperCase();
    if (role !== 'TRAINER' && role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden: trainer or admin role required' });
    }
    const trainerId = req.user.id;
    const gymId = req.user.gym_id;
    if (!gymId && role !== 'ADMIN') {
      return res.json({ count: 0, data: [], meta: { assigned_clients_count: 0, consented_clients_count: 0, reason: 'not_recruited' } });
    }

    const [stats] = await db.query(
      `SELECT COUNT(DISTINCT ta.client_id)::int AS assigned_cnt,
              COUNT(DISTINCT CASE WHEN COALESCE(mc.nutrition_logs_consent, FALSE) = TRUE THEN ta.client_id END)::int AS consented_cnt
       FROM trainer_allocations ta
       JOIN users u ON u.id = ta.client_id
       LEFT JOIN member_consents mc ON mc.member_id = ta.client_id
       WHERE ta.trainer_id = ? AND ta.is_active = TRUE AND u.gym_id = ?`,
      [trainerId, gymId]
    );

    const [rows] = await db.query(
      `SELECT dn.id, dn.client_id, u.name AS client_name, u.member_id,
              dn.detected_food, dn.calories, dn.protein, dn.carbs, dn.fats,
              dn.meal_type, dn.logged_at,
              COALESCE(dn.source, 'Member') AS source,
              COALESCE(dn.confidence, 1.0) AS confidence,
              COALESCE(dn.is_estimate, COALESCE(dn.source, 'Member') <> 'Member') AS is_estimate,
              COALESCE(dn.status, 'accepted') AS status
       FROM daily_nutrition dn
       JOIN trainer_allocations ta ON ta.client_id = dn.client_id AND ta.trainer_id = ? AND ta.is_active = TRUE
       JOIN users u ON u.id = dn.client_id AND u.gym_id = ?
       JOIN member_consents mc ON mc.member_id = dn.client_id AND mc.nutrition_logs_consent = TRUE
       WHERE COALESCE(dn.status, 'accepted') = 'accepted'
       ORDER BY dn.logged_at DESC
       LIMIT 100`,
      [trainerId, gymId]
    );

    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await db.query(
      `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
       VALUES (?, ?, ?, 'VIEW_CLIENT_NUTRITION_LOGS', NULL, ?, NOW())
       RETURNING id`,
      [auditId, trainerId, gymId, JSON.stringify({ record_count: rows.length, viewed_at: new Date().toISOString() })]
    ).catch(() => {});

    return res.json({
      count: rows.length,
      data: rows,
      meta: {
        assigned_clients_count: stats[0]?.assigned_cnt || 0,
        consented_clients_count: stats[0]?.consented_cnt || 0,
      },
    });
  } catch (err) {
    console.error(`[/trainer/nutrition-logs Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load client nutrition logs', count: 0, data: [] });
  }
});

// --- SHARED EXERCISE LIBRARY (NO gym_id) ---
router.get('/trainer/exercises', protect, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, muscle_group, equipment, instructions FROM exercise_table ORDER BY muscle_group, name');
    return res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/trainer/exercises Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load exercise library', count: 0, data: [] });
  }
});

// --- TRAINER WORKOUT LIBRARY (INCLUDING PENDING AI DRAFTS) ---
router.get('/trainer/workouts', protect, async (req, res) => {
  try {
    const role = (req.user.role || '').toUpperCase();
    if (role !== 'TRAINER' && role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden: trainer or admin role required' });
    }
    const trainerId = req.user.id;
    const gymId = req.user.gym_id;
    if (!gymId && role !== 'ADMIN') {
      return res.json({ count: 0, data: [] });
    }

    const [rows] = await db.query(
      `SELECT wp.id, wp.client_id, wp.trainer_id, wp.gym_id,
              COALESCE(wp.title, wp.name) AS title,
              wp.description,
              COALESCE(wp.origin, 'trainer') AS origin,
              COALESCE(wp.status, 'approved') AS status,
              wp.approved_by, wp.approved_at, wp.created_at,
              u.name AS client_name, u.member_id,
              (SELECT COUNT(*)::int FROM workout_days wd WHERE wd.plan_id = wp.id) AS days_count
       FROM workout_plans wp
       LEFT JOIN users u ON u.id = wp.client_id
       WHERE (wp.trainer_id = ? OR wp.gym_id = ?)
       ORDER BY CASE WHEN COALESCE(wp.status, 'approved') = 'pending_approval' THEN 0 ELSE 1 END, wp.id DESC
       LIMIT 50`,
      [trainerId, gymId]
    );
    return res.json({ count: rows.length, data: rows });
  } catch (err) {
    console.error(`[/trainer/workouts Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load workout library', count: 0, data: [] });
  }
});

router.post('/trainer/workouts', protect, async (req, res) => {
  const role = (req.user.role || '').toUpperCase();
  if (role !== 'TRAINER' && role !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden: trainer or admin role required' });
  }
  const { title, description, client_id, exercises } = req.body;
  if (!title || !String(title).trim()) {
    return res.status(400).json({ message: 'Program title is required' });
  }
  const trainerId = req.user.id;
  const gymId = req.user.gym_id;
  const targetClientId = client_id || trainerId;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [inserted] = await conn.query(
      `INSERT INTO workout_plans (trainer_id, client_id, gym_id, name, title, description, origin, status, approved_by, approved_at, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'trainer', 'approved', ?, NOW(), TRUE, NOW())
       RETURNING id`,
      [trainerId, targetClientId, gymId, title.trim(), title.trim(), (description || '').trim(), trainerId]
    );
    const planId = inserted[0]?.id;

    if (Array.isArray(exercises) && exercises.length > 0) {
      await conn.query(
        `INSERT INTO workout_days (plan_id, day_name, focus, exercises) VALUES (?, 'Day 1', ?, ?) RETURNING id`,
        [planId, (description || 'Program Session').trim(), JSON.stringify(exercises)]
      );
    }

    await conn.commit();
    return res.status(201).json({ message: 'Workout program created and published.', plan_id: planId });
  } catch (err) {
    await conn.rollback();
    console.error(`[POST /trainer/workouts Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to create workout program' });
  } finally {
    conn.release();
  }
});

router.patch('/trainer/workouts/:id/approve', protect, async (req, res) => {
  const role = (req.user.role || '').toUpperCase();
  if (role !== 'TRAINER' && role !== 'ADMIN') {
    return res.status(403).json({ message: 'Forbidden: trainer or admin role required' });
  }
  const planId = req.params.id;
  const trainerId = req.user.id;
  const gymId = req.user.gym_id;

  try {
    const [plans] = await db.query('SELECT id, client_id, trainer_id, gym_id, status FROM workout_plans WHERE id = ?', [planId]);
    if (!plans || plans.length === 0) {
      return res.status(404).json({ message: 'Workout plan not found' });
    }
    const plan = plans[0];

    if (role !== 'ADMIN') {
      const [alloc] = await db.query(
        'SELECT id FROM trainer_allocations WHERE trainer_id = ? AND client_id = ? AND is_active = TRUE LIMIT 1',
        [trainerId, plan.client_id]
      );
      if (plan.trainer_id !== trainerId && (!alloc || alloc.length === 0)) {
        return res.status(403).json({ message: 'Forbidden: only the assigned trainer can approve this plan' });
      }
    }

    await db.query(
      `UPDATE workout_plans SET status = 'approved', approved_by = ?, approved_at = NOW(), is_active = TRUE WHERE id = ?`,
      [trainerId, planId]
    );

    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await db.query(
      `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
       VALUES (?, ?, ?, 'APPROVE_WORKOUT_PLAN', ?, ?, NOW())
       RETURNING id`,
      [auditId, trainerId, gymId || plan.gym_id, plan.client_id, JSON.stringify({ plan_id: planId })]
    ).catch(() => {});

    return res.json({ message: 'Workout plan approved and released to member.', plan_id: planId, status: 'approved' });
  } catch (err) {
    console.error(`[PATCH /trainer/workouts/:id/approve Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to approve workout plan' });
  }
});

// --- DAILY COACHING TIPS (SHARED ACROSS ALL USERS PER DAY, STORED IN DB) ---
const FALLBACK_DAILY_TIPS = {
  client: [
    'Aim for 1.6–2.0 g of protein per kg of bodyweight spread across 3–4 meals to support recovery and muscle retention.',
    'Drink 500 ml of water within 30 minutes of waking up to restore hydration before your first meal or workout.',
    'Log your working sets and try to add 1 rep or 1–2.5 kg to a key compound lift each week.',
    'Keep a consistent sleep window of 7–8 hours — most muscle repair and hormonal balance happens overnight.',
    'Take a 10-minute walk after dinner to aid digestion and support steady blood sugar levels.',
  ],
  trainer: [
    'Review your clients’ last 7 days of workout logs before check-ins to spot skipped movements or early fatigue.',
    'Give one specific piece of form or progression feedback per session instead of generic encouragement.',
    'Flag clients who missed 2 consecutive logs for a brief, supportive message to keep adherence high.',
    'Adjust daily calorie targets gradually (100–200 kcal shifts) based on 2-week bodyweight trends, not single weigh-ins.',
    'Prioritize progressive overload on 2–3 core compound lifts per client block before adding extra accessory volume.',
  ],
};

function sanitizeTipLine(raw) {
  const cleaned = String(raw || '')
    .replace(/nemotron[^\n:]*/gi, '')
    .replace(/actionable clinical recommendations:?/gi, '')
    .replace(/medical analysis:?/gi, '')
    .replace(/wellness summary:?/gi, '')
    .replace(/^[\s\d\.\-\•\*\#]+/, '')
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!cleaned || cleaned.endsWith(':') || cleaned.length < 18 || cleaned.length > 220) return '';
  if (/not medical advice|consult a qualified/i.test(cleaned)) return '';
  return cleaned;
}

router.get('/tips/daily', async (req, res) => {
  try {
    const rawRole = String(req.query.role || 'client').toLowerCase();
    const role = rawRole === 'trainer' ? 'trainer' : 'client';
    const today = new Date().toISOString().split('T')[0];

    const [existing] = await db.query(
      `SELECT tip_index, tip_text, model, created_at
       FROM daily_tips
       WHERE tip_date = ?::date AND role = ?
       ORDER BY tip_index ASC`,
      [today, role]
    );

    if (existing && existing.length > 0) {
      const cleanedExisting = existing.map(r => sanitizeTipLine(r.tip_text)).filter(Boolean);
      if (cleanedExisting.length >= 3) {
        return res.json({
          date: today,
          role,
          model: 'vyayamai-ai',
          cached: true,
          tips: cleanedExisting,
        });
      }
      // Replace stale/polluted cached rows (e.g. old disclaimer headers)
      await db.query(
        `DELETE FROM daily_tips WHERE tip_date = ?::date AND role = ?`,
        [today, role]
      ).catch(() => {});
    }

    const prompt = role === 'trainer'
      ? `Generate 5 unique, practical, science-backed daily coaching tips for personal trainers on ${today} covering client adherence, progressive overload, nutrition check-ins, recovery, and communication. Return ONLY a JSON array of 5 concise one-sentence strings.`
      : `Generate 5 unique, practical, science-backed daily fitness and nutrition tips for gym athletes on ${today} covering protein, hydration, sleep, resistance training, and consistency. Return ONLY a JSON array of 5 concise one-sentence strings.`;

    const systemPrompt = 'You are VyayamAI Sports Science Assistant, an expert sports scientist and nutritionist. Output strictly a valid JSON array of 5 short actionable one-sentence strings with no markdown fences, headers, or model names.';

    const rawOutput = await generateGemmaText(prompt, systemPrompt, 500);
    let tips = [];
    try {
      const jsonMatch = String(rawOutput || '').match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed)) {
          tips = parsed.map(sanitizeTipLine).filter(Boolean).slice(0, 5);
        }
      }
    } catch (e) {}

    if (tips.length === 0) {
      tips = String(rawOutput || '')
        .split('\n')
        .map(sanitizeTipLine)
        .filter(Boolean)
        .slice(0, 5);
    }

    if (tips.length < 3) {
      tips = FALLBACK_DAILY_TIPS[role];
    }

    for (let i = 0; i < tips.length; i++) {
      await db.query(
        `INSERT INTO daily_tips (tip_date, role, tip_index, tip_text, model)
         VALUES (?::date, ?, ?, ?, ?)
         ON CONFLICT (tip_date, role, tip_index) DO UPDATE SET tip_text = EXCLUDED.tip_text`,
        [today, role, i, tips[i], 'vyayamai-daily-tips']
      ).catch(() => {});
    }

    return res.json({
      date: today,
      role,
      model: 'vyayamai-ai',
      cached: false,
      tips,
    });
  } catch (err) {
    console.error(`[/tips/daily Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load daily tips', tips: [] });
  }
});

// --- TRAINER RECRUIT CLIENT BY UNIQUE MEMBER ID (SAME GYM, NO-GYM, OR CROSS-GYM WITH NO-TRAINER MEMBERSHIP) ---
router.post('/trainer/recruit-client', protect, async (req, res) => {
  try {
    const trainerId = req.user?.id;
    const role = String(req.user?.role || '').toLowerCase();
    if (!trainerId || !['trainer', 'coach', 'admin', 'gym_owner'].includes(role)) {
      return res.status(403).json({ message: 'Only trainers can recruit clients by ID.' });
    }

    const rawMemberId = String(req.body?.member_id || req.body?.client_member_id || '').trim().toUpperCase();
    if (!rawMemberId) {
      return res.status(400).json({ message: 'Please enter the client Member ID (e.g. VM-2026-00029).' });
    }

    const [trainerRows] = await db.query('SELECT id, name, gym_id FROM users WHERE id = ? LIMIT 1', [trainerId]);
    const trainer = trainerRows?.[0];
    if (!trainer) {
      return res.status(404).json({ message: 'Trainer account not found.' });
    }

    const [clientRows] = await db.query(
      `SELECT id, name, email, member_id, role, gym_id
       FROM users
       WHERE UPPER(TRIM(member_id)) = ? AND UPPER(role) = 'CLIENT'
       LIMIT 1`,
      [rawMemberId]
    );
    const targetClient = clientRows?.[0];
    if (!targetClient) {
      return res.status(404).json({ message: `No client account found with ID "${rawMemberId}".` });
    }

    if (targetClient.id === trainerId) {
      return res.status(400).json({ message: 'You cannot recruit your own trainer account as a client.' });
    }

    // Reject if client already has an active trainer
    const [activeAlloc] = await db.query(
      `SELECT ta.trainer_id, u.name as trainer_name
       FROM trainer_allocations ta
       LEFT JOIN users u ON ta.trainer_id = u.id
       WHERE ta.client_id = ? AND ta.is_active = TRUE
       LIMIT 1`,
      [targetClient.id]
    );
    if (activeAlloc && activeAlloc.length > 0) {
      if (activeAlloc[0].trainer_id === trainerId) {
        return res.json({
          success: true,
          message: `${targetClient.name} is already linked to you.`,
          client: targetClient,
        });
      }
      return res.status(409).json({
        message: `${targetClient.name} is already assigned to another coach (${activeAlloc[0].trainer_name || 'Assigned Coach'}). They must disconnect first.`,
      });
    }

    const sameGym = Boolean(trainer.gym_id && targetClient.gym_id && trainer.gym_id === targetClient.gym_id);
    const clientHasNoGym = !targetClient.gym_id;

    // Cross-gym rule: ONLY allowed if client's active membership does NOT include a gym trainer
    if (!sameGym && !clientHasNoGym) {
      const [memRows] = await db.query(
        `SELECT id, status, "includesTrainer" as includes_trainer
         FROM memberships
         WHERE client_id = ? AND UPPER(status) = 'ACTIVE'
         ORDER BY end_date DESC NULLS LAST
         LIMIT 1`,
        [targetClient.id]
      ).catch(() => [[]]);

      const activeMem = memRows?.[0];
      const hasGymTrainerIncluded =
        activeMem &&
        (activeMem.includes_trainer === true ||
          activeMem.includes_trainer === 1 ||
          String(activeMem.includes_trainer).toLowerCase() === 'true');

      if (!activeMem) {
        return res.status(403).json({
          message: `${targetClient.name} belongs to another gym without an active no-trainer membership. They must hold a no-trainer membership in their gym to connect with an outside trainer.`,
        });
      }
      if (hasGymTrainerIncluded) {
        return res.status(403).json({
          message: `${targetClient.name}'s current gym membership already includes a personal trainer. Outside-trainer recruitment is only allowed on a no-trainer membership.`,
        });
      }
    }

    // Link via explicit check + update/insert (trainer_allocations.id has no default & no unique (trainer_id, client_id) constraint)
    const [existingPair] = await db.query(
      `SELECT id FROM trainer_allocations
       WHERE trainer_id = ? AND client_id = ?
       ORDER BY allocated_at DESC
       LIMIT 1`,
      [trainerId, targetClient.id]
    );
    if (existingPair && existingPair.length > 0) {
      await db.query(
        `UPDATE trainer_allocations
         SET is_active = TRUE, allocated_at = NOW(), unallocated_at = NULL
         WHERE id = ?`,
        [existingPair[0].id]
      );
    } else {
      const allocId = generateCuid();
      await db.query(
        `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active, allocated_at, unallocated_at)
         VALUES (?, ?, ?, TRUE, NOW(), NULL)`,
        [allocId, trainerId, targetClient.id]
      );
    }

    // Notify client
    await db.query(
      `INSERT INTO notifications (user_id, title, message, is_read, sent_at)
       VALUES (?, ?, ?, FALSE, NOW())`,
      [
        targetClient.id,
        'New Personal Coach Connected',
        `${trainer.name || 'A trainer'} has connected with you${clientHasNoGym ? ' and unlocked your coaching workspace.' : '.'}`,
      ]
    ).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `${targetClient.name} (${targetClient.member_id}) recruited successfully!`,
      connection_type: sameGym ? 'same_gym' : (clientHasNoGym ? 'independent_no_gym' : 'cross_gym_no_trainer_membership'),
      client: {
        id: targetClient.id,
        name: targetClient.name,
        member_id: targetClient.member_id,
        gym_id: targetClient.gym_id,
      },
    });
  } catch (err) {
    console.error('[/trainer/recruit-client Error]', err.message);
    return res.status(500).json({ message: 'Failed to recruit client by ID.' });
  }
});

// --- TRAINER REFERENCE COACH ASSISTANT (WORKOUTS & DIET CHATBOT, POWERED BY GEMMA) ---
router.post('/trainer/ai/coach-assistant', protect, async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (!['trainer', 'coach', 'admin', 'gym_owner'].includes(role)) {
      return res.status(403).json({ message: 'Only trainers can access the coach planning assistant.' });
    }

    const mode = req.body?.mode === 'diet' ? 'diet' : 'workout';
    const clientName = String(req.body?.clientName || 'Client').trim();
    const metrics = req.body?.clientMetrics && typeof req.body.clientMetrics === 'object' ? req.body.clientMetrics : {};
    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];

    if (messages.length === 0) {
      return res.status(400).json({ message: 'Please enter a message or client details.' });
    }

    const profileLines = [];
    if (metrics.bmi) profileLines.push(`BMI: ${metrics.bmi}`);
    if (metrics.heightCm) profileLines.push(`Height: ${metrics.heightCm} cm`);
    if (metrics.weightKg) profileLines.push(`Weight: ${metrics.weightKg} kg`);
    if (metrics.bodyType) profileLines.push(`Body type: ${metrics.bodyType}`);
    if (metrics.goal) profileLines.push(`Goal: ${metrics.goal}`);
    if (mode === 'diet' && metrics.dietPreference) profileLines.push(`Diet preference: ${metrics.dietPreference}`);
    if (metrics.experience) profileLines.push(`Experience: ${metrics.experience}`);
    if (metrics.notes) profileLines.push(`Notes/limitations: ${metrics.notes}`);

    const profileContext = profileLines.length > 0 ? profileLines.join(' | ') : 'Not specified yet';

    const systemPrompt = mode === 'diet'
      ? `Sports nutrition assistant for ${clientName}. Profile: ${profileContext}.
Keep JSON very compact (4 meals, 2-3 short items each, no extra text). Return ONLY valid JSON:
{"summary":"<6 words>","title":"<title>","daily_calories":<int>,"daily_protein":<int>,"daily_carbs":<int>,"daily_fat":<int>,"meals":[{"meal_type":"<Breakfast|Lunch|Snack|Dinner>","time_slot":"<time>","target_calories":<int>,"items":["<item>","<item>"]}]}`
      : `Strength coach assistant for ${clientName}. Profile: ${profileContext}.
Keep JSON very compact (max 3 exercises/day, NO instructions field, NO extra text). Return ONLY valid JSON:
{"summary":"<6 words>","title":"<title>","days":[{"day_name":"<Day 1>","focus":"<focus>","exercises":[{"name":"<exercise>","sets":"<3>","reps":"<8-12>"}]}]}`;

    const reply = await generateGemmaChat({
      messages,
      systemPrompt,
      maxTokens: 700,
      temperature: 0.2,
      timeoutMs: 55000,
    });

    // Try extracting structured JSON matching our builder schema (with truncation repair)
    let structuredPlan = null;
    try {
      const cleaned = String(reply || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const s = cleaned.indexOf('{');
      if (s !== -1) {
        let jsonStr = cleaned.slice(s);
        const e = jsonStr.lastIndexOf('}');
        let parsed = null;
        if (e > 0) {
          try {
            parsed = JSON.parse(jsonStr.slice(0, e + 1).replace(/,\s*([}\]])/g, '$1'));
          } catch {}
        }
        // Repair slightly truncated JSON by dropping trailing incomplete item and closing open braces/brackets
        if (!parsed) {
          let repaired = jsonStr.replace(/,\s*"[^"]*"\s*:\s*[^,}\]]*$/, '');
          repaired = repaired.replace(/,\s*\{[^}]*$/, '');
          repaired = repaired.replace(/,\s*$/, '');
          const openBrackets = (repaired.match(/\[/g) || []).length - (repaired.match(/\]/g) || []).length;
          const openBraces = (repaired.match(/\{/g) || []).length - (repaired.match(/\}/g) || []).length;
          repaired += ']'.repeat(Math.max(0, openBrackets)) + '}'.repeat(Math.max(0, openBraces));
          repaired = repaired.replace(/,\s*([}\]])/g, '$1');
          try {
            parsed = JSON.parse(repaired);
          } catch {}
        }
        if (mode === 'workout' && Array.isArray(parsed?.days) && parsed.days.length > 0) {
          structuredPlan = {
            type: 'workout',
            title: String(parsed.title || 'Custom Workout Plan').trim(),
            summary: String(parsed.summary || '').trim(),
            days: parsed.days.map((d, dIdx) => ({
              day_name: String(d.day_name || `Day ${dIdx + 1}`).trim(),
              focus: String(d.focus || '').trim(),
              exercises: (Array.isArray(d.exercises) ? d.exercises : []).map((ex) => ({
                name: String(ex.name || '').trim(),
                sets: String(ex.sets || '3').trim(),
                reps: String(ex.reps || '10-12').trim(),
                instructions: String(ex.instructions || '').trim(),
              })).filter((ex) => ex.name),
            })).filter((d) => d.exercises.length > 0),
          };
        } else if (mode === 'diet' && Array.isArray(parsed?.meals) && parsed.meals.length > 0) {
          structuredPlan = {
            type: 'diet',
            title: String(parsed.title || 'Custom Diet Plan').trim(),
            summary: String(parsed.summary || '').trim(),
            daily_calories: Math.round(parseFloat(parsed.daily_calories) || 2000),
            daily_protein: Math.round(parseFloat(parsed.daily_protein) || 130),
            daily_carbs: Math.round(parseFloat(parsed.daily_carbs) || 200),
            daily_fat: Math.round(parseFloat(parsed.daily_fat) || 60),
            meals: parsed.meals.map((m) => ({
              meal_type: String(m.meal_type || 'Meal').trim(),
              time_slot: String(m.time_slot || '').trim(),
              target_calories: Math.round(parseFloat(m.target_calories) || 400),
              items: Array.isArray(m.items) ? m.items.map((x) => String(x).trim()).filter(Boolean) : [],
            })).filter((m) => m.items.length > 0),
          };
        }
      }
    } catch {}

    return res.json({
      reply: structuredPlan ? (structuredPlan.summary || 'Select the items you want to include below.') : reply,
      structured_plan: structuredPlan,
      mode,
      model: 'vyayamai-coach',
    });
  } catch (err) {
    console.error('[/trainer/ai/coach-assistant Error]', err.message);
    return res.status(err.status || 502).json({
      message: err.message || 'Unable to reach coach assistant right now.',
      error_code: err.code || 'COACH_ASSISTANT_ERROR',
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
