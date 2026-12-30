// macromate-backend/controllers/progressVitalsController.js
// Real progress-since-joining analytics + smartwatch / Health Connect vitals sync
const db = require('../config/db');

async function resolveAuthorizedClient(req) {
  const currentUserId = req.user?.id;
  if (!currentUserId) return null;

  const requested = req.query.client_id || req.params.clientId;
  if (!requested || requested === currentUserId) return currentUserId;

  const role = String(req.user?.role || '').toLowerCase();
  if (['admin', 'gym_owner'].includes(role)) return requested;

  const [alloc] = await db.query(
    `SELECT id FROM trainer_allocations WHERE is_active = TRUE AND trainer_id = ? AND client_id = ? LIMIT 1`,
    [currentUserId, requested]
  );
  if (alloc && alloc.length > 0) return requested;
  return undefined;
}

const getProgressSummary = async (req, res) => {
  try {
    const clientId = await resolveAuthorizedClient(req);
    if (clientId === null) return res.status(401).json({ message: 'Unauthorized session' });
    if (clientId === undefined) return res.status(403).json({ message: 'Forbidden' });

    const [userRows] = await db.query(
      `SELECT u.created_at, cp.daily_calorie_target, cp.weight_kg
       FROM users u
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       WHERE u.id = ? LIMIT 1`,
      [clientId]
    ).catch(() => [[]]);

    const joinedAt = userRows?.[0]?.created_at || new Date().toISOString();
    const targetCalories = Number(userRows?.[0]?.daily_calorie_target) || 2200;
    const daysSinceJoining = Math.max(
      1,
      Math.floor((Date.now() - new Date(joinedAt).getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    // Total meals & workouts logged since joining
    const [mealTotal] = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM daily_nutrition WHERE client_id = ?`,
      [clientId]
    ).catch(() => [[{ cnt: 0 }]]);

    const [workoutTotal] = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM workout_completions WHERE client_id = ? AND exercise_name = '__DAY_DONE__' AND is_completed = TRUE`,
      [clientId]
    ).catch(() => [[{ cnt: 0 }]]);

    // Last 7 days calorie trend
    const [calRows] = await db.query(
      `SELECT TO_CHAR(logged_at::date, 'YYYY-MM-DD') AS day, COALESCE(SUM(calories), 0)::float AS total
       FROM daily_nutrition
       WHERE client_id = ? AND logged_at >= (CURRENT_DATE - INTERVAL '6 days')
       GROUP BY logged_at::date
       ORDER BY logged_at::date ASC`,
      [clientId]
    ).catch(() => [[]]);

    const calMap = {};
    (calRows || []).forEach((r) => { calMap[r.day] = Math.round(Number(r.total) || 0); });

    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const calories7d = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      calories7d.push({
        date: iso,
        label: dayLabels[d.getDay()],
        calories: calMap[iso] || 0,
      });
    }

    // Last 4 weeks completed workout days
    const [wkRows] = await db.query(
      `SELECT TO_CHAR(week_start, 'YYYY-MM-DD') AS wk, COUNT(*)::int AS cnt
       FROM workout_completions
       WHERE client_id = ? AND exercise_name = '__DAY_DONE__' AND is_completed = TRUE
         AND week_start >= (CURRENT_DATE - INTERVAL '28 days')
       GROUP BY week_start
       ORDER BY week_start ASC`,
      [clientId]
    ).catch(() => [[]]);

    const wkMap = {};
    (wkRows || []).forEach((r) => { wkMap[r.wk] = Number(r.cnt) || 0; });

    const workouts4w = [];
    for (let w = 3; w >= 0; w--) {
      const d = new Date();
      const day = d.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      d.setDate(d.getDate() + diffToMon - w * 7);
      const iso = d.toISOString().split('T')[0];
      workouts4w.push({
        week_start: iso,
        label: w === 0 ? 'This Wk' : `W-${w}`,
        count: wkMap[iso] || 0,
      });
    }

    // Weight trend since joining
    const [wtRows] = await db.query(
      `SELECT TO_CHAR(recorded_at::date, 'YYYY-MM-DD') AS day, weight_kg::float AS weight_kg
       FROM client_health_metrics
       WHERE client_id = ? AND weight_kg IS NOT NULL
       ORDER BY recorded_at ASC
       LIMIT 12`,
      [clientId]
    ).catch(() => [[]]);

    let weightTrend = (wtRows || []).map((r) => ({
      date: r.day,
      weight_kg: Number(r.weight_kg),
    }));

    if (weightTrend.length === 0 && userRows?.[0]?.weight_kg) {
      weightTrend = [{ date: new Date().toISOString().split('T')[0], weight_kg: Number(userRows[0].weight_kg) }];
    }

    const weightChangeKg = weightTrend.length >= 2
      ? Number((weightTrend[weightTrend.length - 1].weight_kg - weightTrend[0].weight_kg).toFixed(1))
      : null;

    return res.json({
      joined_at: joinedAt,
      days_since_joining: daysSinceJoining,
      total_workouts: workoutTotal?.[0]?.cnt || 0,
      total_meals: mealTotal?.[0]?.cnt || 0,
      daily_calorie_target: targetCalories,
      weight_change_kg: weightChangeKg,
      calories_7d: calories7d,
      workouts_4w: workouts4w,
      weight_trend: weightTrend,
    });
  } catch (err) {
    console.error(`[getProgressSummary Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load progress summary' });
  }
};

const getVitals = async (req, res) => {
  try {
    const clientId = await resolveAuthorizedClient(req);
    if (clientId === null) return res.status(401).json({ message: 'Unauthorized session' });
    if (clientId === undefined) return res.status(403).json({ message: 'Forbidden' });

    const [rows] = await db.query(
      `SELECT TO_CHAR(recorded_date, 'YYYY-MM-DD') AS recorded_date,
              steps, heart_rate_bpm, sleep_hours::float AS sleep_hours,
              calories_burned, spo2_pct::float AS spo2_pct, source, synced_at
       FROM client_vitals
       WHERE client_id = ?
       ORDER BY recorded_date DESC
       LIMIT 7`,
      [clientId]
    );

    const history = rows || [];
    const latest = history[0] || null;
    return res.json({
      client_id: clientId,
      latest,
      history,
    });
  } catch (err) {
    console.error(`[getVitals Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load health vitals' });
  }
};

const upsertVitals = async (req, res) => {
  try {
    const clientId = req.user?.id;
    if (!clientId) return res.status(401).json({ message: 'Unauthorized session' });

    const recordedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.recorded_date || ''))
      ? req.body.recorded_date
      : new Date().toISOString().split('T')[0];

    const steps = req.body?.steps !== undefined && req.body?.steps !== '' ? Math.max(0, parseInt(req.body.steps, 10) || 0) : null;
    const heartRate = req.body?.heart_rate_bpm !== undefined && req.body?.heart_rate_bpm !== '' ? Math.max(0, parseInt(req.body.heart_rate_bpm, 10) || 0) : null;
    const sleepHours = req.body?.sleep_hours !== undefined && req.body?.sleep_hours !== '' ? Math.max(0, parseFloat(req.body.sleep_hours) || 0) : null;
    const caloriesBurned = req.body?.calories_burned !== undefined && req.body?.calories_burned !== '' ? Math.max(0, parseInt(req.body.calories_burned, 10) || 0) : null;
    const spo2Pct = req.body?.spo2_pct !== undefined && req.body?.spo2_pct !== '' ? Math.min(100, Math.max(0, parseFloat(req.body.spo2_pct) || 0)) : null;

    const allowedSources = ['Manual', 'Health Connect', 'Google Fit', 'Apple Health', 'Smartwatch'];
    const rawSource = String(req.body?.source || 'Manual').trim();
    const source = allowedSources.includes(rawSource) ? rawSource : 'Manual';

    await db.query(
      `INSERT INTO client_vitals (client_id, recorded_date, steps, heart_rate_bpm, sleep_hours, calories_burned, spo2_pct, source, synced_at)
       VALUES (?, ?::date, ?, ?, ?, ?, ?, ?, NOW())
       ON CONFLICT (client_id, recorded_date) DO UPDATE SET
         steps = COALESCE(EXCLUDED.steps, client_vitals.steps),
         heart_rate_bpm = COALESCE(EXCLUDED.heart_rate_bpm, client_vitals.heart_rate_bpm),
         sleep_hours = COALESCE(EXCLUDED.sleep_hours, client_vitals.sleep_hours),
         calories_burned = COALESCE(EXCLUDED.calories_burned, client_vitals.calories_burned),
         spo2_pct = COALESCE(EXCLUDED.spo2_pct, client_vitals.spo2_pct),
         source = EXCLUDED.source,
         synced_at = NOW()
       RETURNING id`,
      [clientId, recordedDate, steps, heartRate, sleepHours, caloriesBurned, spo2Pct, source]
    );

    return res.json({
      success: true,
      message: 'Health vitals updated successfully.',
      recorded_date: recordedDate,
      source,
    });
  } catch (err) {
    console.error(`[upsertVitals Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to save health vitals' });
  }
};

module.exports = {
  getProgressSummary,
  getVitals,
  upsertVitals,
};
