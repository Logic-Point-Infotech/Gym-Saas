// macromate-backend/controllers/trainerDiscoveryController.js
const db = require('../config/db');
const crypto = require('crypto');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

const getTrainers = async (req, res, next) => {
  try {
    const { specialization, search, gym_id } = req.query;
    let queryStr = `
      SELECT u.id, u.name, u.email, u.member_id as trainer_id, u.gym_id,
             COALESCE(tp.specialization, 'Hypertrophy & Strength') as specialization,
             COALESCE(tp.experience_years, 5) as experience_years,
             COALESCE(tp.bio, 'Experienced personal coach') as bio
      FROM users u
      LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
      WHERE UPPER(u.role) = 'TRAINER'
    `;
    let params = [];

    if (gym_id) {
      queryStr += ' AND u.gym_id = ?';
      params.push(gym_id);
    }

    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      queryStr += ' AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.member_id) LIKE ?)';
      params.push(q, q, q);
    }

    queryStr += ' ORDER BY u.created_at DESC';

    const [rows] = await db.query(queryStr, params);

    const formatted = (rows || []).map(t => ({
      ...t,
      title: 'Certified Master Trainer',
      rating: 4.9,
    }));

    return res.json({ count: formatted.length, data: formatted });
  } catch (err) {
    console.error(`[getTrainers Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to fetch trainers list', count: 0, data: [] });
  }
};

const getTrainerById = async (req, res, next) => {
  try {
    const trainerIdentifier = req.params.id;
    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.member_id as trainer_id, u.gym_id,
              COALESCE(tp.specialization, 'Hypertrophy & Strength') as specialization,
              COALESCE(tp.experience_years, 5) as experience_years,
              COALESCE(tp.bio, 'Experienced personal coach') as bio
       FROM users u
       LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
       WHERE UPPER(u.role) = 'TRAINER' AND (u.id = ? OR UPPER(u.member_id) = ?)`,
      [trainerIdentifier, trainerIdentifier.toUpperCase()]
    );

    if (rows && rows.length > 0) {
      const t = rows[0];
      return res.json({
        data: {
          ...t,
          title: 'Certified Master Trainer',
          rating: 4.9,
        }
      });
    }

    return res.status(404).json({ message: 'Trainer profile not found' });
  } catch (err) {
    console.error(`[getTrainerById Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to fetch trainer profile' });
  }
};

const requestTrainerAssignment = async (req, res, next) => {
  const trainerId = req.params.id;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  try {
    const allocationId = generateCuid();

    try {
      await db.query(
        `INSERT INTO trainer_allocations (id, trainer_id, client_id)
         VALUES (?, ?, ?)`,
        [allocationId, trainerId, userId]
      );
    } catch (allocErr) {
      const [resIns] = await db.query(
        `INSERT INTO trainer_allocations (trainer_id, client_id)
         VALUES (?, ?)`,
        [trainerId, userId]
      );
      const insertedId = resIns.insertId || allocationId;
      return res.status(201).json({
        id: insertedId,
        message: 'Personal Trainer assigned successfully in database!',
        status: 'assigned',
        trainer_id: trainerId
      });
    }

    return res.status(201).json({
      id: allocationId,
      message: 'Personal Trainer assigned successfully in database!',
      status: 'assigned',
      trainer_id: trainerId
    });
  } catch (err) {
    console.error(`[requestTrainerAssignment Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to assign personal trainer' });
  }
};

module.exports = {
  getTrainers,
  getTrainerById,
  requestTrainerAssignment
};
