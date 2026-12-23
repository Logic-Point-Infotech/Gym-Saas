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
      // Find all clients linked to this trainer (if a trainer is leaving) so we can notify them
      let affectedClients = [];
      if (userRole === 'TRAINER') {
        const [linked] = await connection.query(
          'SELECT DISTINCT client_id FROM trainer_allocations WHERE trainer_id = ? AND is_active = TRUE',
          [user.id]
        );
        affectedClients = (linked || []).map(r => r.client_id).filter(Boolean);
      }

      await connection.query(
        `UPDATE trainer_allocations
         SET is_active = FALSE, unallocated_at = NOW()
         WHERE (client_id = ? OR trainer_id = ?) AND is_active = TRUE`,
        [user.id, user.id]
      );

      for (const affectedClientId of affectedClients) {
        const notifId = 'notif_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
        await connection.query(
          `INSERT INTO notifications (id, user_id, title, message, type, sent_by_id, is_read, created_at)
           VALUES (?, ?, ?, ?, 'trainer_left_gym', ?, FALSE, NOW())`,
          [
            notifId,
            affectedClientId,
            'Trainer Left Your Gym',
            `${user.name} is no longer with your gym. Please visit the Trainer tab to choose a new personal coach.`,
            req.integration?.admin_id || user.id,
          ]
        ).catch(() => {});
      }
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

    // Fetch latest active membership for client in this gym
    let activeMembershipObj = null;
    const [memRows] = await db.query(
      `SELECT "planName" as "planName", amount, start_date as "startDate", end_date as "endDate", status
       FROM memberships
       WHERE client_id = ? AND UPPER(status) = 'ACTIVE'
       ORDER BY end_date DESC NULLS LAST LIMIT 1`,
      [member.id]
    ).catch(() => [[]]);

    if (memRows && memRows.length > 0) {
      const m = memRows[0];
      activeMembershipObj = {
        planName: m.planName || 'Active Membership',
        amount: parseFloat(m.amount) || 0,
        startDate: m.startDate ? new Date(m.startDate).toISOString().split('T')[0] : null,
        endDate: m.endDate ? new Date(m.endDate).toISOString().split('T')[0] : null,
        status: (m.status || 'ACTIVE').toUpperCase()
      };
    }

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
      gymId: member.gymId || derivedGymId || null,
      gym_id: member.gymId || derivedGymId || null,
      associatedGymId: member.gymId || derivedGymId || null,
      activeMembership: activeMembershipObj,
      phone: member.phone || '',
      avatarUrl: member.avatarUrl || '',
      status: (member.status || 'ACTIVE').toUpperCase(),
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
      name: member.name,
      email: member.email,
      role: userRole,
      userRole,
      memberId: member.memberId,
      member_id: member.memberId,
      gymId: member.gymId || derivedGymId || null,
      gym_id: member.gymId || derivedGymId || null,
      associatedGymId: member.gymId || derivedGymId || null,
      activeMembership: activeMembershipObj,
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

