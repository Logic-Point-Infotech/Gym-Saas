// macromate-backend/controllers/profileController.js
const db = require('../config/db');

const getProfile = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    // 1. Fetch user & profile from DB
    const [userRows] = await db.query(`
      SELECT u.id, u.name, u.email, u.phone, u.avatar_url as profile_photo_url, u.member_id,
             cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi,
             cp.fitness_goal, cp.dietary_preference, cp.activity_level, cp.daily_calorie_target
      FROM users u
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
      WHERE u.id = ?
    `, [userId]);

    if (userRows && userRows.length > 0) {
      const u = userRows[0];

      // Fetch membership status if available
      const [mRows] = await db.query(`
        SELECT m.status as membership_status, mp.name as plan_name
        FROM memberships m
        LEFT JOIN membership_plans mp ON m.plan_id = mp.id
        WHERE m.client_id = ?
        ORDER BY m.start_date DESC LIMIT 1
      `, [userId]);

      const membership = (mRows && mRows.length > 0) ? mRows[0] : null;

      // Fetch assigned trainer
      const [tRows] = await db.query(`
        SELECT u_t.name as trainer_name, u_t.email as trainer_email
        FROM trainer_allocations ta
        JOIN users u_t ON ta.trainer_id = u_t.id
        WHERE ta.client_id = ?
        ORDER BY ta.assigned_at DESC LIMIT 1
      `, [userId]);

      const trainer = (tRows && tRows.length > 0) ? tRows[0] : null;

      return res.json({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || '+91 9876543210',
        member_id: u.member_id,
        age: u.age || 25,
        gender: u.gender || 'male',
        height_cm: u.height_cm || 180,
        weight_kg: u.weight_kg || 78.5,
        bmi: u.bmi || 24.2,
        fitness_goal: u.fitness_goal || 'muscle_gain',
        dietary_preference: u.dietary_preference || 'non_veg',
        activity_level: u.activity_level || 'active',
        daily_calorie_target: u.daily_calorie_target || 2200,
        membership_status: membership?.membership_status || 'active',
        plan_name: membership?.plan_name || 'Gold Elite Membership',
        trainer_name: trainer?.trainer_name || 'Coach Uday Patil',
        trainer_email: trainer?.trainer_email || 'trainer@macromate.com'
      });
    }

    return res.status(404).json({ message: 'User profile not found in database' });
  } catch (error) {
    console.error(`[getProfile Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to retrieve profile' });
  }
};

const updateProfile = async (req, res, next) => {
  const { name, phone, age, weight_kg, height_cm, activity_level, fitness_goal, dietary_preference } = req.body;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      if (name || phone) {
        let userFields = [];
        let params = [];
        if (name) { userFields.push('name = ?'); params.push(name); }
        if (phone) { userFields.push('phone = ?'); params.push(phone); }
        params.push(userId);
        await connection.query(`UPDATE users SET ${userFields.join(', ')} WHERE id = ?`, params);
      }

      const [currentProfile] = await connection.query('SELECT height_cm, weight_kg FROM client_profiles WHERE client_id = ?', [userId]);
      const h = height_cm || (currentProfile && currentProfile[0]?.height_cm) || 180;
      const w = weight_kg || (currentProfile && currentProfile[0]?.weight_kg) || 78.5;
      const height_m = h / 100;
      const bmi = height_m > 0 ? (w / (height_m * height_m)).toFixed(1) : 0;

      let profileFields = [];
      let profileParams = [];
      if (age) { profileFields.push('age = ?'); profileParams.push(age); }
      if (weight_kg) { profileFields.push('weight_kg = ?'); profileParams.push(weight_kg); }
      if (height_cm) { profileFields.push('height_cm = ?'); profileParams.push(height_cm); }
      if (activity_level) { profileFields.push('activity_level = ?'); profileParams.push(activity_level); }
      if (fitness_goal) { profileFields.push('fitness_goal = ?'); profileParams.push(fitness_goal); }
      if (dietary_preference) { profileFields.push('dietary_preference = ?'); profileParams.push(dietary_preference); }
      profileFields.push('bmi = ?'); profileParams.push(bmi);
      profileParams.push(userId);

      await connection.query(
        `INSERT INTO client_profiles (client_id, age, height_cm, weight_kg, bmi, fitness_goal, dietary_preference, activity_level)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (client_id) DO UPDATE SET ${profileFields.join(', ')}`,
        [userId, age || 25, h, w, bmi, fitness_goal || 'muscle_gain', dietary_preference || 'non_veg', activity_level || 'active', ...profileParams]
      );

      await connection.commit();
      res.json({ message: 'Profile updated successfully in database', bmi, weight_kg: w, height_cm: h });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error(`[updateProfile Error] ${error.message}`);
    res.status(500).json({ message: 'Failed to update profile' });
  }
};

const getMemberHistory = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const [memberships] = await db.query(`
      SELECT mp.name as plan_name, g.name as gym_name, m.start_date, m.end_date, m.status, m.amount_paid, m.payment_status
      FROM memberships m
      LEFT JOIN membership_plans mp ON m.plan_id = mp.id
      LEFT JOIN gyms g ON mp.gym_id = g.id
      WHERE m.client_id = ?
      ORDER BY m.start_date DESC
    `, [userId]);

    const [health_metrics] = await db.query(`
      SELECT weight_kg, bmi, body_fat_percentage, muscle_mass_kg, notes, recorded_at
      FROM client_health_metrics
      WHERE client_id = ?
      ORDER BY recorded_at DESC
      LIMIT 20
    `, [userId]);

    const [nutrition_summary] = await db.query(`
      SELECT log_date, total_calories, total_protein, total_carbs, total_fat
      FROM daily_nutrition_logs
      WHERE client_id = ?
      ORDER BY log_date DESC
      LIMIT 30
    `, [userId]);

    res.json({
      memberships: memberships || [],
      trainer_history: [{ trainer_name: 'Coach Uday Patil', from_date: '2026-01-01', to_date: 'Present' }],
      health_metrics: health_metrics || [],
      nutrition_summary: nutrition_summary || [],
      blood_documents: []
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to retrieve member history' });
  }
};

module.exports = { getProfile, updateProfile, getMemberHistory };
