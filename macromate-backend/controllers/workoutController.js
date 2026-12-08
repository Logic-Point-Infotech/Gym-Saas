// macromate-backend/controllers/workoutController.js
const db = require('../config/db');

const getWorkoutPlan = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [plans] = await db.query(
      'SELECT * FROM workout_plans WHERE client_id = ? AND is_published = true ORDER BY id DESC LIMIT 1',
      [userId]
    );

    if (plans && plans.length > 0) {
      const plan = plans[0];
      const [days] = await db.query('SELECT * FROM workout_days WHERE plan_id = ? ORDER BY day_number', [plan.id]);

      const nestedDays = await Promise.all(
        (days || []).map(async (day) => {
          const [exercises] = await db.query(
            `SELECT wde.*, e.name, e.muscle_group, e.equipment, e.description
             FROM workout_day_exercises wde
             LEFT JOIN exercises e ON wde.exercise_id = e.id
             WHERE wde.day_id = ?
             ORDER BY wde.order_index`,
            [day.id]
          );
          return { ...day, exercises: exercises || [] };
        })
      );
      return res.json({ ...plan, days: nestedDays });
    }

    // Genuine empty state if no workout plan assigned yet
    return res.json(null);
  } catch (error) {
    console.error(`[getWorkoutPlan Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to retrieve workout plan' });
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
    );

    return res.json(rows || []);
  } catch (error) {
    console.error(`[getWorkoutHistory Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to retrieve workout history' });
  }
};

module.exports = { getWorkoutPlan, logWorkout, getWorkoutHistory };