// 4. GET PENDING CASH PAYMENT REQUESTS FOR GYM (GET /api/integration/payments/pending)
const getPendingPaymentRequestsIntegration = async (req, res) => {
  const derivedGymId = req.integration?.gym_id;

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  try {
    const [requests] = await db.query(
      `SELECT id, client_id, client_name, member_id, gym_id,
              plan_id, plan_name, plan_tier, duration_months,
              includes_trainer, trainer_id, amount, payment_method,
              payment_status, notes, created_at
       FROM membership_payment_requests
       WHERE gym_id = ? AND payment_status = 'PENDING_ADMIN_CONFIRMATION'
       ORDER BY created_at DESC`,
      [derivedGymId]
    );

    return res.json({
      success: true,
      gym_id: derivedGymId,
      count: requests ? requests.length : 0,
      data: requests || []
    });
  } catch (err) {
    console.error(`[getPendingPaymentRequestsIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve pending cash payment requests for gym'
    });
  }
};

// 5. CONFIRM CASH PAYMENT & ACTIVATE MEMBERSHIP (POST /api/integration/payments/confirm)
const confirmCashPaymentIntegration = async (req, res) => {
  const derivedGymId = req.integration?.gym_id;
  const requestId = (req.body?.payment_request_id || req.body?.requestId || req.body?.id || '').toString().trim();

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!requestId) {
    return res.status(400).json({
      success: false,
      message: 'payment_request_id parameter is required'
    });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Fetch and lock payment request row
    const [requests] = await connection.query(
      `SELECT id, client_id, client_name, member_id, gym_id,
              plan_id, plan_name, plan_tier, duration_months,
              includes_trainer, trainer_id, amount, payment_status
       FROM membership_payment_requests
       WHERE id = ? FOR UPDATE`,
      [requestId]
    );

    if (!requests || requests.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Payment request '${requestId}' not found.`
      });
    }

    const payReq = requests[0];

    // Enforce Tenant Gym Isolation
    if (payReq.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: `Unauthorized: Payment request '${requestId}' belongs to a different gym ('${payReq.gym_id}').`
      });
    }

    // Idempotency: Verify request is still pending
    if (payReq.payment_status === 'CONFIRMED') {
      await connection.commit();
      return res.status(200).json({
        success: true,
        message: 'Cash payment request is already confirmed and active.',
        payment_request_id: requestId,
        status: 'CONFIRMED'
      });
    }

    if (payReq.payment_status !== 'PENDING_ADMIN_CONFIRMATION') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot confirm payment request in status '${payReq.payment_status}'.`
      });
    }

    // 1. Mark Payment Request as CONFIRMED
    await connection.query(
      `UPDATE membership_payment_requests
       SET payment_status = 'CONFIRMED',
           verified_by_admin_id = ?,
           verified_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [req.integration?.admin_id || 'admin_gym', requestId]
    );

    // 2. Activate Client Membership in memberships table
    const startDate = new Date().toISOString().split('T')[0];
    const endDateObj = new Date();
    endDateObj.setMonth(endDateObj.getMonth() + (parseInt(payReq.duration_months) || 1));
    const endDate = endDateObj.toISOString().split('T')[0];

    const membershipId = 'mem_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const notesJson = JSON.stringify({ includes_trainer: payReq.includes_trainer === true || payReq.includes_trainer === 'true', plan_id: payReq.plan_id });

    await connection.query(
      `INSERT INTO memberships (
        id, client_id, "planName", amount, start_date, end_date, status, notes, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, 'active', ?, NOW(), NOW()
      )`,
      [
        membershipId,
        payReq.client_id,
        payReq.plan_name,
        parseFloat(payReq.amount),
        startDate,
        endDate,
        notesJson
      ]
    );

    // 3. Allocate trainer if package includes trainer and trainer_id was specified
    if (payReq.includes_trainer && payReq.trainer_id) {
      const allocId = 'ta_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
      try {
        await connection.query(
          `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active)
           VALUES (?, ?, ?, TRUE)
           ON CONFLICT (id) DO UPDATE SET is_active = TRUE`,
          [allocId, payReq.trainer_id, payReq.client_id]
        );
      } catch (allocErr) {
        console.warn(`[Confirm Cash Payment Allocation Warning] ${allocErr.message}`);
      }
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Cash payment of ₹${payReq.amount} for '${payReq.client_name}' confirmed! Client membership '${payReq.plan_name}' is now active.`,
      payment_request_id: requestId,
      status: 'CONFIRMED',
      membership_id: membershipId
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[confirmCashPaymentIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to confirm cash payment on database'
    });
  } finally {
    connection.release();
  }
};

// 6. REJECT CASH PAYMENT (POST /api/integration/payments/reject)
const rejectCashPaymentIntegration = async (req, res) => {
  const derivedGymId = req.integration?.gym_id;
  const requestId = (req.body?.payment_request_id || req.body?.requestId || req.body?.id || '').toString().trim();
  const rejectionReason = (req.body?.rejection_reason || req.body?.reason || 'Cash payment not received').toString().trim();

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!requestId) {
    return res.status(400).json({
      success: false,
      message: 'payment_request_id parameter is required'
    });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [requests] = await connection.query(
      `SELECT id, client_id, client_name, gym_id, payment_status
       FROM membership_payment_requests
       WHERE id = ? FOR UPDATE`,
      [requestId]
    );

    if (!requests || requests.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Payment request '${requestId}' not found.`
      });
    }

    const payReq = requests[0];

    // Enforce Tenant Gym Isolation
    if (payReq.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: `Unauthorized: Payment request '${requestId}' belongs to a different gym ('${payReq.gym_id}').`
      });
    }

    // Update status to REJECTED
    await connection.query(
      `UPDATE membership_payment_requests
       SET payment_status = 'REJECTED',
           rejection_reason = ?,
           verified_by_admin_id = ?,
           verified_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [rejectionReason, req.integration?.admin_id || 'admin_gym', requestId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Cash payment request '${requestId}' for '${payReq.client_name}' rejected.`,
      payment_request_id: requestId,
      status: 'REJECTED',
      rejection_reason: rejectionReason
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[rejectCashPaymentIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to reject cash payment request'
    });
  } finally {
    connection.release();
  }
};

