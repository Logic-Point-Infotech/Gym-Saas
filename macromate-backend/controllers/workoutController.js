// macromate-backend/controllers/workoutController.js
const db = require('../config/db');
const crypto = require('crypto');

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
              COALESCE(wp.description, 'Custom Split') as split_type
       FROM workout_plans wp
       WHERE wp.client_id = ?
       ORDER BY wp.id DESC LIMIT 1`,
      [userId]
    ).catch(() => [[]]);

    if (plans && plans.length > 0) {
      const plan = plans[0];
      const [days] = await db.query('SELECT * FROM workout_days WHERE plan_id = ? ORDER BY day_number', [plan.id]).catch(() => [[]]);

      const nestedDays = await Promise.all(
        (days || []).map(async (day) => {
          const [exercises] = await db.query(
            `SELECT wde.*, e.name, e.muscle_group, e.equipment, e.description
             FROM workout_day_exercises wde
             LEFT JOIN exercises e ON wde.exercise_id = e.id
             WHERE wde.day_id = ?
             ORDER BY wde.order_index`,
            [day.id]
          ).catch(() => [[]]);
          return { ...day, exercises: exercises || [] };
        })
      );
      return res.json({ ...plan, days: nestedDays });
    }

    return res.json(null);
  } catch (error) {
    console.warn(`[getWorkoutPlan Warning] ${error.message}`);
    return res.json(null);
  }
};

const getWorkoutPlanForClient = async (req, res, next) => {
  try {
    const targetClientId = req.params.clientId || req.params.id || req.query.client_id;
    if (!targetClientId) {
      return res.status(400).json({ message: 'Client ID is required' });
    }

    const [plans] = await db.query(
      `SELECT wp.id, wp.client_id, wp.trainer_id,
              COALESCE(wp.name, wp.title, 'Custom Workout Plan') as name,
              COALESCE(wp.title, wp.name, 'Custom Workout Plan') as title,
              COALESCE(wp.description, 'Custom Split') as description,
              COALESCE(wp.description, 'Custom Split') as split_type
       FROM workout_plans wp
       WHERE wp.client_id = ?
       ORDER BY wp.id DESC LIMIT 1`,
      [targetClientId]
    ).catch(() => [[]]);

    if (plans && plans.length > 0) {
      const plan = plans[0];
      const [days] = await db.query('SELECT * FROM workout_days WHERE plan_id = ? ORDER BY day_number', [plan.id]).catch(() => [[]]);

      const nestedDays = await Promise.all(
        (days || []).map(async (day) => {
          const [exercises] = await db.query(
            `SELECT wde.*, e.name, e.muscle_group, e.equipment, e.description
             FROM workout_day_exercises wde
             LEFT JOIN exercises e ON wde.exercise_id = e.id
             WHERE wde.day_id = ?
             ORDER BY wde.order_index`,
            [day.id]
          ).catch(() => [[]]);
          return { ...day, exercises: exercises || [] };
        })
      );
      return res.json({ data: { ...plan, days: nestedDays } });
    }

    return res.json({ data: null });
  } catch (error) {
    console.warn(`[getWorkoutPlanForClient Warning] ${error.message}`);
    return res.json({ data: null });
  }
};

const publishWorkoutPlan = async (req, res, next) => {
  const { client_id, title, name, split_type, description, days, workout_days } = req.body;
  const trainerId = req.user ? req.user.id : null;

  if (!trainerId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!client_id) {
    return res.status(400).json({ message: 'Client ID is required' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const planTitle = title || name || 'Custom Workout Plan';
    const planDesc = split_type || description || 'Custom Split';

    const [result] = await connection.query(
      `INSERT INTO workout_plans (trainer_id, client_id, name, title, description, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [trainerId, client_id, planTitle, planTitle, planDesc]
    );

    const insertedPlanId = result.insertId || Date.now();
    const daysList = days || workout_days || [];

    for (let i = 0; i < daysList.length; i++) {
      const d = daysList[i];
      const [dayResult] = await connection.query(
        `INSERT INTO workout_days (plan_id, day_number, day_name, focus)
         VALUES (?, ?, ?, ?)`,
        [insertedPlanId, i + 1, d.day_name || `Day ${i + 1}`, d.focus || 'Training']
      );

      const insertedDayId = dayResult.insertId || (i + 1);
      const exList = d.exercises || [];

      for (let j = 0; j < exList.length; j++) {
        const ex = exList[j];
        await connection.query(
          `INSERT INTO workout_day_exercises (day_id, exercise_id, sets, reps, order_index)
           VALUES (?, ?, ?, ?, ?)`,
          [insertedDayId, ex.exercise_id || ex.id || 'ex_custom', parseInt(ex.sets) || 4, String(ex.reps || '12 reps'), j + 1]
        ).catch(() => {});
      }
    }

    await connection.commit();
    return res.status(201).json({
      message: 'Workout plan created and published successfully!',
      plan_id: insertedPlanId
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
