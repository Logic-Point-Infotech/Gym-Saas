// macromate-backend/controllers/dietPlanController.js
const db = require('../config/db');

const getDietPlan = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(
      `SELECT dp.*, u_t.name as trainer_name, u_t.email as trainer_email
       FROM diet_plans dp
       LEFT JOIN users u_t ON dp.trainer_id = u_t.id
       WHERE dp.client_id = ?
       ORDER BY dp.id DESC LIMIT 1`,
      [userId]
    );

    if (rows && rows.length > 0) {
      const plan = rows[0];
      return res.json({
        data: {
          ...plan,
          meal_schedule: typeof plan.meal_schedule === 'string' ? JSON.parse(plan.meal_schedule) : (plan.meal_schedule || [])
        }
      });
    }

    return res.json({ data: null });
  } catch (err) {
    console.error(`[getDietPlan Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve diet plan' });
  }
};

const getDietPlanForClient = async (req, res, next) => {
  try {
    const targetClientId = req.params.clientId || req.params.id || req.query.client_id;
    if (!targetClientId) {
      return res.status(400).json({ message: 'Client ID is required' });
    }

    const [rows] = await db.query(
      `SELECT dp.*, u_t.name as trainer_name, u_t.email as trainer_email
       FROM diet_plans dp
       LEFT JOIN users u_t ON dp.trainer_id = u_t.id
       WHERE dp.client_id = ?
       ORDER BY dp.id DESC LIMIT 1`,
      [targetClientId]
    ).catch(e => {
      console.warn(`[getDietPlanForClient Warning] ${e.message}`);
      return [[]];
    });

    if (rows && rows.length > 0) {
      const plan = rows[0];
      return res.json({
        data: {
          ...plan,
          meal_schedule: typeof plan.meal_schedule === 'string' ? JSON.parse(plan.meal_schedule) : (plan.meal_schedule || [])
        }
      });
    }

    return res.json({ data: null });
  } catch (err) {
    console.warn(`[getDietPlanForClient Catch Warning] ${err.message}`);
    return res.json({ data: null });
  }
};

const publishDietPlan = async (req, res, next) => {
  const { client_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, meal_schedule } = req.body;
  const trainerId = req.user ? req.user.id : null;

  if (!trainerId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!client_id) {
    return res.status(400).json({ message: 'Client ID is required' });
  }

  try {
    const [result] = await db.query(
      `INSERT INTO diet_plans (trainer_id, client_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, meal_schedule)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trainerId,
        client_id,
        title || 'Custom Diet & Nutrition Guidelines',
        parseInt(daily_calories) || 2200,
        parseFloat(daily_protein) || 150,
        parseFloat(daily_carbs) || 220,
        parseFloat(daily_fat) || 65,
        JSON.stringify(meal_schedule || [])
      ]
    );

    return res.status(201).json({
      message: 'Diet plan assigned and published successfully!',
      plan_id: result.insertId || Date.now()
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