// 7. ASSIGN TRAINER-CLIENT ALLOCATION (POST /api/integration/allocations/assign)
const assignTrainerAllocationIntegration = async (req, res) => {
  const derivedGymId = req.integration?.gym_id;
  const trainerMemberId = (req.body?.trainerMemberId || req.body?.trainer_member_id || req.body?.trainerId || req.body?.trainer_id || '').toString().trim();
  const clientMemberId = (req.body?.clientMemberId || req.body?.client_member_id || req.body?.clientId || req.body?.client_id || '').toString().trim();

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!trainerMemberId || !clientMemberId) {
    return res.status(400).json({
      success: false,
      message: 'Both trainerMemberId and clientMemberId are required for trainer allocation.'
    });
  }

  const cleanTrainerMemberId = trainerMemberId.toUpperCase();
  const cleanClientMemberId = clientMemberId.toUpperCase();

  if (cleanTrainerMemberId === cleanClientMemberId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid allocation: Trainer and Client cannot be the same account.'
    });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch Trainer User
    const [trainers] = await connection.query(
      `SELECT id, name, role, member_id, gym_id, status
       FROM users
       WHERE (UPPER(TRIM(member_id)) = ? OR id = ?) FOR UPDATE`,
      [cleanTrainerMemberId, trainerMemberId]
    );

    if (!trainers || trainers.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Trainer with Member ID '${trainerMemberId}' not found.`
      });
    }

    const trainerUser = trainers[0];

    // 2. Fetch Client User
    const [clients] = await connection.query(
      `SELECT id, name, role, member_id, gym_id, status
       FROM users
       WHERE (UPPER(TRIM(member_id)) = ? OR id = ?) FOR UPDATE`,
      [cleanClientMemberId, clientMemberId]
    );

    if (!clients || clients.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Client with Member ID '${clientMemberId}' not found.`
      });
    }

    const clientUser = clients[0];

    // 3. Verify Account Statuses & Roles
    if ((trainerUser.status || '').toUpperCase() !== 'ACTIVE') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Trainer account '${cleanTrainerMemberId}' is inactive.`
      });
    }

    if ((clientUser.status || '').toUpperCase() !== 'ACTIVE') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Client account '${cleanClientMemberId}' is inactive.`
      });
    }

    if ((trainerUser.role || '').toUpperCase() !== 'TRAINER') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Role Mismatch: Member ID '${cleanTrainerMemberId}' is a ${(trainerUser.role || '').toUpperCase()}, expected TRAINER.`
      });
    }

    if ((clientUser.role || '').toUpperCase() !== 'CLIENT') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Role Mismatch: Member ID '${cleanClientMemberId}' is a ${(clientUser.role || '').toUpperCase()}, expected CLIENT.`
      });
    }

    // 4. Verify Both Users belong to Authenticated Gym
    if (trainerUser.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: `Unauthorized: Trainer '${cleanTrainerMemberId}' is not associated with this gym ('${derivedGymId}').`
      });
    }

    if (clientUser.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: `Unauthorized: Client '${cleanClientMemberId}' is not associated with this gym ('${derivedGymId}').`
      });
    }

    // 5. Active Membership Requirement Check for Client in this Gym
    const [activeMemberships] = await connection.query(
      `SELECT id, status FROM memberships
       WHERE client_id = ? AND UPPER(status) = 'ACTIVE' LIMIT 1`,
      [clientUser.id]
    );

    if (!activeMemberships || activeMemberships.length === 0) {
      await connection.rollback();
      return res.status(422).json({
        success: false,
        message: `Client '${clientUser.member_id}' does not have an active membership in this gym. Membership activation required prior to trainer allocation.`
      });
    }

    // 6. Deactivate any previous active trainer allocation for this client (preserving history)
    await connection.query(
      `UPDATE trainer_allocations
       SET is_active = FALSE, unallocated_at = NOW()
       WHERE client_id = ? AND is_active = TRUE`,
      [clientUser.id]
    ).catch(() => {});

    // 7. Create new active trainer-client allocation record
    const allocationId = 'ta_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await connection.query(
      `INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active, allocated_at)
       VALUES (?, ?, ?, TRUE, NOW())`,
      [allocationId, trainerUser.id, clientUser.id]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: `Trainer '${trainerUser.name}' assigned to Client '${clientUser.name}' successfully.`,
      data: {
        id: allocationId,
        trainer_id: trainerUser.id,
        trainer_name: trainerUser.name,
        trainer_member_id: trainerUser.member_id,
        client_id: clientUser.id,
        client_name: clientUser.name,
        client_member_id: clientUser.member_id,
        gym_id: derivedGymId,
        is_active: true,
        allocated_at: new Date()
      }
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[assignTrainerAllocationIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to assign trainer-client allocation on database'
    });
  } finally {
    connection.release();
  }
};

