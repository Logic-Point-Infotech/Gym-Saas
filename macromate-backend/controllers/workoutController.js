// macromate-backend/controllers/workoutController.js
const db = require('../config/db');
const crypto = require('crypto');

const DEFAULT_WORKOUT_DAYS = [
  {
    day_name: 'Monday',
    focus: 'Chest & Triceps Hypertrophy',
    exercises: [
      { id: 'ex_1', name: 'Barbell Bench Press', sets: '4', reps: '10 reps', instructions: 'Drive feet into ground, arch upper back.' },
      { id: 'ex_2', name: 'Incline Dumbbell Press', sets: '3', reps: '12 reps', instructions: 'Set bench to 30 degrees incline.' },
      { id: 'ex_3', name: 'Triceps Rope Pushdowns', sets: '4', reps: '15 reps', instructions: 'Keep elbows tucked into sides.' }
    ]
  },
  {
    day_name: 'Tuesday',
    focus: 'Back & Biceps Thickness',
    exercises: [
      { id: 'ex_4', name: 'Lat Pulldowns', sets: '4', reps: '10 reps', instructions: 'Pull bar to upper chest, squeeze lats.' },
      { id: 'ex_5', name: 'Seated Cable Rows', sets: '3', reps: '12 reps', instructions: 'Keep chest high, retract shoulder blades.' },
      { id: 'ex_6', name: 'Dumbbell Bicep Curls', sets: '4', reps: '12 reps', instructions: 'Strict form, no swinging.' }
    ]
  },
  {
    day_name: 'Wednesday',
    focus: 'Legs & Calves Power',
    exercises: [
      { id: 'ex_7', name: 'Barbell Squats', sets: '4', reps: '10 reps', instructions: 'Keep core tight, depth parallel.' },
      { id: 'ex_8', name: 'Leg Press', sets: '3', reps: '15 reps', instructions: 'Control movement on descent.' },
      { id: 'ex_9', name: 'Standing Calf Raises', sets: '4', reps: '15 reps', instructions: 'Pause 1 sec at top contraction.' }
    ]
  },
  {
    day_name: 'Thursday',
    focus: 'Shoulders & Traps Strength',
    exercises: [
      { id: 'ex_10', name: 'Overhead Dumbbell Press', sets: '4', reps: '10 reps', instructions: 'Press vertically overhead.' },
      { id: 'ex_11', name: 'Dumbbell Lateral Raises', sets: '4', reps: '15 reps', instructions: 'Lead with elbows.' }
    ]
  },
  {
    day_name: 'Friday',
    focus: 'Full-Body Core & Conditioning',
    exercises: [
      { id: 'ex_12', name: 'Dumbbell Walking Lunges', sets: '3', reps: '12 per leg', instructions: 'Upright posture.' },
      { id: 'ex_13', name: 'Hanging Leg Raises', sets: '4', reps: '15 reps', instructions: 'Avoid swinging legs.' }
    ]
  }
];

const getWorkoutPlan = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [plans] = await db.query(
      `SELECT wp.id, wp.client_id, wp.trainer_id,
              COALESCE(wp.name, wp.title, 'Custom Workout Plan') as name,
              COALESCE(wp.title, wp.name, 'Custom Workout Plan') as title,
              COALESCE(wp.description, 'Custom Split') as description,
              COALESCE(wp.description, 'Custom Split') as split_type,
              u_t.name as trainer_name
       FROM workout_plans wp
       LEFT JOIN users u_t ON wp.trainer_id = u_t.id
       WHERE wp.client_id = ? AND COALESCE(wp.is_active, TRUE) = TRUE AND COALESCE(wp.status, 'approved') = 'approved'
       ORDER BY wp.id DESC LIMIT 1`,
      [userId]
    ).catch(() => [[]]);

    if (plans && plans.length > 0) {
      const plan = plans[0];
      const [days] = await db.query(
        `SELECT id, plan_id, day_name, focus, COALESCE(exercises, '[]'::jsonb) as exercises
         FROM workout_days
         WHERE plan_id = ?
         ORDER BY id ASC`,
        [plan.id]
      ).catch(() => [[]]);

      const formattedDays = (days || []).map(d => {
        let ex = [];
        try {
          ex = typeof d.exercises === 'string' ? JSON.parse(d.exercises) : (d.exercises || []);
        } catch (e) {
          ex = [];
        }
        return { ...d, exercises: Array.isArray(ex) ? ex : [] };
      });

      const payload = { ...plan, days: formattedDays };
      return res.json({ ...payload, data: payload });
    }

    return res.json(null);
  } catch (error) {
    console.warn(`[getWorkoutPlan Warning] ${error.message}`);
    return res.json(null);
  }
};

