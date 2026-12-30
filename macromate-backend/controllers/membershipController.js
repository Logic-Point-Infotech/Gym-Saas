// macromate-backend/controllers/membershipController.js
const db = require('../config/db');
const crypto = require('crypto');

// Public Gym Directory for unrecruited clients (filtered by city/search, excludes internal test/isolation gyms)
const getAvailableGyms = async (req, res) => {
  try {
    const city = String(req.query.city || '').trim();
    const search = String(req.query.search || '').trim();

    const conditions = [
      `UPPER(COALESCE(g.status, 'ACTIVE')) = 'ACTIVE'`,
      `g.id NOT LIKE 'gym_test_%'`,
      `LOWER(g.name) NOT LIKE '%isolation%'`,
      `g.id <> 'gym_mumbai_001'`,
      `g.id <> 'gym_mumbai_01'`,
      `g.id <> 'gym_pune_02'`,
    ];
    const params = [];

    if (city && city.toLowerCase() !== 'all') {
      conditions.push(`(LOWER(COALESCE(g.city, '')) LIKE ? OR LOWER(COALESCE(g.address, '')) LIKE ?)`);
      const likeCity = `%${city.toLowerCase()}%`;
      params.push(likeCity, likeCity);
    }

    if (search) {
      conditions.push(`(LOWER(g.name) LIKE ? OR LOWER(COALESCE(g.city, '')) LIKE ? OR LOWER(COALESCE(g.address, '')) LIKE ?)`);
      const likeSearch = `%${search.toLowerCase()}%`;
      params.push(likeSearch, likeSearch, likeSearch);
    }

    const [rows] = await db.query(
      `SELECT g.id, g.name, g.city, g.state, g.address, g.phone, g.logo_url,
              (SELECT COUNT(*)::int FROM membership_plans mp WHERE mp.gym_id = g.id) AS plan_count
       FROM gyms g
       WHERE ${conditions.join(' AND ')}
       ORDER BY g.name ASC`,
      params
    );

    // Derive clean city list for filter chips
    const citySet = new Set();
    for (const g of rows || []) {
      const c = String(g.city || '').trim();
      if (c) citySet.add(c);
      else if (g.address) {
        const lower = String(g.address).toLowerCase();
        if (lower.includes('pune')) citySet.add('Pune');
        else if (lower.includes('mumbai')) citySet.add('Mumbai');
        else if (lower.includes('delhi')) citySet.add('Delhi');
        else if (lower.includes('bangalore') || lower.includes('bengaluru')) citySet.add('Bengaluru');
      }
    }

    return res.json({
      success: true,
      count: (rows || []).length,
      cities: Array.from(citySet).sort(),
      data: rows || [],
    });
  } catch (err) {
    console.error(`[getAvailableGyms Error] ${err.message}`);
    return res.status(500).json({ success: false, message: 'Failed to load available gyms.' });
  }
};

// Join a gym selected from the directory
const joinGym = async (req, res) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized session' });
    }
    const gymId = String(req.body?.gym_id || '').trim();
    if (!gymId) {
      return res.status(400).json({ success: false, message: 'Please select a gym to join.' });
    }

    const [gymRows] = await db.query(
      `SELECT id, name, city, state, address, logo_url, status FROM gyms WHERE id = ? LIMIT 1`,
      [gymId]
    );
    const gym = gymRows?.[0];
    if (!gym || String(gym.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      return res.status(404).json({ success: false, message: 'Selected gym is not available.' });
    }

    await db.query(`UPDATE users SET gym_id = ? WHERE id = ?`, [gym.id, userId]);

    await db.query(
      `INSERT INTO notifications (user_id, title, message, is_read, sent_at)
       VALUES (?, ?, ?, FALSE, NOW())`,
      [userId, 'Joined Gym', `You joined ${gym.name}. Select a membership plan to unlock full gym access.`]
    ).catch(() => {});

    return res.json({
      success: true,
      message: `Welcome to ${gym.name}! You can now view and select their membership plans.`,
      gym,
    });
  } catch (err) {
    console.error(`[joinGym Error] ${err.message}`);
    return res.status(500).json({ success: false, message: 'Failed to join gym.' });
  }
};

// Dynamic Membership Plans query from Database (strictly scoped by gym_id)
const getPlans = async (req, res, next) => {
  try {
    const gymId = String(req.query.gym_id || '').trim();
    if (!gymId) {
      return res.json({
        count: 0,
        data: [],
        message: 'Select a gym first to view its membership plans.',
      });
    }

    const [rows] = await db.query(
      'SELECT * FROM membership_plans WHERE gym_id = ? ORDER BY price ASC',
      [gymId]
    ).catch(err => {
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
             m.start_date, m.end_date, m.status, m.notes,
             u_t.id as trainer_id, u_t.name as trainer_name, u_t.email as trainer_email, u_t.member_id as trainer_member_id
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
      const row = rows[0];
      let notesObj = {};
      try {
        if (row.notes && row.notes.startsWith('{')) {
          notesObj = JSON.parse(row.notes);
        }
      } catch (e) {}

      const planNameStr = (row.plan_name || '').toLowerCase();
      const includesTrainer = notesObj.includes_trainer === true ||
                              planNameStr.includes('coaching') ||
                              planNameStr.includes('trainer') ||
                              planNameStr.includes('vip');

      return res.json({
        ...row,
        includes_trainer: includesTrainer,
        includesTrainer: includesTrainer
      });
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

    let plan = plans && plans.length > 0 ? plans[0] : null;
    let includesTrainer = false;
    let planName = 'VyayamAI Gym Membership';
    let planPrice = 2999;
    let durationMonths = 1;

    if (plan) {
      planName = plan.name || planName;
      planPrice = plan.price || planPrice;
      durationMonths = plan.duration_months || 1;
      includesTrainer = plan.includes_trainer === true || plan.includesTrainer === true;
    } else {
      // Fallback for default selection IDs
      const isCoaching = plan_id.includes('trainer');
      includesTrainer = isCoaching;
      planName = isCoaching ? 'Gold Pro Coaching Plan' : 'Gold Pro Plan';
      planPrice = isCoaching ? 4999 : 2999;
    }

    const [clientRows] = await db.query('SELECT gym_id FROM users WHERE id = ?', [userId]).catch(() => [[]]);
    const targetGymId = gym_id || (plan ? plan.gym_id : null) || (clientRows && clientRows[0]?.gym_id) || null;
    if (!targetGymId) {
      return res.status(400).json({
        message: 'You must be recruited by a gym before activating a membership plan.'
      });
    }
    const startDate = new Date().toISOString().split('T')[0];
    const endDateObj = new Date();
    endDateObj.setMonth(endDateObj.getMonth() + durationMonths);
    const endDate = endDateObj.toISOString().split('T')[0];

    const membershipId = 'mem_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const notesJson = JSON.stringify({ includes_trainer: includesTrainer, plan_id });

    await db.query(
      `INSERT INTO memberships (id, client_id, "planName", amount, start_date, end_date, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NOW(), NOW())`,
      [membershipId, userId, planName, planPrice, startDate, endDate, notesJson]
    );

    if (trainer_id && includesTrainer) {
      const allocId = 'ta_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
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
        plan_name: planName,
        status: 'active',
        start_date: startDate,
        end_date: endDate,
        amount_paid: planPrice,
        includes_trainer: includesTrainer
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
  getAvailableGyms,
  joinGym,
  getPlans,
  getCurrentMembership,
  selectMembership,
  createCashPaymentRequest,
  getPaymentStatus
};