// 8. UNASSIGN TRAINER-CLIENT ALLOCATION (POST /api/integration/allocations/unassign)
const unassignTrainerAllocationIntegration = async (req, res) => {
  const derivedGymId = req.integration?.gym_id;
  const trainerMemberId = (req.body?.trainerMemberId || req.body?.trainer_member_id || req.body?.trainerId || req.body?.trainer_id || '').toString().trim();
  const clientMemberId = (req.body?.clientMemberId || req.body?.client_member_id || req.body?.clientId || req.body?.client_id || '').toString().trim();

  if (!derivedGymId) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing authenticated gym identity context'
    });
  }

  if (!trainerMemberId || !clientMemberId) {
    return res.status(400).json({
      success: false,
      message: 'Both trainerMemberId and clientMemberId are required for unassignment.'
    });
  }

  const cleanTrainerMemberId = trainerMemberId.toUpperCase();
  const cleanClientMemberId = clientMemberId.toUpperCase();

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch Trainer User
    const [trainers] = await connection.query(
      `SELECT id, name, gym_id FROM users WHERE (UPPER(TRIM(member_id)) = ? OR id = ?) FOR UPDATE`,
      [cleanTrainerMemberId, trainerMemberId]
    );

    // 2. Fetch Client User
    const [clients] = await connection.query(
      `SELECT id, name, gym_id FROM users WHERE (UPPER(TRIM(member_id)) = ? OR id = ?) FOR UPDATE`,
      [cleanClientMemberId, clientMemberId]
    );

    if (!trainers || trainers.length === 0 || !clients || clients.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Trainer or Client account not found.'
      });
    }

    const trainerUser = trainers[0];
    const clientUser = clients[0];

    // 3. Verify Both Users belong to Authenticated Gym
    if (trainerUser.gym_id !== derivedGymId || clientUser.gym_id !== derivedGymId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: Trainer and Client must both belong to the authenticated gym.'
      });
    }

    // 4. Deactivate active allocation for that pair
    await connection.query(
      `UPDATE trainer_allocations
       SET is_active = FALSE, unallocated_at = NOW()
       WHERE trainer_id = ? AND client_id = ? AND is_active = TRUE`,
      [trainerUser.id, clientUser.id]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Trainer '${trainerUser.name}' unassigned from Client '${clientUser.name}' successfully.`
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[unassignTrainerAllocationIntegration Error] ${err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to unassign trainer-client allocation on database'
    });
  } finally {
    connection.release();
  }
};

module.exports = {
  recruitMemberIntegration,
  disassociateMemberIntegration,
  getMemberProfileIntegration,
  getPendingPaymentRequestsIntegration,
  confirmCashPaymentIntegration,
  rejectCashPaymentIntegration,
  assignTrainerAllocationIntegration,
  unassignTrainerAllocationIntegration
};
