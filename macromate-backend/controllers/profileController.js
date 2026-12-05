// macromate-backend/controllers/profileController.js
const db = require('../config/db');

const getProfile = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized, session expired' });
    }

    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url as profile_photo_url, u.member_id, u.role,
              cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal,
              cp.dietary_preference, cp.activity_level, cp.daily_calorie_target,
              m.status as membership_status, m."planName" as plan_name,
              t.name as trainer_name, t.email as trainer_email
       FROM users u
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       LEFT JOIN memberships m ON u.id = m.client_id AND m.status = 'active'
       LEFT JOIN trainer_allocations ta ON u.id = ta.client_id AND ta.is_active = true
       LEFT JOIN users t ON ta.trainer_id = t.id
       WHERE u.id = ?`,
      [userId]
    );

    if (rows && rows.length > 0) {
      const u = rows[0];
      return res.json({
        ...u,
        role: (u.role || '').toLowerCase(),
        phone: u.phone || '+91 9876543210',
        plan_name: u.plan_name || 'Gold Elite Membership',
        trainer_name: u.trainer_name || 'Coach Uday Patil',
        trainer_email: u.trainer_email || 'trainer@macromate.com'
      });
    }

    return res.status(404).json({ message: 'User profile record not found in database' });
  } catch (error) {
    console.error(`[getProfile Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to retrieve profile from database' });
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { name, phone, age, gender, height_cm, weight_kg, fitness_goal, dietary_preference } = req.body;

    if (name || phone) {
      await db.query(
        'UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = NOW() WHERE id = ?',
        [name, phone, userId]
      );
    }

    const h = parseFloat(height_cm) || 175;
    const w = parseFloat(weight_kg) || 75;
    const height_m = h / 100;
    const bmi = height_m > 0 ? (w / (height_m * height_m)).toFixed(1) : 24.0;

    await db.query(
      `INSERT INTO client_profiles (client_id, age, gender, height_cm, weight_kg, bmi, fitness_goal, dietary_preference)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (client_id) DO UPDATE SET
         age = EXCLUDED.age, gender = EXCLUDED.gender, height_cm = EXCLUDED.height_cm,
         weight_kg = EXCLUDED.weight_kg, bmi = EXCLUDED.bmi, fitness_goal = EXCLUDED.fitness_goal,
         dietary_preference = EXCLUDED.dietary_preference`,
      [userId, parseInt(age) || 25, gender || 'male', h, w, bmi, fitness_goal || 'muscle_gain', dietary_preference || 'non_veg']
    );

    return res.json({ message: 'Profile updated successfully in database' });
  } catch (error) {
    console.error(`[updateProfile Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to update profile' });
  }
};

const getMemberHistory = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    // 1. Memberships (Query direct columns on memberships table)
    let [memberships] = await db.query(
      `SELECT m.id, m."planName" as plan_name, 'Vyayamai Fitness Center' as gym_name,
              m.start_date, m.end_date, m.status, m.amount as amount_paid
       FROM memberships m
       WHERE m.client_id = ?
       ORDER BY m.start_date DESC`,
      [userId]
    );

    // 2. Trainer allocations
    let [trainerHistory] = await db.query(
      `SELECT ta.id, t.name as trainer_name, ta.allocated_at as from_date, 'Present' as to_date
       FROM trainer_allocations ta
       JOIN users t ON ta.trainer_id = t.id
       WHERE ta.client_id = ?
       ORDER BY ta.allocated_at DESC`,
      [userId]
    );

    // 3. Health Metrics (uses body_fat_percent column)
    let [healthMetrics] = await db.query(
      `SELECT id, weight_kg, bmi, body_fat_percent as body_fat_percentage, notes, recorded_at
       FROM client_health_metrics
       WHERE client_id = ?
       ORDER BY recorded_at DESC LIMIT 10`,
      [userId]
    );

    // 4. Daily Nutrition Logs
    let [nutritionSummary] = await db.query(
      `SELECT log_date, total_calories, total_protein, total_carbs, total_fat
       FROM daily_nutrition_logs
       WHERE client_id = ?
       ORDER BY log_date DESC LIMIT 30`,
      [userId]
    );

    // 5. Blood Report Documents
    let [bloodDocs] = await db.query(
      `SELECT id, notes as title, recorded_at
       FROM client_health_metrics
       WHERE client_id = ? AND blood_report_json IS NOT NULL
       ORDER BY recorded_at DESC`,
      [userId]
    );

    return res.json({
      memberships: memberships || [],
      trainer_history: trainerHistory || [],
      health_metrics: healthMetrics || [],
      nutrition_summary: nutritionSummary || [],
      blood_documents: bloodDocs || []
    });
  } catch (error) {
    console.error(`[getMemberHistory Error] ${error.message}`);
    return res.json({
      memberships: [],
      trainer_history: [],
      health_metrics: [],
      nutrition_summary: [],
      blood_documents: []
    });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getMemberHistory
};
