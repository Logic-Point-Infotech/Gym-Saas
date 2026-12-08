// macromate-backend/controllers/integrationController.js
const db = require('../config/db');
const crypto = require('crypto');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

// 1. RECRUIT MEMBER / TRAINER (POST /api/integration/gym/recruit)
const recruitMemberIntegration = async (req, res, next) => {
  const memberId = req.body.memberId || req.body.member_id;
  const expectedRole = req.body.expectedRole || req.body.expected_role || req.body.role;

  const cleanMemberId = (memberId || '').trim().toUpperCase();
  const cleanExpectedRole = (expectedRole || '').trim().toUpperCase();
  const derivedGymId = req.integration?.gym_id;

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!cleanMemberId) {
    return res.status(400).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Permanent memberId is required for recruitment'
    });
  }

  if (cleanExpectedRole && !['CLIENT', 'TRAINER'].includes(cleanExpectedRole)) {
    return res.status(400).json({
      success: false,
      ok: false,
      status: "error",
      message: "Invalid expectedRole. Must be 'CLIENT' or 'TRAINER'"
    });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Verify canonical Gym pre-exists in gyms table
    const [gymRows] = await connection.query('SELECT id FROM gyms WHERE id = ? AND status = \'ACTIVE\'', [derivedGymId]);
    if (!gymRows || gymRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        ok: false,
        status: "error",
        message: `Invalid Gym ID: Gym '${derivedGymId}' does not exist in database.`
      });
    }

    // Atomic locking on users table
    const [users] = await connection.query(
      'SELECT id, name, email, role, member_id, gym_id, status, phone, avatar_url FROM users WHERE UPPER(TRIM(member_id)) = ? FOR UPDATE',
      [cleanMemberId]
    );

    if (!users || users.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        ok: false,
        status: "error",
        message: `No member found with Member ID '${cleanMemberId}'`
      });
    }

    const user = users[0];
    const userRole = (user.role || 'CLIENT').toUpperCase();

    // Check account status
    if (user.status && user.status.toUpperCase() !== 'ACTIVE') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        ok: false,
        status: "error",
        message: `Member account '${cleanMemberId}' is ${user.status}. Cannot recruit inactive accounts.`,
        userRole,
        role: userRole
      });
    }

    // Role mismatch check
    if (cleanExpectedRole && userRole !== cleanExpectedRole) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        ok: false,
        status: "error",
        message: `Role mismatch: Member ID '${cleanMemberId}' belongs to a ${userRole}, but expected role is ${cleanExpectedRole}.`,
        userRole,
        role: userRole,
        expectedRole: cleanExpectedRole
      });
    }

    const memberObj = {
      id: user.id,
      userId: user.id,
      user_id: user.id,
      clientId: user.id,
      client_id: user.id,
      name: user.name,
      email: user.email,
      role: userRole,
      memberId: user.member_id,
      member_id: user.member_id,
      gymId: derivedGymId,
      gym_id: derivedGymId,
      phone: user.phone || '',
      avatarUrl: user.avatar_url || ''
    };

    // Idempotency check: Already recruited in exact same gym
    if (user.gym_id === derivedGymId) {
      await connection.commit();
      return res.status(200).json({
        success: true,
        ok: true,
        status: "success",
        code: 200,
        recruited: true,
        isNewRecruit: false,
        message: `Member '${user.name}' (${userRole}) successfully recruited into Gym '${derivedGymId}'`,
        userRole,
        role: userRole,
        memberId: user.member_id,
        member_id: user.member_id,
        gymId: derivedGymId,
        gym_id: derivedGymId,
        userId: user.id,
        user_id: user.id,
        clientId: user.id,
        client_id: user.id,
        member: memberObj,
        user: memberObj,
        client: memberObj,
        data: memberObj
      });
    }

    // Multi-gym conflict check: Active in another gym
    if (user.gym_id && user.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        ok: false,
        status: "error",
        message: `Member '${cleanMemberId}' is currently active in another gym ('${user.gym_id}'). Disassociate from previous gym first.`,
        userRole,
        role: userRole,
        currentGymId: user.gym_id
      });
    }

    // Associate user with Gym ID
    await connection.query(
      'UPDATE users SET gym_id = ?, updated_at = NOW() WHERE id = ?',
      [derivedGymId, user.id]
    );

    // History & Audit Logging inside transaction
    const assocId = 'assoc_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');

    try {
      await connection.query(
        `INSERT INTO gym_associations_history (id, user_id, gym_id, role, joined_at, status)
         VALUES (?, ?, ?, ?, NOW(), 'ACTIVE')`,
        [assocId, user.id, derivedGymId, userRole]
      );
    } catch (assocErr) {
      console.warn(`[Gym Association History Warning] ${assocErr.message}`);
    }

    try {
      await connection.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())`,
        [
          auditId,
          req.integration?.admin_id || 'admin_integration',
          derivedGymId,
          `RECRUIT_${userRole}`,
          user.id,
          JSON.stringify({ memberId: user.member_id, name: user.name, role: userRole })
        ]
      );
    } catch (auditErr) {
      console.warn(`[Admin Audit Log Warning] ${auditErr.message}`);
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      ok: true,
      status: "success",
      code: 200,
      recruited: true,
      isNewRecruit: true,
      message: `Member '${user.name}' (${userRole}) successfully recruited into Gym '${derivedGymId}'`,
      userRole,
      role: userRole,
      memberId: user.member_id,
      member_id: user.member_id,
      gymId: derivedGymId,
      gym_id: derivedGymId,
      userId: user.id,
      user_id: user.id,
      clientId: user.id,
      client_id: user.id,
      member: memberObj,
      user: memberObj,
      client: memberObj,
      data: memberObj
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[recruitMemberIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Failed to complete member recruitment on backend'
    });
  } finally {
    connection.release();
  }
};

// 2. DISASSOCIATE MEMBER (POST /api/integration/gym/disassociate)
const disassociateMemberIntegration = async (req, res, next) => {
  const memberId = req.body.memberId || req.body.member_id;
  const cleanMemberId = (memberId || '').trim().toUpperCase();
  const derivedGymId = req.integration?.gym_id;

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!cleanMemberId) {
    return res.status(400).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Permanent memberId is required for disassociation'
    });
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
      return res.status(404).json({
        success: false,
        ok: false,
        status: "error",
        message: `No member found with Member ID '${cleanMemberId}'`
      });
    }

    const user = users[0];
    const userRole = (user.role || 'CLIENT').toUpperCase();

    // Verify requesting gym owns current association
    if (user.gym_id && user.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        ok: false,
        status: "error",
        message: `Unauthorized: Member '${cleanMemberId}' belongs to a different gym ('${user.gym_id}').`,
        userRole,
        role: userRole
      });
    }

    // Clear active gym association while preserving global account & historical data
    await connection.query(
      'UPDATE users SET gym_id = NULL, updated_at = NOW() WHERE id = ?',
      [user.id]
    );

    // History & Audit Logging inside transaction
    try {
      await connection.query(
        `UPDATE gym_associations_history
         SET left_at = NOW(), status = 'REMOVED'
         WHERE user_id = ? AND gym_id = ? AND status = 'ACTIVE'`,
        [user.id, derivedGymId]
      );
    } catch (assocErr) {
      console.warn(`[Gym Association History Update Warning] ${assocErr.message}`);
    }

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

    const auditId = 'audit_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    try {
      await connection.query(
        `INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
         VALUES (?, ?, ?, 'DISASSOCIATE_MEMBER', ?, ?, NOW())`,
        [
          auditId,
          req.integration?.admin_id || 'admin_integration',
          derivedGymId,
          user.id,
          JSON.stringify({ memberId: user.member_id, name: user.name, role: user.role })
        ]
      );
    } catch (auditErr) {
      console.warn(`[Admin Audit Log Warning] ${auditErr.message}`);
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      ok: true,
      status: "success",
      message: `Member '${user.name}' (${user.role}) successfully disassociated. Global account and history retained.`,
      memberId: user.member_id,
      member_id: user.member_id,
      userRole,
      role: userRole
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[disassociateMemberIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Failed to disassociate member on backend'
    });
  } finally {
    connection.release();
  }
};

// 3. GET MEMBER PROFILE (GET /api/integration/members/:memberId)
const getMemberProfileIntegration = async (req, res, next) => {
  const memberIdParam = req.params.memberId;
  const cleanMemberId = (memberIdParam || '').trim().toUpperCase();
  const derivedGymId = req.integration?.gym_id;

  if (!cleanMemberId) {
    return res.status(400).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Member ID parameter is required'
    });
  }

  try {
    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.role, u.member_id as "memberId", u.gym_id as "gymId",
              u.phone, u.avatar_url as "avatarUrl", u.status, u.created_at as "createdAt",
              cp.age, cp.gender, cp.height_cm as "heightCm", cp.weight_kg as "weightKg",
              cp.bmi, cp.fitness_goal as "fitnessGoal", cp.dietary_preference as "dietaryPreference",
              tp.specialization, tp.experience_years as "experienceYears", tp.bio
       FROM users u
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
       WHERE UPPER(TRIM(u.member_id)) = ? AND u.gym_id = ?`,
      [cleanMemberId, derivedGymId]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({
        success: false,
        ok: false,
        status: "error",
        message: `Member with ID '${cleanMemberId}' not found in this gym.`
      });
    }

    const member = rows[0];
    const userRole = (member.role || 'CLIENT').toUpperCase();

    const memberObj = {
      id: member.id,
      userId: member.id,
      user_id: member.id,
      clientId: member.id,
      client_id: member.id,
      name: member.name,
      email: member.email,
      role: userRole,
      memberId: member.memberId,
      member_id: member.memberId,
      gymId: member.gymId || null,
      gym_id: member.gymId || null,
      phone: member.phone || '',
      avatarUrl: member.avatarUrl || '',
      status: member.status || 'ACTIVE',
      createdAt: member.createdAt,
      // Client specific fields
      age: member.age || null,
      gender: member.gender || null,
      heightCm: member.heightCm || null,
      weightKg: member.weightKg || null,
      bmi: member.bmi || null,
      fitnessGoal: member.fitnessGoal || null,
      dietaryPreference: member.dietaryPreference || null,
      // Trainer specific fields
      specialization: member.specialization || null,
      experienceYears: member.experienceYears || null,
      bio: member.bio || null
    };

    return res.json({
      success: true,
      ok: true,
      status: "success",
      userRole,
      role: userRole,
      memberId: member.memberId,
      member_id: member.memberId,
      gymId: member.gymId || null,
      gym_id: member.gymId || null,
      userId: member.id,
      user_id: member.id,
      clientId: member.id,
      client_id: member.id,
      member: memberObj,
      user: memberObj,
      client: memberObj,
      data: memberObj
    });
  } catch (err) {
    console.error(`[getMemberProfileIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      ok: false,
      status: "error",
      message: 'Failed to retrieve member profile'
    });
  }
};

module.exports = {
  recruitMemberIntegration,
  disassociateMemberIntegration,
  getMemberProfileIntegration
};
