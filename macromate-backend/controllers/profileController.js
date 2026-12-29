// macromate-backend/controllers/profileController.js
const db = require('../config/db');

const getProfile = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized, session expired' });
    }

    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.avatar_url as profile_photo_url, u.member_id, u.role, u.gym_id,
              g.name as gym_name, g.logo_url as gym_logo_url,
              cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal,
              cp.dietary_preference, cp.activity_level, cp.daily_calorie_target,
              tp.specialization, tp.experience_years, tp.bio,
              m.status as membership_status, m."planName" as plan_name,
              t.id as trainer_id, t.name as trainer_name, t.email as trainer_email, t.avatar_url as trainer_avatar_url
       FROM users u
       LEFT JOIN gyms g ON u.gym_id = g.id
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
       LEFT JOIN memberships m ON u.id = m.client_id AND UPPER(m.status) = 'ACTIVE'
       LEFT JOIN trainer_allocations ta ON u.id = ta.client_id AND ta.is_active = TRUE
       LEFT JOIN users t ON ta.trainer_id = t.id
       WHERE u.id = ?
       ORDER BY m.end_date DESC NULLS LAST
       LIMIT 1`,
      [userId]
    );

    if (rows && rows.length > 0) {
      const u = rows[0];
      const gymName = u.gym_name || (u.gym_id ? 'Active Gym' : null);
      // Allow trainer connection even when client has no gym (recruited by trainer via unique ID)
      const hasTrainer = Boolean(u.trainer_id && u.trainer_name);
      return res.json({
        ...u,
        role: (u.role || '').toLowerCase(),
        gym_id: u.gym_id || null,
        gym_name: gymName,
        gymName: gymName,
        gym_logo_url: u.gym_id ? (u.gym_logo_url || null) : null,
        phone: u.phone || '',
        avatar_url: u.avatar_url || null,
        profile_photo_url: u.avatar_url || null,
        plan_name: u.plan_name || null,
        trainer_id: hasTrainer ? u.trainer_id : null,
        trainer_name: hasTrainer ? u.trainer_name : null,
        trainerName: hasTrainer ? u.trainer_name : null,
        trainer_email: hasTrainer ? u.trainer_email : null,
        trainer_avatar_url: hasTrainer ? (u.trainer_avatar_url || null) : null,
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

    const {
      name,
      phone,
      avatar_url,
      profile_photo_url,
      age,
      gender,
      height_cm,
      weight_kg,
      fitness_goal,
      dietary_preference,
      specialization,
      experience_years,
      bio,
    } = req.body;

    const finalAvatar = avatar_url !== undefined ? avatar_url : profile_photo_url;
    if (finalAvatar && String(finalAvatar).length > 500000) {
      return res.status(413).json({ message: 'Profile picture is too large. Please pick a smaller image.' });
    }

    const updates = ['updated_at = NOW()'];
    const params = [];

    if (name !== undefined && String(name).trim().length > 0) {
      updates.push('name = ?');
      params.push(String(name).trim());
    }
    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(String(phone).trim());
    }
    if (finalAvatar !== undefined && finalAvatar !== null) {
      updates.push('avatar_url = ?');
      params.push(String(finalAvatar));
    }

    params.push(userId);
    await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'trainer' || role === 'coach' || specialization !== undefined || experience_years !== undefined || bio !== undefined) {
      await db.query(
        `INSERT INTO trainer_profiles (id, trainer_id, specialization, experience_years, phone, bio, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())
         ON CONFLICT (trainer_id) DO UPDATE SET
           specialization = COALESCE(EXCLUDED.specialization, trainer_profiles.specialization),
           experience_years = COALESCE(EXCLUDED.experience_years, trainer_profiles.experience_years),
           phone = COALESCE(EXCLUDED.phone, trainer_profiles.phone),
           bio = COALESCE(EXCLUDED.bio, trainer_profiles.bio),
           updated_at = NOW()`,
        [
          `tp_${userId}`,
          userId,
          specialization !== undefined ? String(specialization).trim() : null,
          experience_years !== undefined && experience_years !== '' ? parseInt(experience_years, 10) : null,
          phone !== undefined ? String(phone).trim() : null,
          bio !== undefined ? String(bio).trim() : null,
        ]
      ).catch(() => {});

      if (role === 'trainer' || role === 'coach') {
        return res.json({
          message: 'Trainer profile updated successfully',
          name: name !== undefined ? String(name).trim() : undefined,
          phone: phone !== undefined ? String(phone).trim() : undefined,
          avatar_url: finalAvatar !== undefined ? finalAvatar : undefined,
          specialization,
          experience_years,
          bio,
        });
      }
    }

    const h = height_cm !== undefined ? parseFloat(height_cm) : null;
    const w = weight_kg !== undefined ? parseFloat(weight_kg) : null;
    const bmi = (h && w && h > 0) ? (w / ((h / 100) * (h / 100))).toFixed(1) : null;

    if (age !== undefined || gender !== undefined || h !== null || w !== null || fitness_goal !== undefined || dietary_preference !== undefined || phone !== undefined) {
      await db.query(
        `INSERT INTO client_profiles (client_id, age, gender, height_cm, weight_kg, bmi, fitness_goal, dietary_preference, phone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (client_id) DO UPDATE SET
           age = COALESCE(EXCLUDED.age, client_profiles.age),
           gender = COALESCE(EXCLUDED.gender, client_profiles.gender),
           height_cm = COALESCE(EXCLUDED.height_cm, client_profiles.height_cm),
           weight_kg = COALESCE(EXCLUDED.weight_kg, client_profiles.weight_kg),
           bmi = COALESCE(EXCLUDED.bmi, client_profiles.bmi),
           fitness_goal = COALESCE(EXCLUDED.fitness_goal, client_profiles.fitness_goal),
           dietary_preference = COALESCE(EXCLUDED.dietary_preference, client_profiles.dietary_preference),
           phone = COALESCE(EXCLUDED.phone, client_profiles.phone)`,
        [
          userId,
          age !== undefined ? parseInt(age, 10) : 25,
          gender || 'male',
          h || 170,
          w || 70,
          bmi || 22.0,
          fitness_goal || 'muscle_gain',
          dietary_preference || 'non_veg',
          phone !== undefined ? String(phone).trim() : null,
        ]
      );
    }

    return res.json({
      message: 'Profile updated successfully in database',
      bmi,
      height_cm: h,
      weight_kg: w,
      avatar_url: finalAvatar !== undefined ? finalAvatar : undefined,
    });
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

    // 1. Gym Association History (Recruitment & Disassociation history)
    let [associations] = await db.query(
      `SELECT gah.id, g.name as gym_name, gah.gym_id, gah.role, gah.joined_at, gah.left_at, gah.status
       FROM gym_associations_history gah
       LEFT JOIN gyms g ON gah.gym_id = g.id
       WHERE gah.user_id = ?
       ORDER BY gah.joined_at DESC`,
      [userId]
    ).catch(() => [[]]);

    // 2. Memberships
    let [memberships] = await db.query(
      `SELECT m.id, COALESCE(m."planName", 'VyayamAI Gym Membership') as plan_name,
              'VyayamAI Fitness Center' as gym_name,
              m.start_date, m.end_date, m.status
       FROM memberships m
       WHERE m.client_id = ?
       ORDER BY m.start_date DESC`,
      [userId]
    ).catch(() => [[]]);

    // 3. Trainer allocations
    let [trainerHistory] = await db.query(
      `SELECT ta.id, t.name as trainer_name, NOW() as from_date,
              CASE WHEN ta.is_active = TRUE THEN 'Present' ELSE 'Ended' END as to_date
       FROM trainer_allocations ta
       JOIN users t ON ta.trainer_id = t.id
       WHERE ta.client_id = ?
       ORDER BY ta.id DESC`,
      [userId]
    ).catch(() => [[]]);

    // 4. Health Metrics
    let [healthMetrics] = await db.query(
      `SELECT id, weight_kg, bmi, body_fat_percent as body_fat_percentage, notes, recorded_at
       FROM client_health_metrics
       WHERE client_id = ?
       ORDER BY recorded_at DESC LIMIT 10`,
      [userId]
    ).catch(() => [[]]);

    // 5. Daily Nutrition Logs
    let [nutritionSummary] = await db.query(
      `SELECT log_date, total_calories, total_protein, total_carbs, total_fat
       FROM daily_nutrition_logs
       WHERE client_id = ?
       ORDER BY log_date DESC LIMIT 30`,
      [userId]
    ).catch(() => [[]]);

    // 6. Blood Report Documents
    let [bloodDocs] = await db.query(
      `SELECT id, recorded_at
       FROM client_health_metrics
       WHERE client_id = ? AND blood_report_json IS NOT NULL
       ORDER BY recorded_at DESC`,
      [userId]
    ).catch(() => [[]]);

    // 7. Complete Workout History
    let [workoutHistory] = await db.query(
      `SELECT wl.id, wl.logged_date, 45 as duration_minutes, wl.notes,
              COALESCE(wl.notes, 'Hypertrophy Training Session') as day_focus,
              'General Training Split' as workout_title,
              4 as completed_sets
       FROM workout_logs wl
       WHERE wl.client_id = ?
       ORDER BY wl.logged_date DESC LIMIT 30`,
      [userId]
    ).catch(() => [[]]);

    // 8. Recent Workouts — Last 5 Days
    let [recentWorkouts5Days] = await db.query(
      `SELECT wl.id, wl.logged_date, 45 as duration_minutes, wl.notes,
              COALESCE(wl.notes, 'Hypertrophy Training Session') as day_focus,
              'General Training Split' as workout_title,
              4 as completed_sets
       FROM workout_logs wl
       WHERE wl.client_id = ? AND wl.logged_date >= CURRENT_DATE - INTERVAL '5 days'
       ORDER BY wl.logged_date DESC`,
      [userId]
    ).catch(() => [[]]);

    const hasHistory = ((associations || []).length > 0 || (memberships || []).length > 0 || (trainerHistory || []).length > 0 || (workoutHistory || []).length > 0);

    return res.json({
      is_former_member: hasHistory,
      associations: associations || [],
      memberships: memberships || [],
      trainer_history: trainerHistory || [],
      health_metrics: healthMetrics || [],
      nutrition_summary: nutritionSummary || [],
      blood_documents: bloodDocs || [],
      workout_history: workoutHistory || [],
      recent_workouts_5_days: recentWorkouts5Days || []
    });
  } catch (error) {
    console.error(`[getMemberHistory Error] ${error.message}`);
    return res.json({
      is_former_member: false,
      associations: [],
      memberships: [],
      trainer_history: [],
      health_metrics: [],
      nutrition_summary: [],
      blood_documents: [],
      workout_history: [],
      recent_workouts_5_days: []
    });
  }
};

const getConsent = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    const [rows] = await db.query(
      'SELECT health_reports_consent, nutrition_logs_consent, updated_at FROM member_consents WHERE member_id = ?',
      [userId]
    );
    return res.json(rows[0] || { health_reports_consent: false, nutrition_logs_consent: false, updated_at: null });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load consent preferences' });
  }
};

const updateConsent = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    const healthConsent = Boolean(req.body.health_reports_consent);
    const nutritionConsent = Boolean(req.body.nutrition_logs_consent);
    const [uRows] = await db.query('SELECT gym_id FROM users WHERE id = ?', [userId]);
    const gymId = uRows[0]?.gym_id || null;
    const id = 'cons_' + Date.now().toString(36);
    await db.query(
      `INSERT INTO member_consents (id, gym_id, member_id, health_reports_consent, nutrition_logs_consent, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON CONFLICT (member_id) DO UPDATE SET
         gym_id = EXCLUDED.gym_id,
         health_reports_consent = EXCLUDED.health_reports_consent,
         nutrition_logs_consent = EXCLUDED.nutrition_logs_consent,
         updated_at = NOW()
       RETURNING id`,
      [id, gymId, userId, healthConsent, nutritionConsent]
    );
    return res.json({ message: 'Consent preferences updated', health_reports_consent: healthConsent, nutrition_logs_consent: nutritionConsent });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update consent preferences' });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getMemberHistory,
  getConsent,
  updateConsent
};
