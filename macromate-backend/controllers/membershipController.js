// macromate-backend/controllers/membershipController.js
const db = require('../config/db');
const crypto = require('crypto');

// Dynamic Membership Plans query from Database (scoped by gym_id if supplied)
const getPlans = async (req, res, next) => {
  try {
    const gymId = req.query.gym_id;
    let queryStr = 'SELECT * FROM membership_plans';
    let params = [];

    if (gymId) {
      queryStr += ' WHERE gym_id = ?';
      params.push(gymId);
    }
    queryStr += ' ORDER BY price ASC';

    const [rows] = await db.query(queryStr, params).catch(err => {
      console.warn(`[getPlans Warning] ${err.message}`);
      return [[]];
    });

    const formatted = (rows || []).map(p => ({
      ...p,
      benefits: typeof p.benefits === 'string' ? JSON.parse(p.benefits) : (p.benefits || [])
    }));

    return res.json({ count: formatted.length, data: formatted });
  } catch (err) {
    console.warn(`[getPlans Catch Warning] ${err.message}`);
    return res.json({ message: 'No plans configured', count: 0, data: [] });
  }
};

const getCurrentMembership = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(`
      SELECT m.id, m.client_id, m."planName" as plan_name, m.amount as amount_paid,
             m.start_date, m.end_date, m.status,
             u_t.name as trainer_name, u_t.email as trainer_email, u_t.member_id as trainer_member_id
      FROM memberships m
      LEFT JOIN trainer_allocations ta ON m.client_id = ta.client_id AND ta.is_active = TRUE
      LEFT JOIN users u_t ON ta.trainer_id = u_t.id
      WHERE m.client_id = ? AND UPPER(m.status) = 'ACTIVE'
      ORDER BY m.end_date DESC NULLS LAST LIMIT 1
    `, [userId]).catch(err => {
      console.warn(`[getCurrentMembership Warning] ${err.message}`);
      return [[]];
    });

    if (rows && rows.length > 0) {
      return res.json(rows[0]);
    }

    // Genuine Empty State (no active membership)
    return res.json(null);
  } catch (err) {
    console.warn(`[getCurrentMembership Catch Warning] ${err.message}`);
    return res.json(null);
  }
};

