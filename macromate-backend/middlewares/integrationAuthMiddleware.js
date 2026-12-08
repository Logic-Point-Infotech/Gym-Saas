// macromate-backend/middlewares/integrationAuthMiddleware.js
// Authoritative Per-Gym Database-Backed Integration API Key Authentication Middleware

const db = require('../config/db');
const { hashApiKey } = require('../utils/apiKeyGenerator');

const verifyIntegrationApiKey = async (req, res, next) => {
  let rawKey = req.headers['x-integration-api-key'];

  if (!rawKey && req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    rawKey = req.headers.authorization.split(' ')[1];
  }

  // 1. Reject missing or empty keys
  if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
    console.warn(`[Integration Auth Warning] Missing integration API key from IP ${req.ip}`);
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Missing or malformed server integration API key.'
    });
  }

  const cleanRawKey = rawKey.trim();
  const hashedKey = hashApiKey(cleanRawKey);

  let keyRecord = null;

  // 2. Lookup hashed key exclusively in integration_api_keys database table
  try {
    const [rows] = await db.query(
      `SELECT id, gym_id, admin_id, is_active, revoked_at
       FROM integration_api_keys
       WHERE key_hash = ? AND is_active = TRUE AND revoked_at IS NULL`,
      [hashedKey]
    );

    if (rows && rows.length > 0) {
      keyRecord = rows[0];
      // Update last_used_at timestamp asynchronously
      db.query('UPDATE integration_api_keys SET last_used_at = NOW() WHERE id = ?', [keyRecord.id]).catch(() => {});
    }
  } catch (dbErr) {
    console.error(`[Integration Auth DB Failure] ${dbErr.message}`);
    return res.status(503).json({
      success: false,
      message: 'Service Unavailable: Integration authentication database query failed.'
    });
  }

  // 3. Reject invalid, unassigned, or revoked key
  if (!keyRecord || !keyRecord.gym_id) {
    console.warn(`[Integration Auth Warning] Invalid or revoked API key attempt from IP ${req.ip}`);
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Invalid or revoked server integration API key.'
    });
  }

  const canonicalGymId = keyRecord.gym_id;

  // 4. OVERRIDE PROTECTION: Reject any conflicting header or body gym ID
  const suppliedGymId = (req.headers['x-gym-id'] || req.body?.gymId || req.body?.gym_id || '').toString().trim();

  if (suppliedGymId && suppliedGymId !== canonicalGymId) {
    console.warn(`[Security Violation] Override attempt: supplied '${suppliedGymId}' !== bound '${canonicalGymId}'`);
    return res.status(400).json({
      success: false,
      message: `Security Violation: Gym identity override ('${suppliedGymId}') conflicts with authenticated credential gym ('${canonicalGymId}').`
    });
  }

  // 5. Attach trusted context
  req.integration = {
    gym_id: canonicalGymId,
    admin_id: keyRecord.admin_id,
    key_id: keyRecord.id,
  };

  return next();
};

module.exports = {
  verifyIntegrationApiKey,
};
