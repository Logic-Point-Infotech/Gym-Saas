// macromate-backend/controllers/dietPlanController.js
const db = require('../config/db');

const DEFAULT_MEAL_SCHEDULE = [
  { meal_type: 'Breakfast', time_slot: '8:30 AM', target_calories: 450, items: ['Oatmeal with Nuts & Protein Powder', '3 Boiled Egg Whites', 'Black Coffee'] },
  { meal_type: 'Lunch', time_slot: '1:30 PM', target_calories: 650, items: ['2 Tandoori Roti / Brown Rice', '1 Bowl Dal Tadka / Paneer Tikka', 'Fresh Green Salad'] },
  { meal_type: 'Evening Snack', time_slot: '5:30 PM', target_calories: 250, items: ['1 Cup Green Tea', 'Handful Roasted Chana / Almonds'] },
  { meal_type: 'Dinner', time_slot: '8:30 PM', target_calories: 500, items: ['Grilled Chicken Breast / Paneer Sabzi', '1 Bowl Yellow Dal', 'Sautéed Vegetables'] }
];

const getDietPlan = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(
      `SELECT dp.id, dp.client_id, dp.trainer_id, dp.title, dp.daily_calories, dp.daily_protein, dp.daily_carbs, dp.daily_fat,
              COALESCE(dp.meals_json, '[]'::jsonb) as meals_json,
              u_t.name as trainer_name, u_t.email as trainer_email
       FROM diet_plans dp
       LEFT JOIN users u_t ON dp.trainer_id = u_t.id
       WHERE dp.client_id = ? AND COALESCE(dp.is_active, TRUE) = TRUE
       ORDER BY dp.id DESC LIMIT 1`,
      [userId]
    );

    if (rows && rows.length > 0) {
      const plan = rows[0];
      let schedule = [];
      try {
        schedule = typeof plan.meals_json === 'string'
          ? JSON.parse(plan.meals_json)
          : (plan.meals_json || []);
      } catch (e) {
        schedule = [];
      }
      if (!Array.isArray(schedule)) schedule = [];

      const payload = {
        ...plan,
        meal_schedule: schedule,
        meals: schedule
      };

      return res.json({
        ...payload,
        data: payload
      });
    }

    return res.json({ data: null });
  } catch (err) {
    console.error(`[getDietPlan Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve diet plan' });
  }
};

async function canAccessClientPlan(user, targetClientId, requireWrite = false) {
  if (!user || !targetClientId) return false;
  const role = (user.role || '').toUpperCase();
  if (role === 'ADMIN') return true;
  if (!requireWrite && user.id === targetClientId) return true;
  if (role === 'TRAINER') {
    const [alloc] = await db.query(
      'SELECT id FROM trainer_allocations WHERE trainer_id = ? AND client_id = ? AND is_active = TRUE LIMIT 1',
      [user.id, targetClientId]
    ).catch(() => [[]]);
    return Array.isArray(alloc) && alloc.length > 0;
  }
  return false;
}

const getDietPlanForClient = async (req, res, next) => {
  try {
    const targetClientId = req.params.clientId || req.params.id || req.query.client_id;
    if (!targetClientId) {
      return res.status(400).json({ message: 'Client ID is required' });
    }
    const allowed = await canAccessClientPlan(req.user, targetClientId, false);
    if (!allowed) {
      return res.status(403).json({ message: 'Forbidden: you are not assigned to this client' });
    }

    const [rows] = await db.query(
      `SELECT dp.id, dp.client_id, dp.trainer_id, dp.title, dp.daily_calories, dp.daily_protein, dp.daily_carbs, dp.daily_fat,
              COALESCE(dp.meals_json, '[]'::jsonb) as meals_json,
              u_t.name as trainer_name, u_t.email as trainer_email
       FROM diet_plans dp
       LEFT JOIN users u_t ON dp.trainer_id = u_t.id
       WHERE dp.client_id = ? AND COALESCE(dp.is_active, TRUE) = TRUE
       ORDER BY dp.id DESC LIMIT 1`,
      [targetClientId]
    ).catch(e => {
      console.warn(`[getDietPlanForClient Warning] ${e.message}`);
      return [[]];
    });

    if (rows && rows.length > 0) {
      const plan = rows[0];
      let schedule = [];
      try {
        schedule = typeof plan.meals_json === 'string'
          ? JSON.parse(plan.meals_json)
          : (plan.meals_json || []);
      } catch (e) {
        schedule = [];
      }
      if (!Array.isArray(schedule)) schedule = [];

      const payload = {
        ...plan,
        meal_schedule: schedule,
        meals: schedule
      };

      return res.json({
        ...payload,
        data: payload
      });
    }

    return res.json({ data: null });
  } catch (err) {
    console.warn(`[getDietPlanForClient Catch Warning] ${err.message}`);
    return res.json({ data: null });
  }
};

const publishDietPlan = async (req, res, next) => {
  const targetClientId = req.body.client_id || req.body.clientId || req.body.clientUser || req.body.user_id;
  const { title, daily_calories, daily_protein, daily_carbs, daily_fat } = req.body;
  const trainerId = req.user ? req.user.id : null;

  if (!trainerId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!targetClientId) {
    return res.status(400).json({ message: 'Client ID is required' });
  }

  const allowed = await canAccessClientPlan(req.user, targetClientId, true);
  if (!allowed) {
    return res.status(403).json({ message: 'Forbidden: only an actively assigned trainer or admin can publish a diet plan for this client' });
  }

  try {
    const rawSchedule =
      req.body.meal_schedule ||
      req.body.mealSchedule ||
      req.body.meals ||
      req.body.meals_json ||
      req.body.mealsJson ||
      req.body.foodItems ||
      req.body.schedule ||
      [];

    let finalSchedule = [];
    if (Array.isArray(rawSchedule) && rawSchedule.length > 0) {
      finalSchedule = rawSchedule;
    } else if (typeof rawSchedule === 'string' && rawSchedule.startsWith('[')) {
      try { finalSchedule = JSON.parse(rawSchedule); } catch (e) {}
    }

    if (finalSchedule.length === 0) {
      const b = req.body;
      if (b.breakfast) finalSchedule.push({ meal_type: 'Breakfast', time_slot: '8:30 AM', target_calories: 450, items: Array.isArray(b.breakfast) ? b.breakfast : [b.breakfast] });
      if (b.lunch) finalSchedule.push({ meal_type: 'Lunch', time_slot: '1:30 PM', target_calories: 650, items: Array.isArray(b.lunch) ? b.lunch : [b.lunch] });
      if (b.dinner) finalSchedule.push({ meal_type: 'Dinner', time_slot: '8:30 PM', target_calories: 500, items: Array.isArray(b.dinner) ? b.dinner : [b.dinner] });
      if (b.snacks) finalSchedule.push({ meal_type: 'Evening Snack', time_slot: '5:30 PM', target_calories: 250, items: Array.isArray(b.snacks) ? b.snacks : [b.snacks] });
    }

    const validSchedule = finalSchedule
      .map((m) => ({
        meal_type: (m.meal_type || 'Meal').toString().trim(),
        time_slot: (m.time_slot || '').toString().trim(),
        target_calories: parseInt(m.target_calories, 10) || 0,
        items: Array.isArray(m.items)
          ? m.items.map(i => String(i || '').trim()).filter(Boolean)
          : (typeof m.items === 'string' ? m.items.split(',').map(i => i.trim()).filter(Boolean) : []),
      }))
      .filter(m => m.items.length > 0);

    if (validSchedule.length === 0) {
      return res.status(400).json({
        message: 'Add at least one meal with food items before publishing the diet plan.'
      });
    }

    // Deactivate previous active diet plans for this client
    await db.query(
      'UPDATE diet_plans SET is_active = FALSE WHERE client_id = ? AND COALESCE(is_active, TRUE) = TRUE',
      [targetClientId]
    );

    const planTitle = (title || 'Custom Nutrition & Diet Plan').toString().trim();
    const cal = parseInt(daily_calories, 10) || 0;
    const prot = parseFloat(daily_protein) || 0;
    const carbs = parseFloat(daily_carbs) || 0;
    const fat = parseFloat(daily_fat) || 0;

    const [result] = await db.query(
      `INSERT INTO diet_plans (trainer_id, client_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, meals_json, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE, NOW(), NOW())
       RETURNING id`,
      [trainerId, targetClientId, planTitle, cal, prot, carbs, fat, JSON.stringify(validSchedule)]
    );

    const insertedPlanId = (result && result.length > 0) ? result[0].id : (result.insertId || Date.now());

    return res.status(201).json({
      message: 'Diet plan assigned and published successfully!',
      plan_id: insertedPlanId,
      data: {
        id: insertedPlanId,
        client_id: targetClientId,
        trainer_id: trainerId,
        title: planTitle,
        daily_calories: cal,
        daily_protein: prot,
        daily_carbs: carbs,
        daily_fat: fat,
        meal_schedule: validSchedule,
        meals: validSchedule,
      }
    });
  } catch (err) {
    console.error(`[publishDietPlan Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to publish diet plan' });
  }
};

module.exports = {
  getDietPlan,
  getDietPlanForClient,
  publishDietPlan,
};
