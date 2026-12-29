// macromate-backend/routes/exerciseRoutes.js
// Shared exercise library endpoints (921+ exercises with start/end form images & muscle metadata)
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { protect } = require('../middlewares/authMiddleware');

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

function formatExerciseRow(row) {
  if (!row) return null;
  const images = parseJsonArray(row.images);
  const secondaryMuscles = parseJsonArray(row.secondary_muscles);
  return {
    id: row.id,
    name: row.name,
    muscle_group: row.muscle_group || 'Full Body',
    secondary_muscles: secondaryMuscles,
    equipment: row.equipment || 'Bodyweight',
    difficulty: row.difficulty || null,
    category: row.category || null,
    force: row.force || null,
    mechanic: row.mechanic || null,
    media_url: row.media_url || images[0] || null,
    images,
    instructions: row.instructions || '',
  };
}

// GET /api/exercises?q=&muscle=&equipment=&limit=40
router.get('/', protect, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const muscle = String(req.query.muscle || '').trim().toLowerCase();
    const equipment = String(req.query.equipment || '').trim().toLowerCase();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);

    const where = [];
    const params = [];

    if (q) {
      where.push(`(LOWER(name) LIKE ? OR LOWER(muscle_group) LIKE ? OR LOWER(COALESCE(equipment, '')) LIKE ?)`);
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (muscle && muscle !== 'all') {
      where.push(`LOWER(muscle_group) LIKE ?`);
      params.push(`%${muscle}%`);
    }
    if (equipment && equipment !== 'all') {
      where.push(`LOWER(COALESCE(equipment, '')) LIKE ?`);
      params.push(`%${equipment}%`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const orderSql = q
      ? `ORDER BY CASE WHEN LOWER(name) = ? THEN 1 WHEN LOWER(name) LIKE ? THEN 2 ELSE 3 END, CASE WHEN media_url IS NOT NULL THEN 0 ELSE 1 END, name ASC`
      : `ORDER BY CASE WHEN media_url IS NOT NULL THEN 0 ELSE 1 END, name ASC`;

    if (q) {
      params.push(q, `${q}%`);
    }
    params.push(limit);

    const [rows] = await db.query(
      `SELECT id, name, muscle_group, secondary_muscles, equipment, difficulty, category, force, mechanic, media_url, images, instructions
       FROM exercise_table
       ${whereSql}
       ${orderSql}
       LIMIT ?`,
      params
    );

    return res.json({
      count: (rows || []).length,
      data: (rows || []).map(formatExerciseRow),
    });
  } catch (err) {
    console.error(`[GET /api/exercises Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to load exercise library' });
  }
});

// GET /api/exercises/lookup?name=Barbell+Bench+Press
router.get('/lookup', protect, async (req, res) => {
  try {
    const rawName = String(req.query.name || '').trim();
    if (!rawName) {
      return res.status(400).json({ message: 'Exercise name is required' });
    }
    const norm = rawName.toLowerCase();
    const firstWords = norm.split(/\s+/).slice(0, 2).join(' ');

    const [rows] = await db.query(
      `SELECT id, name, muscle_group, secondary_muscles, equipment, difficulty, category, force, mechanic, media_url, images, instructions
       FROM exercise_table
       WHERE LOWER(name) = ?
          OR LOWER(name) LIKE ?
          OR LOWER(name) LIKE ?
       ORDER BY
         CASE
           WHEN LOWER(name) = ? THEN 1
           WHEN LOWER(name) LIKE ? THEN 2
           ELSE 3
         END,
         CASE WHEN media_url IS NOT NULL THEN 0 ELSE 1 END,
         LENGTH(name) ASC
       LIMIT 1`,
      [norm, `%${norm}%`, `%${firstWords}%`, norm, `${norm}%`]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: 'Exercise details not found in library', data: null });
    }

    return res.json({ data: formatExerciseRow(rows[0]) });
  } catch (err) {
    console.error(`[GET /api/exercises/lookup Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to lookup exercise' });
  }
});

module.exports = router;
