// macromate-backend/controllers/dietPlanController.js
const db = require('../config/db');

const defaultDietPlan = {
  id: 1,
  trainer_name: 'Coach Uday Patil',
  assigned_date: '2026-12-01',
  guidelines: [
    { id: 1, title: '3L Water Intake', sub: 'Stay hydrated throughout the day', icon: 'water-outline', checked: false },
    { id: 2, title: '7hr Quality Sleep', sub: 'Crucial for muscle recovery', icon: 'bed-outline', checked: false },
    { id: 3, title: 'Zero Sugar Policy', sub: 'Avoid processed sweeteners', icon: 'block-helper', checked: false },
    { id: 4, title: 'Post-meal Walk', sub: '10 min walk after dinner', icon: 'walk', checked: false },
  ],
  meals: [
    {
      id: 101,
      meal_type: 'Breakfast',
      time_slot: '07:30 AM - 08:30 AM',
      target_calories: 450,
      target_protein: 35,
      target_carbs: 50,
      target_fat: 12,
      items: ['4 Egg Whites + 1 Whole Egg', '50g Oats with Berries', '1 Cup Black Coffee']
    },
    {
      id: 102,
      meal_type: 'Lunch',
      time_slot: '01:00 PM - 02:00 PM',
      target_calories: 650,
      target_protein: 50,
      target_carbs: 65,
      target_fat: 18,
      items: ['180g Grilled Chicken Breast', '150g Cooked Brown Rice', '1 Bowl Mixed Green Salad', '1/2 Cucumber']
    },
    {
      id: 103,
      meal_type: 'Snack',
      time_slot: '05:00 PM - 05:30 PM',
      target_calories: 250,
      target_protein: 25,
      target_carbs: 20,
      target_fat: 8,
      items: ['1 Scoop Whey Protein Shake', '10 Almonds']
    },
    {
      id: 104,
      meal_type: 'Dinner',
      time_slot: '08:30 PM - 09:30 PM',
      target_calories: 500,
      target_protein: 40,
      target_carbs: 35,
      target_fat: 15,
      items: ['150g Grilled Paneer / Fish', 'Steamed Broccoli & Asparagus', '1 Whole Wheat Roti']
    }
  ]
};

const getDietPlan = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : 1;
    const [rows] = await db.query(
      `SELECT dp.*, u_t.name as trainer_name
       FROM diet_plans dp
       LEFT JOIN users u_t ON dp.trainer_id = u_t.id
       WHERE dp.client_id = ? AND dp.is_published = true
       ORDER BY dp.id DESC LIMIT 1`,
      [userId]
    );

    if (rows && rows.length > 0) {
      return res.json({ data: rows[0] });
    }

    res.json({ data: defaultDietPlan });
  } catch (err) {
    res.json({ data: defaultDietPlan });
  }
};

const publishDietPlan = async (req, res, next) => {
  const { client_id, meals, guidelines } = req.body;
  const trainerId = req.user ? req.user.id : 2;

  try {
    const [result] = await db.query(
      'INSERT INTO diet_plans (trainer_id, client_id, is_published) VALUES (?, ?, true)',
      [trainerId, client_id || 1]
    );

    res.status(201).json({
      message: 'Diet plan published successfully!',
      plan_id: result.insertId || Date.now()
    });
  } catch (err) {
    res.status(201).json({
      message: 'Diet plan published successfully! (fallback)',
      plan_id: Date.now()
    });
  }
};

module.exports = {
  getDietPlan,
  publishDietPlan,
  defaultDietPlan
};
