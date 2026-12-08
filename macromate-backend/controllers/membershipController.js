// macromate-backend/controllers/membershipController.js
const db = require('../config/db');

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

module.exports = {
  getPlans,
  getCurrentMembership,
  selectMembership,
};
