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

function normalizeLookupTokens(rawName) {
  const cleaned = String(rawName || '')
    .toLowerCase()
    .replace(/[-_]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleaned.split(' ').filter(Boolean).map((w) => {
    // Simple plural stripping for exercise names (deadlifts -> deadlift, rows -> row, squats -> squat)
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) {
      return w.slice(0, -1);
    }
    return w;
  });

  return {
    cleaned,
    compact: cleaned.replace(/\s+/g, ''),
    words,
    singularJoined: words.join(' '),
  };
}

// GET /api/exercises/lookup?name=Barbell+Bench+Press
router.get('/lookup', protect, async (req, res) => {
  try {
    const rawName = String(req.query.name || '').trim();
    if (!rawName) {
      return res.status(400).json({ message: 'Exercise name is required' });
    }

    const { cleaned, compact, words, singularJoined } = normalizeLookupTokens(rawName);
    const norm = rawName.toLowerCase();

    // Always prefer rows WITH images (media_url IS NOT NULL) and standard gym equipment
    const [rows] = await db.query(
      `SELECT id, name, muscle_group, secondary_muscles, equipment, difficulty, category, force, mechanic, media_url, images, instructions
       FROM exercise_table
       WHERE media_url IS NOT NULL`
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: 'Exercise details not found in library', data: null });
    }

    const scored = [];
    for (const row of rows) {
      const rn = String(row.name || '').toLowerCase();
      const rNorm = rn.replace(/[-_]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const rCompact = rNorm.replace(/\s+/g, '');
      const rWords = rNorm.split(' ').filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
      const rSingular = rWords.join(' ');
      const eq = String(row.equipment || '').toLowerCase();

      let score = 0;

      // Exact matches
      if (rn === norm || rNorm === cleaned || rCompact === compact || rSingular === singularJoined) {
        score = 100;
      } else if (words.length > 0 && words.every((w) => rWords.includes(w) || rSingular.includes(w))) {
        // Every requested word matches (e.g. "romanian deadlifts" -> "Romanian Deadlift", "dumbbell rows" -> "One-Arm Dumbbell Row")
        score = 80;
        // Prefer closer length so "Pushups" beats "Pushups (Close and Wide Hand Positions)"
        score -= Math.min(20, Math.abs(rWords.length - words.length) * 4);
      } else if (rNorm.includes(singularJoined) || rCompact.includes(compact)) {
        score = 60;
      } else {
        // Partial word overlap (only accept if at least half match)
        const hits = words.filter((w) => rWords.includes(w)).length;
        if (hits >= Math.max(1, Math.ceil(words.length * 0.6))) {
          score = 30 + hits * 10;
        }
      }

      if (score <= 0) continue;

      // Prefer standard gym equipment over obscure band/chain/cable variants
      if (eq.includes('barbell') || eq.includes('dumbbell') || eq.includes('body only') || eq.includes('bodyweight')) {
        score += 8;
      } else if (eq.includes('band') || eq.includes('chain') || eq.includes('medicine ball')) {
        score -= 10;
      }

      // Strongly prefer clean primary squat/press/row names when user asks a generic name like "Squats"
      if (singularJoined === 'squat' && rSingular.includes('full squat')) score += 12;

      scored.push({ row, score, len: row.name.length });
    }

    if (scored.length === 0) {
      return res.status(404).json({ message: 'Exercise details not found in library', data: null });
    }

    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.len - b.len));
    return res.json({ data: formatExerciseRow(scored[0].row) });
  } catch (err) {
    console.error(`[GET /api/exercises/lookup Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to lookup exercise' });
  }
});

module.exports = router;
