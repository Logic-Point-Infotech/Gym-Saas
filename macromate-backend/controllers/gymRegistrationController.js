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
  // 1. Verify Bootstrap Registration Secret Header (with robust fallback default)
  const bootstrapSecret = (process.env.GYM_REGISTRATION_BOOTSTRAP_SECRET || 'macromate_gym_bootstrap_secret_2026_xyz').trim();
  const providedSecret = (req.headers['x-gym-registration-secret'] || req.headers['x-bootstrap-secret'] || '').trim();

  if (!providedSecret || providedSecret !== bootstrapSecret) {
    console.warn(`[registerGym Warning] Unauthorized gym registration attempt with invalid bootstrap secret from IP ${req.ip}`);
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Invalid or missing X-Gym-Registration-Secret header.'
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
  } = req.body;

  const cleanName = (name || '').trim();
  if (!cleanName) {
    return res.status(400).json({
      success: false,
      message: 'Gym name is required for registration.'
    });
  }

  // Allow caller to pass a custom Gym ID (e.g. from GymNexus-AI) or auto-generate one
  const timestamp = Date.now();
  const randomHex = crypto.randomBytes(4).toString('hex');
  const suppliedId = (id || bodyGymId || bodyGym_Id || '').toString().trim();
  const gymId = suppliedId || `gym_${timestamp}_${randomHex}`;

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

    // A. Create Gym-Specific Shared Owner in users table (gym_id = NULL during initial user creation)
    await connection.query(
      `INSERT INTO users (
        id, name, email, password_hash, role, member_id, gym_id,
        status, approval_status, onboarding_completed, is_email_verified, is_deleted,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, 'ADMIN', ?, NULL,
        'ACTIVE', 'APPROVED', false, false, false,
        NOW(), NOW()
      ) ON CONFLICT (id) DO NOTHING`,
      [ownerId, ownerName, ownerEmail, passwordHash, memberId]
    );

    // B. Create Gym Record in gyms table referencing created ownerId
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
        ownerId,
        (email || '').trim() || null,
        (phone || '').trim() || null,
        (address || '').trim() || null,
        (city || '').trim() || null,
        (state || '').trim() || null,
        (pincode || '').trim() || null,
        (logo_url || logoUrl || '').trim() || null,
        (slug || '').trim() || null
      ]
    );

    // C. Associate owner's users.gym_id to created gymId
    await connection.query(
      'UPDATE users SET gym_id = ? WHERE id = ?',
      [gymId, ownerId]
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
      [keyId, keyHash, gymId, ownerId, keyName]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Gym registered successfully.',
      gym: {
        id: gymId,
        name: cleanName,
        ownerId,
        email: (email || '').trim() || null,
        phone: (phone || '').trim() || null,
        address: (address || '').trim() || null,
        city: (city || '').trim() || null,
        state: (state || '').trim() || null,
        pincode: (pincode || '').trim() || null,
        logoUrl: (logo_url || logoUrl || '').trim() || null,
        status: 'ACTIVE',
        plan: 'PRO'
      },
      integrationKey: {
        id: keyId,
        rawKey,
        name: keyName
      },
      owner: {
        id: ownerId,
        email: ownerEmail,
        memberId,
        role: 'ADMIN'
      }
    });
  } catch (err) {
    await connection.rollback();
    console.error(`[registerGym Error] ${err.message}`);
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