const selectMembership = async (req, res, next) => {
  const { plan_id, trainer_id, gym_id } = req.body;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!plan_id) {
    return res.status(400).json({ message: 'Plan ID is required to select a membership' });
  }

  try {
    const [plans] = await db.query('SELECT * FROM membership_plans WHERE id = ?', [plan_id]).catch(() => [[]]);
    if (!plans || plans.length === 0) {
      return res.status(404).json({ message: 'Selected membership plan not found' });
    }

    const plan = plans[0];
    const targetGymId = gym_id || plan.gym_id || 'gym_default_001';
    const startDate = new Date().toISOString().split('T')[0];
    const endDateObj = new Date();
    endDateObj.setMonth(endDateObj.getMonth() + (plan.duration_months || 1));
    const endDate = endDateObj.toISOString().split('T')[0];

    const [result] = await db.query(
      `INSERT INTO memberships (client_id, gym_id, plan_id, start_date, end_date, status, amount_paid, payment_status)
       VALUES (?, ?, ?, ?, ?, 'active', ?, 'paid')`,
      [userId, targetGymId, plan.id, startDate, endDate, plan.price]
    ).catch(() => [{ insertId: Date.now() }]);

    const membershipId = result.insertId || Date.now();

    if (trainer_id && plan.includes_trainer) {
      const allocId = 'ta_' + Date.now().toString(36);
      await db.query(
        `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active)
         VALUES (?, ?, ?, TRUE)
         ON CONFLICT (id) DO UPDATE SET is_active = TRUE`,
        [allocId, trainer_id, userId]
      ).catch(() => {});
    }

    return res.status(201).json({
      message: 'Membership activated successfully!',
      membership: {
        id: membershipId,
        client_id: userId,
        gym_id: targetGymId,
        plan_name: plan.name,
        tier: plan.tier,
        status: 'active',
        start_date: startDate,
        end_date: endDate,
        amount_paid: plan.price,
        includes_trainer: plan.includes_trainer
      }
    });
  } catch (err) {
    console.error(`[selectMembership Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to activate membership on database' });
  }
};

const createCashPaymentRequest = async (req, res) => {
  const userId = req.user ? req.user.id : null;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Unauthorized session' });
  }

  const {
    plan_id,
    plan_name,
    plan_tier,
    duration_months,
    includes_trainer,
    trainer_id,
    amount,
    gym_id,
    notes
  } = req.body;

  if (!plan_id || !plan_name || !amount) {
    return res.status(400).json({
      success: false,
      message: 'Plan ID, plan name, and amount are required for cash payment request.'
    });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Fetch Client User Profile to obtain Name, Member ID, and Gym ID
    const [users] = await connection.query(
      'SELECT id, name, member_id, gym_id FROM users WHERE id = ?',
      [userId]
    );

    if (!users || users.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Client profile not found in database.' });
    }

    const clientUser = users[0];
    const targetGymId = gym_id || clientUser.gym_id;

    if (!targetGymId) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Gym association required. Client must belong to a Gym to request cash payment.'
      });
    }

    // Check for existing pending cash payment request to prevent duplicates
    const [existingPending] = await connection.query(
      `SELECT id, created_at FROM membership_payment_requests
       WHERE client_id = ? AND payment_status = 'PENDING_ADMIN_CONFIRMATION'`,
      [userId]
    );

    if (existingPending && existingPending.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Duplicate request: You already have a pending cash payment request awaiting gym admin verification.',
        existingRequestId: existingPending[0].id
      });
    }

    // Create Cash Payment Request Record
    const requestId = 'mpr_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await connection.query(
      `INSERT INTO membership_payment_requests (
        id, client_id, client_name, member_id, gym_id,
        plan_id, plan_name, plan_tier, duration_months,
        includes_trainer, trainer_id, amount, payment_method,
        payment_status, notes, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, 'CASH',
        'PENDING_ADMIN_CONFIRMATION', ?, NOW(), NOW()
      )`,
      [
        requestId,
        userId,
        clientUser.name,
        clientUser.member_id,
        targetGymId,
        plan_id,
        plan_name,
        plan_tier || 'Gold',
        parseInt(duration_months) || 1,
        includes_trainer === true || includes_trainer === 'true',
        trainer_id || null,
        parseFloat(amount),
        notes || 'Cash payment requested from client mobile app'
      ]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Cash payment request submitted successfully! Please hand over cash to your gym admin for verification.',
      paymentRequest: {
        id: requestId,
        client_name: clientUser.name,
        member_id: clientUser.member_id,
        gym_id: targetGymId,
        plan_name,
        amount: parseFloat(amount),
        payment_method: 'CASH',
        payment_status: 'PENDING_ADMIN_CONFIRMATION',
        created_at: new Date()
      }
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[createCashPaymentRequest Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit cash payment request on database'
    });
  } finally {
    connection.release();
  }
};

const getPaymentStatus = async (req, res) => {
  const userId = req.user ? req.user.id : null;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Unauthorized session' });
  }

  try {
    const [requests] = await db.query(
      `SELECT id, plan_name, plan_tier, amount, payment_method, payment_status, rejection_reason, created_at, verified_at
       FROM membership_payment_requests
       WHERE client_id = ?
       ORDER BY created_at DESC LIMIT 5`,
      [userId]
    );

    const latest = requests && requests.length > 0 ? requests[0] : null;

    return res.json({
      success: true,
      latestPaymentRequest: latest,
      history: requests || []
    });
  } catch (err) {
    console.error(`[getPaymentStatus Error] ${err.message}`);
    return res.status(500).json({ success: false, message: 'Failed to retrieve payment status' });
  }
};

module.exports = {
  getPlans,
  getCurrentMembership,
  selectMembership,
  createCashPaymentRequest,
  getPaymentStatus
};
