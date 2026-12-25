// macromate-backend/controllers/gymRegistrationController.js
// Dedicated Gym Registration Controller for GymNexus-AI Owner Dashboard

const db = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { generateApiKeyPair } = require('../utils/apiKeyGenerator');

/**
 * Registers an external Gym from GymNexus-AI Owner Dashboard.
 * Protected by X-Gym-Registration-Secret header matching process.env.GYM_REGISTRATION_BOOTSTRAP_SECRET.
 * Creates shared owner user (role=ADMIN), gym record, and integration API key in ONE atomic transaction.
 *
 * POST /api/integration/gyms/register
 */
const registerGym = async (req, res) => {
  // 1. Verify Bootstrap Registration Secret (requires env var, constant-time comparison)
  const bootstrapSecret = (process.env.GYM_REGISTRATION_BOOTSTRAP_SECRET || '').trim();
  if (!bootstrapSecret) {
    console.error('[registerGym Error] GYM_REGISTRATION_BOOTSTRAP_SECRET environment variable is not configured.');
    return res.status(500).json({
      success: false,
      message: 'Server configuration error: Gym registration secret is not configured.'
    });
  }

  let providedSecret = (
    req.headers['x-gym-registration-secret'] ||
    req.headers['x-bootstrap-secret'] ||
    req.headers['x-api-key'] ||
    req.body?.bootstrapSecret ||
    req.body?.registrationSecret ||
    req.body?.secret ||
    ''
  ).toString().trim();

  if (!providedSecret && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    providedSecret = req.headers.authorization.split(' ')[1].trim();
  }

  const secretMatches =
    providedSecret.length === bootstrapSecret.length &&
    crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(bootstrapSecret));

  if (!providedSecret || !secretMatches) {
    console.warn(`[registerGym Warning] Unauthorized gym registration attempt with invalid bootstrap secret from IP ${req.ip}`);
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Invalid or missing registration bootstrap secret.'
    });
  }

  // 2. Validate Request Body
  const {
    id,
    gymId: bodyGymId,
    gym_id: bodyGym_Id,
    name,
    address,
    phone,
    email,
    city,
    state,
    pincode,
    logo_url,
    logoUrl,
    slug
  } = req.body || {};

  const cleanName = (name || '').toString().trim();
  if (!cleanName) {
    return res.status(400).json({
      success: false,
      message: 'Gym name is required for registration.'
    });
  }

  // Sanitize supplied Gym ID or auto-generate one
  const timestamp = Date.now();
  const randomHex = crypto.randomBytes(4).toString('hex');
  const suppliedId = (id || bodyGymId || bodyGym_Id || '').toString().trim();
  const cleanSuppliedId = suppliedId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const gymId = cleanSuppliedId || `gym_${timestamp}_${randomHex}`;

  // 3. Execute Single Database Transaction
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const ownerId = `usr_owner_${gymId}`;
    const ownerEmail = `owner_${gymId}@gymnexus.owner`;
    const memberId = `VM-OWN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    // Random 32-byte secret password hash to prevent mobile client/trainer login
    const randomSecret = crypto.randomBytes(32).toString('hex');
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(randomSecret, salt);

    const ownerName = `${cleanName} Owner`;

    // A. Check if owner record already exists for this gym
    const [existingOwners] = await connection.query(
      'SELECT id, member_id FROM users WHERE id = ? OR email = ?',
      [ownerId, ownerEmail]
    );

    let finalOwnerId = ownerId;
    let finalMemberId = memberId;

    if (existingOwners && existingOwners.length > 0) {
      finalOwnerId = existingOwners[0].id;
      finalMemberId = existingOwners[0].member_id || memberId;
    } else {
      await connection.query(
        `INSERT INTO users (
          id, name, email, password_hash, role, member_id, gym_id,
          status, approval_status, onboarding_completed, is_email_verified, is_deleted,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, 'ADMIN', ?, NULL,
          'ACTIVE', 'APPROVED', false, false, false,
          NOW(), NOW()
        )`,
        [ownerId, ownerName, ownerEmail, passwordHash, memberId]
      );
    }

    // B. Create/UPSERT Gym Record in gyms table referencing ownerId
    await connection.query(
      `INSERT INTO gyms (
        id, name, owner_id, email, phone, address, city, state, pincode, logo_url, slug,
        plan, status, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        'PRO', 'ACTIVE', NOW(), NOW()
      ) ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        address = COALESCE(EXCLUDED.address, gyms.address),
        phone = COALESCE(EXCLUDED.phone, gyms.phone),
        email = COALESCE(EXCLUDED.email, gyms.email),
        city = COALESCE(EXCLUDED.city, gyms.city),
        state = COALESCE(EXCLUDED.state, gyms.state),
        pincode = COALESCE(EXCLUDED.pincode, gyms.pincode),
        logo_url = COALESCE(EXCLUDED.logo_url, gyms.logo_url),
        status = 'ACTIVE',
        updated_at = NOW()`,
      [
        gymId,
        cleanName,
        finalOwnerId,
        (email || '').toString().trim() || null,
        (phone || '').toString().trim() || null,
        (address || '').toString().trim() || null,
        (city || '').toString().trim() || null,
        (state || '').toString().trim() || null,
        (pincode || '').toString().trim() || null,
        (logo_url || logoUrl || '').toString().trim() || null,
        (slug || '').toString().trim() || null
      ]
    );

    // C. Associate owner's users.gym_id to created gymId
    await connection.query(
      'UPDATE users SET gym_id = ? WHERE id = ?',
      [gymId, finalOwnerId]
    );

    // D. Generate Integration API Key Pair using existing generateApiKeyPair() utility
    const keyId = `key_${timestamp}_${crypto.randomBytes(4).toString('hex')}`;
    const { rawKey, keyHash } = generateApiKeyPair();
    const keyName = 'GymNexus-AI Integration Key';

    await connection.query(
      `INSERT INTO integration_api_keys (
        id, key_hash, gym_id, admin_id, name, is_active, created_at
      ) VALUES (
        ?, ?, ?, ?, ?, TRUE, NOW()
      )`,
      [keyId, keyHash, gymId, finalOwnerId, keyName]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Gym registered successfully.',
      gym: {
        id: gymId,
        name: cleanName,
        ownerId: finalOwnerId,
        email: (email || '').toString().trim() || null,
        phone: (phone || '').toString().trim() || null,
        address: (address || '').toString().trim() || null,
        city: (city || '').toString().trim() || null,
        state: (state || '').toString().trim() || null,
        pincode: (pincode || '').toString().trim() || null,
        logoUrl: (logo_url || logoUrl || '').toString().trim() || null,
        status: 'ACTIVE',
        plan: 'PRO'
      },
      integrationKey: {
        id: keyId,
        rawKey,
        name: keyName
      },
      owner: {
        id: finalOwnerId,
        email: ownerEmail,
        memberId: finalMemberId,
        role: 'ADMIN'
      }
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[registerGym Error] ${err.stack || err.message}`);
    return res.status(500).json({
      success: false,
      message: 'Failed to complete gym registration on database.',
      error: err.message
    });
  } finally {
    connection.release();
  }
};

module.exports = {
  registerGym
};
