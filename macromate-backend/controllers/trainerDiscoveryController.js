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
             COALESCE(tp.experience_years, 0) as experience_years,
             COALESCE(tp.bio, '') as bio,
             tp.rating
      FROM users u
      LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
      WHERE UPPER(u.role) = 'TRAINER'
    `;
    let params = [];

    if (gym_id) {
      queryStr += ' AND u.gym_id = ?';
      params.push(gym_id);
    }

    if (specialization && specialization.trim() && specialization.trim().toLowerCase() !== 'all') {
      queryStr += ' AND LOWER(COALESCE(tp.specialization, \'\')) LIKE ?';
      params.push(`%${specialization.trim().toLowerCase()}%`);
    }

    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      queryStr += ' AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.member_id) LIKE ? OR LOWER(COALESCE(tp.specialization, \'\')) LIKE ?)';
      params.push(q, q, q, q);
    }

    queryStr += ' ORDER BY u.created_at DESC';

    const [rows] = await db.query(queryStr, params);

    const formatted = (rows || []).map(t => ({
      ...t,
      title: t.specialization ? `${t.specialization} Coach` : 'Personal Trainer',
      rating: t.rating ?? null,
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
              COALESCE(tp.experience_years, 0) as experience_years,
              COALESCE(tp.bio, '') as bio,
              tp.rating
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
          title: t.specialization ? `${t.specialization} Coach` : 'Personal Trainer',
          rating: t.rating ?? null,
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

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [trainerUser] = await connection.query(
      "SELECT id, name, gym_id FROM users WHERE (id = ? OR UPPER(member_id) = ?) AND UPPER(role) = 'TRAINER'",
      [trainerId, trainerId.toUpperCase()]
    );

    if (!trainerUser || trainerUser.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Trainer account not found' });
    }

    const [clientUser] = await connection.query(
      "SELECT id, gym_id, role FROM users WHERE id = ?",
      [userId]
    );
    if (!clientUser || clientUser.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Client account not found' });
    }

    const clientGymId = clientUser[0].gym_id;
    const trainerGymId = trainerUser[0].gym_id;
    if (!clientGymId || !trainerGymId || clientGymId !== trainerGymId) {
      await connection.rollback();
      return res.status(400).json({
        message: 'Cross-gym assignment rejected: both you and your trainer must belong to the same recruited gym.'
      });
    }

    const actualTrainerId = trainerUser[0].id;

    // Deactivate previous active allocations for this client
    try {
      await connection.query(
        'UPDATE trainer_allocations SET is_active = FALSE, unallocated_at = NOW() WHERE client_id = ? AND is_active = TRUE',
        [userId]
      );
    } catch (deactErr) {}

    // Insert or reactivate existing (trainer_id, client_id) allocation row
    // Postgres enforces UNIQUE(trainer_id, client_id), so re-selecting a former trainer must UPSERT.
    const allocationId = 'ta_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const [upsertRows] = await connection.query(
      `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active, allocated_at, unallocated_at)
       VALUES (?, ?, ?, TRUE, NOW(), NULL)
       ON CONFLICT (trainer_id, client_id)
       DO UPDATE SET is_active = TRUE, allocated_at = NOW(), unallocated_at = NULL
       RETURNING id`,
      [allocationId, actualTrainerId, userId]
    );
    const finalAllocationId = (upsertRows && upsertRows[0]?.id) || allocationId;

    await connection.commit();

    return res.status(201).json({
      id: finalAllocationId,
      message: `Personal Trainer '${trainerUser[0].name}' assigned successfully!`,
      status: 'assigned',
      trainer_id: actualTrainerId,
      trainer_name: trainerUser[0].name
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[requestTrainerAssignment Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to assign personal trainer' });
  } finally {
    connection.release();
  }
};

const unassignTrainer = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Deactivate active trainer allocations for this client
    const [activeAllocs] = await connection.query(
      'SELECT trainer_id FROM trainer_allocations WHERE client_id = ? AND is_active = TRUE',
      [userId]
    );
    await connection.query(
      'UPDATE trainer_allocations SET is_active = FALSE, unallocated_at = NOW() WHERE client_id = ? AND is_active = TRUE',
      [userId]
    );

    // 2. Notify trainer & record audit log for Admin Dashboard
    const [clientUser] = await connection.query('SELECT gym_id, member_id, name FROM users WHERE id = ?', [userId]);
    const gymId = (clientUser && clientUser[0]?.gym_id) ? clientUser[0].gym_id : 'gym_unassigned';

    if (Array.isArray(activeAllocs) && activeAllocs.length > 0 && activeAllocs[0].trainer_id) {
      const notifId = 'notif_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
      await connection.query(
        `INSERT INTO notifications (id, user_id, title, message, type, sent_by_id, is_read, created_at)
         VALUES (?, ?, ?, ?, 'trainer_unlinked', ?, FALSE, NOW())`,
        [
          notifId,
          activeAllocs[0].trainer_id,
          'Client Disconnected',
          `${clientUser?.[0]?.name || 'A client'} has disconnected from your coaching.`,
          userId,
        ]
      ).catch(() => {});
    }

    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await connection.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, 'UNASSIGN_TRAINER', ?, ?, NOW())`,
        [
          auditId,
          userId,
          gymId,
          userId,
          JSON.stringify({ member_id: clientUser[0]?.member_id, name: clientUser[0]?.name })
        ]
      );
    } catch (auditErr) {}

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Trainer unassigned successfully. You can now choose another trainer from your gym.'
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[unassignTrainer Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to unassign trainer' });
  } finally {
    connection.release();
  }
};

module.exports = {
  getTrainers,
  getTrainerById,
  requestTrainerAssignment,
  unassignTrainer
};
