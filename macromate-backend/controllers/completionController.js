// macromate-backend/controllers/completionController.js
// Weekly resettable completion tracking for client workouts & diet plans.
// Keyed by Monday of the current week (week_start), so all checkmarks auto-reset each new week.
const db = require('../config/db');

function getWeekStartISO(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().split('T')[0];
}

async function resolveAuthorizedClientId(req) {
  const currentUserId = req.user?.id;
  if (!currentUserId) return null;

  const requested = req.query.client_id || req.params.clientId;
  if (!requested || requested === currentUserId) {
    return currentUserId;
  }

  const role = String(req.user?.role || '').toLowerCase();
  if (['admin', 'gym_owner'].includes(role)) return requested;

  // Trainer must be actively allocated to this client
  const [alloc] = await db.query(
    `SELECT id FROM trainer_allocations WHERE is_active = TRUE AND trainer_id = ? AND client_id = ? LIMIT 1`,
    [currentUserId, requested]
  );
  if (alloc && alloc.length > 0) return requested;
  return undefined; // forbidden
}

const getWorkoutCompletions = async (req, res) => {
  try {
    const clientId = await resolveAuthorizedClientId(req);
    if (clientId === null) return res.status(401).json({ message: 'Unauthorized session' });
    if (clientId === undefined) return res.status(403).json({ message: 'Not authorized to view this client completions' });

    const weekStart = getWeekStartISO();
    const [rows] = await db.query(
      `SELECT day_label, exercise_name, is_completed, completed_at
       FROM workout_completions
       WHERE client_id = ? AND week_start = ?::date`,
      [clientId, weekStart]
    );

    return res.json({
      week_start: weekStart,
      client_id: clientId,
      items: rows || [],
    });
  } catch (err) {
    console.error(`[getWorkoutCompletions Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load workout completions' });
  }
};

const toggleWorkoutCompletion = async (req, res) => {
  try {
    const clientId = req.user?.id;
    if (!clientId) return res.status(401).json({ message: 'Unauthorized session' });

    const dayLabel = String(req.body?.day_label || '').trim();
    const exerciseName = String(req.body?.exercise_name || '__DAY_DONE__').trim();
    const isCompleted = req.body?.is_completed !== false;

    if (!dayLabel) {
      return res.status(400).json({ message: 'day_label is required' });
    }

    const weekStart = getWeekStartISO();
    await db.query(
      `INSERT INTO workout_completions (client_id, week_start, day_label, exercise_name, is_completed, completed_at)
       VALUES (?, ?::date, ?, ?, ?, NOW())
       ON CONFLICT (client_id, week_start, day_label, exercise_name)
       DO UPDATE SET is_completed = EXCLUDED.is_completed, completed_at = NOW()
       RETURNING id`,
      [clientId, weekStart, dayLabel, exerciseName, isCompleted]
    );

    return res.json({
      success: true,
      week_start: weekStart,
      day_label: dayLabel,
      exercise_name: exerciseName,
      is_completed: isCompleted,
    });
  } catch (err) {
    console.error(`[toggleWorkoutCompletion Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to update workout completion' });
  }
};

const getDietCompletions = async (req, res) => {
  try {
    const clientId = await resolveAuthorizedClientId(req);
    if (clientId === null) return res.status(401).json({ message: 'Unauthorized session' });
    if (clientId === undefined) return res.status(403).json({ message: 'Not authorized to view this client completions' });

    const weekStart = getWeekStartISO();
    const [rows] = await db.query(
      `SELECT day_label, meal_label, is_completed, completed_at
       FROM diet_completions
       WHERE client_id = ? AND week_start = ?::date`,
      [clientId, weekStart]
    );

    return res.json({
      week_start: weekStart,
      client_id: clientId,
      items: rows || [],
    });
  } catch (err) {
    console.error(`[getDietCompletions Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load diet completions' });
  }
};

const toggleDietCompletion = async (req, res) => {
  try {
    const clientId = req.user?.id;
    if (!clientId) return res.status(401).json({ message: 'Unauthorized session' });

    const dayLabel = String(req.body?.day_label || 'Daily').trim();
    const mealLabel = String(req.body?.meal_label || '__DAY_DONE__').trim();
    const isCompleted = req.body?.is_completed !== false;

    const weekStart = getWeekStartISO();
    await db.query(
      `INSERT INTO diet_completions (client_id, week_start, day_label, meal_label, is_completed, completed_at)
       VALUES (?, ?::date, ?, ?, ?, NOW())
       ON CONFLICT (client_id, week_start, day_label, meal_label)
       DO UPDATE SET is_completed = EXCLUDED.is_completed, completed_at = NOW()
       RETURNING id`,
      [clientId, weekStart, dayLabel, mealLabel, isCompleted]
    );

    return res.json({
      success: true,
      week_start: weekStart,
      day_label: dayLabel,
      meal_label: mealLabel,
      is_completed: isCompleted,
    });
  } catch (err) {
    console.error(`[toggleDietCompletion Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to update diet completion' });
  }
};

module.exports = {
  getWeekStartISO,
  getWorkoutCompletions,
  toggleWorkoutCompletion,
  getDietCompletions,
  toggleDietCompletion,
};