async function canAccessClientWorkout(user, targetClientId, requireWrite = false) {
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

const getWorkoutPlanForClient = async (req, res, next) => {
  try {
    const targetClientId = req.params.clientId || req.params.id || req.query.client_id;
    if (!targetClientId) {
      return res.status(400).json({ message: 'Client ID is required' });
    }
    const allowed = await canAccessClientWorkout(req.user, targetClientId, false);
    if (!allowed) {
      return res.status(403).json({ message: 'Forbidden: you are not assigned to this client' });
    }

    const [plans] = await db.query(
      `SELECT wp.id, wp.client_id, wp.trainer_id,
              COALESCE(wp.name, wp.title, 'Custom Workout Plan') as name,
              COALESCE(wp.title, wp.name, 'Custom Workout Plan') as title,
              COALESCE(wp.description, 'Custom Split') as description,
              COALESCE(wp.description, 'Custom Split') as split_type,
              u_t.name as trainer_name
       FROM workout_plans wp
       LEFT JOIN users u_t ON wp.trainer_id = u_t.id
       WHERE wp.client_id = ? AND COALESCE(wp.is_active, TRUE) = TRUE AND COALESCE(wp.status, 'approved') = 'approved'
       ORDER BY wp.id DESC LIMIT 1`,
      [targetClientId]
    ).catch(() => [[]]);

    if (plans && plans.length > 0) {
      const plan = plans[0];
      const [days] = await db.query(
        `SELECT id, plan_id, day_name, focus, COALESCE(exercises, '[]'::jsonb) as exercises
         FROM workout_days
         WHERE plan_id = ?
         ORDER BY id ASC`,
        [plan.id]
      ).catch(() => [[]]);

      const formattedDays = (days || []).map(d => {
        let ex = [];
        try {
          ex = typeof d.exercises === 'string' ? JSON.parse(d.exercises) : (d.exercises || []);
        } catch (e) {
          ex = [];
        }
        return { ...d, exercises: Array.isArray(ex) ? ex : [] };
      });

      const payload = { ...plan, days: formattedDays };
      return res.json({ ...payload, data: payload });
    }

    return res.json({ data: null });
  } catch (error) {
    console.warn(`[getWorkoutPlanForClient Warning] ${error.message}`);
    return res.json({ data: null });
  }
};

const publishWorkoutPlan = async (req, res, next) => {
  const targetClientId = req.body.client_id || req.body.clientId || req.body.clientUser || req.body.user_id;
  const { title, name, split_type, description } = req.body;
  const trainerId = req.user ? req.user.id : null;

  if (!trainerId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!targetClientId) {
    return res.status(400).json({ message: 'Client ID is required' });
  }

  const allowed = await canAccessClientWorkout(req.user, targetClientId, true);
  if (!allowed) {
    return res.status(403).json({ message: 'Forbidden: only an actively assigned trainer or admin can publish a workout plan for this client' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const daysListRaw =
      req.body.days ||
      req.body.workout_days ||
      req.body.workoutDays ||
      req.body.schedule ||
      req.body.routine ||
      [];

    let daysList = [];
    if (Array.isArray(daysListRaw) && daysListRaw.length > 0) {
      daysList = daysListRaw;
    } else if (typeof daysListRaw === 'string' && daysListRaw.startsWith('[')) {
      try { daysList = JSON.parse(daysListRaw); } catch (e) {}
    }

    // Validate real custom days & exercises (no silent fallback to presets)
    const validDays = daysList
      .map((d, i) => ({
        day_name: (d.day_name || `Day ${i + 1}`).toString().trim(),
        focus: (d.focus || 'Training').toString().trim(),
        exercises: Array.isArray(d.exercises)
          ? d.exercises
              .filter(ex => ex && (ex.name || ex.exercise_name || '').toString().trim().length > 0)
              .map((ex, j) => ({
                id: ex.id || `ex_${Date.now()}_${i}_${j}`,
                name: (ex.name || ex.exercise_name).toString().trim(),
                sets: (ex.sets ?? '3').toString().trim(),
                reps: (ex.reps ?? '10 reps').toString().trim(),
                instructions: (ex.instructions || ex.notes || '').toString().trim(),
              }))
          : [],
      }))
      .filter(d => d.exercises.length > 0);

    if (validDays.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        message: 'Add at least one workout day with at least one exercise before publishing.'
      });
    }

    // Deactivate previous active plans for this client so the new plan is authoritative
    await connection.query(
      'UPDATE workout_plans SET is_active = FALSE WHERE client_id = ? AND COALESCE(is_active, TRUE) = TRUE',
      [targetClientId]
    );

    const planTitle = (title || name || 'Custom Workout Plan').toString().trim();
    const planDesc = (split_type || description || 'Custom Split').toString().trim();

    const [result] = await connection.query(
      `INSERT INTO workout_plans (trainer_id, client_id, name, title, description, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, TRUE, NOW())
       RETURNING id`,
      [trainerId, targetClientId, planTitle, planTitle, planDesc]
    );

    const insertedPlanId = (result && result.length > 0) ? result[0].id : (result.insertId || Date.now());

    for (let i = 0; i < validDays.length; i++) {
      const d = validDays[i];
      await connection.query(
        `INSERT INTO workout_days (plan_id, day_name, focus, exercises)
         VALUES (?, ?, ?, ?)`,
        [insertedPlanId, d.day_name, d.focus, JSON.stringify(d.exercises)]
      );
    }

    await connection.commit();
    return res.status(201).json({
      message: 'Workout plan created and published successfully!',
      plan_id: insertedPlanId,
      data: {
        id: insertedPlanId,
        client_id: targetClientId,
        trainer_id: trainerId,
        title: planTitle,
        name: planTitle,
        description: planDesc,
        days: validDays,
      }
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[publishWorkoutPlan Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to publish workout plan' });
  } finally {
    connection.release();
  }
};

const logWorkout = async (req, res, next) => {
  const { logged_date, notes } = req.body;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [result] = await connection.query(
      'INSERT INTO workout_logs (client_id, logged_date, notes) VALUES (?, ?, ?)',
      [userId, logged_date || new Date().toISOString().split('T')[0], notes || 'Workout Session']
    );
    const logId = result.insertId || Date.now();

    await connection.commit();
    return res.status(201).json({ id: logId, message: 'Workout logged successfully in database' });
  } catch (err) {
    await connection.rollback();
    console.error(`[logWorkout Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to log workout session' });
  } finally {
    connection.release();
  }
};

const getWorkoutHistory = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(
      `SELECT wl.*, COALESCE(wl.notes, 'Workout Session') as day_focus, 4 as completed_sets
       FROM workout_logs wl
       WHERE wl.client_id = ?
       ORDER BY wl.logged_date DESC
       LIMIT 20`,
      [userId]
    ).catch(e => {
      console.warn(`[getWorkoutHistory Warning] ${e.message}`);
      return [[]];
    });

    return res.json(rows || []);
  } catch (error) {
    console.warn(`[getWorkoutHistory Catch Warning] ${error.message}`);
    return res.json([]);
  }
};

module.exports = {
  getWorkoutPlan,
  getWorkoutPlanForClient,
  publishWorkoutPlan,
  logWorkout,
  getWorkoutHistory
};
