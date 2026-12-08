// macromate-backend/controllers/recruitmentController.js
const db = require('../config/db');
const crypto = require('crypto');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

// --- RECRUIT CLIENT OR TRAINER BY PERMANENT MEMBER ID ---
const recruitMember = async (req, res, next) => {
  const { member_id, gym_id, expected_role } = req.body;
  const cleanMemberId = (member_id || '').trim().toUpperCase();
  const cleanGymId = (req.user?.gym_id || gym_id || '').trim();
  const cleanExpectedRole = (expected_role || '').trim().toUpperCase();

  // 1. Validate required inputs & explicit role allowlist
  if (!cleanMemberId) {
    return res.status(400).json({ message: 'Permanent Member ID is required for recruitment' });
  }

  if (!cleanGymId) {
    return res.status(400).json({ message: 'Gym ID is required for recruitment. Please specify gym_id or authenticate as a Gym Admin bound to a gym.' });
  }

  if (cleanExpectedRole && !['CLIENT', 'TRAINER'].includes(cleanExpectedRole)) {
    return res.status(400).json({ message: "Invalid expected_role. Must be 'CLIENT' or 'TRAINER'" });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 2. Verify that canonical Gym record pre-exists in gyms table
    const [gymRows] = await connection.query('SELECT id FROM gyms WHERE id = ? AND status = \'ACTIVE\'', [cleanGymId]);
    if (!gymRows || gymRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: `Invalid Gym ID: Gym '${cleanGymId}' does not exist in database.` });
    }

    // 3. Atomic lock & lookup on users table
    const [users] = await connection.query(
      'SELECT id, name, email, role, member_id, gym_id FROM users WHERE UPPER(TRIM(member_id)) = ? FOR UPDATE',
      [cleanMemberId]
    );

    if (!users || users.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: `No user found with Member ID '${cleanMemberId}'` });
    }

    const user = users[0];
    const userRole = (user.role || '').toUpperCase();

    // 4. Strict Role Mismatch Validation
    if (cleanExpectedRole && userRole !== cleanExpectedRole) {
      await connection.rollback();
      return res.status(400).json({
        message: `Role mismatch: Account '${cleanMemberId}' belongs to a ${userRole}, but expected role is ${cleanExpectedRole}. Please use ${userRole.toLowerCase()} recruitment.`
      });
    }

    // 5. Idempotency Check: Already recruited in the exact same gym
    if (user.gym_id === cleanGymId) {
      await connection.commit();
      return res.status(200).json({
        message: `User '${user.name}' (${userRole}) is already recruited into Gym '${cleanGymId}'`,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: userRole,
          member_id: user.member_id,
          gym_id: cleanGymId,
        },
      });
    }

    // 6. Multi-Gym Conflict Check: Active in another gym
    if (user.gym_id && user.gym_id !== cleanGymId) {
      await connection.rollback();
      return res.status(409).json({
        message: `Member '${cleanMemberId}' is currently active in another gym ('${user.gym_id}'). The member must be removed from their previous gym before recruitment.`
      });
    }

    // 7. Associate user with the Gym ID
    await connection.query(
      'UPDATE users SET gym_id = ?, updated_at = NOW() WHERE id = ?',
      [cleanGymId, user.id]
    );

    // 8. Insert historical association entry in gym_associations_history
    const assocId = 'assoc_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await connection.query(
        `INSERT INTO gym_associations_history (id, user_id, gym_id, role, joined_at, status)
         VALUES (?, ?, ?, ?, NOW(), 'ACTIVE')`,
        [assocId, user.id, cleanGymId, userRole]
      );
    } catch (assocErr) {
      console.warn(`[Gym Association History Warning] ${assocErr.message}`);
    }

    // 9. Record audit log in admin_audit_logs
    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await connection.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())`,
        [
          auditId,
          req.user?.id || 'admin_system',
          cleanGymId,
          `RECRUIT_${userRole}`,
          user.id,
          JSON.stringify({ member_id: user.member_id, name: user.name, role: userRole })
        ]
      );
    } catch (auditErr) {
      console.warn(`[Admin Audit Log Warning] ${auditErr.message}`);
    }

    await connection.commit();

    return res.status(200).json({
      message: `User '${user.name}' (${userRole}) successfully recruited into Gym '${cleanGymId}'`,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: userRole,
        member_id: user.member_id,
        gym_id: cleanGymId,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[Recruit Member Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to complete recruitment operation on database' });
  } finally {
    connection.release();
  }
};

// --- REMOVE MEMBER / TRAINER FROM GYM (DEACTIVATE OPERATIONAL ACCESS) ---
const removeMember = async (req, res, next) => {
  const { member_id, gym_id } = req.body;
  const cleanMemberId = (member_id || '').trim().toUpperCase();
  const cleanGymId = (req.user?.gym_id || gym_id || '').trim();

  if (!cleanMemberId) {
    return res.status(400).json({ message: 'Permanent Member ID is required for removal' });
  }

  if (!cleanGymId) {
    return res.status(400).json({ message: 'Gym ID is required for removal. Please specify gym_id or authenticate as a Gym Admin bound to a gym.' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [users] = await connection.query(
      'SELECT id, name, email, role, member_id, gym_id FROM users WHERE UPPER(TRIM(member_id)) = ? FOR UPDATE',
      [cleanMemberId]
    );

    if (!users || users.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: `No user found with Member ID '${cleanMemberId}'` });
    }

    const user = users[0];

    // 1. Verify Admin Authorization over member's current gym
    if (user.gym_id && user.gym_id !== cleanGymId && req.user?.gym_id) {
      await connection.rollback();
      return res.status(403).json({ message: 'Unauthorized: Cannot remove a member belonging to another gym.' });
    }

    // 2. Clear active gym association while preserving global account & history
    await connection.query(
      'UPDATE users SET gym_id = NULL, updated_at = NOW() WHERE id = ?',
      [user.id]
    );

    // 3. Mark gym_associations_history left_at timestamp & REMOVED status
    try {
      await connection.query(
        `UPDATE gym_associations_history
         SET left_at = NOW(), status = 'REMOVED'
         WHERE user_id = ? AND gym_id = ? AND status = 'ACTIVE'`,
        [user.id, cleanGymId]
      );
    } catch (assocErr) {
      console.warn(`[Gym Association History Update Warning] ${assocErr.message}`);
    }

    // 4. Deactivate active trainer allocations
    try {
      await connection.query(
        `UPDATE trainer_allocations
         SET is_active = FALSE, unallocated_at = NOW()
         WHERE (client_id = ? OR trainer_id = ?) AND is_active = TRUE`,
        [user.id, user.id]
      );
    } catch (allocErr) {
      console.warn(`[Trainer Allocation Deactivation Warning] ${allocErr.message}`);
    }

    // 5. Record audit log in admin_audit_logs
    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await connection.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, 'REMOVE_MEMBER', ?, ?, NOW())`,
        [
          auditId,
          req.user?.id || 'admin_system',
          cleanGymId,
          user.id,
          JSON.stringify({ member_id: user.member_id, name: user.name, role: user.role })
        ]
      );
    } catch (auditErr) {
      console.warn(`[Admin Audit Log Warning] ${auditErr.message}`);
    }

    await connection.commit();

    return res.status(200).json({
      message: `User '${user.name}' (${user.role}) successfully removed from Gym. Historical records retained.`,
      user: {
        id: user.id,
        name: user.name,
        member_id: user.member_id,
        gym_id: null,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[Remove Member Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to remove member from gym' });
  } finally {
    connection.release();
  }
};

module.exports = {
  recruitMember,
  removeMember,
};
