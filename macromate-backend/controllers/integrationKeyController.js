// macromate-backend/controllers/integrationKeyController.js
// Authorized Gym Admin Integration Key Management Controller

const db = require('../config/db');
const crypto = require('crypto');
const { generateApiKeyPair } = require('../utils/apiKeyGenerator');

function generateCuid() {
  return 'key_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

// 1. ISSUE INTEGRATION API KEY (POST /api/admin/keys/issue)
const issueIntegrationApiKey = async (req, res, next) => {
  const adminId = req.user ? req.user.id : null;
  const { name, gymId } = req.body;

  if (!adminId) {
    return res.status(401).json({ success: false, message: 'Unauthorized session' });
  }

  try {
    // Verify Admin's authorized gyms in database
    const [gymRows] = await db.query(
      'SELECT id, name FROM gyms WHERE owner_id = ? AND status = \'ACTIVE\'',
      [adminId]
    );

    if (!gymRows || gymRows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: Authenticated Admin is not assigned as owner of any active Gym.'
      });
    }

    let targetGymId;
    if (gymRows.length === 1) {
      targetGymId = gymRows[0].id;
    } else {
      if (!gymId) {
        return res.status(400).json({
          success: false,
          message: 'Disambiguation Required: Admin owns multiple Gyms. Please specify valid gymId.'
        });
      }
      const match = gymRows.find(g => g.id === gymId.trim());
      if (!match) {
        return res.status(403).json({
          success: false,
          message: `Unauthorized: Admin does not own target Gym '${gymId}'`
        });
      }
      targetGymId = match.id;
    }

    // Generate cryptographic 32-byte API key pair
    const keyId = generateCuid();
    const { rawKey, keyHash } = generateApiKeyPair();
    const keyName = (name || 'Gym Integration Key').trim();

    await db.query(
      `INSERT INTO integration_api_keys (id, key_hash, gym_id, admin_id, name, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, TRUE, NOW())`,
      [keyId, keyHash, targetGymId, adminId, keyName]
    );

    // Return raw key ONLY ONCE in response
    return res.status(201).json({
      success: true,
      message: 'Integration API key issued successfully. Store rawKey securely — it will not be shown again.',
      keyId,
      rawKey,
      gymId: targetGymId
    });
  } catch (err) {
    console.error(`[issueIntegrationApiKey Error] ${err.message}`);
    return res.status(500).json({ success: false, message: 'Failed to issue integration API key' });
  }
};

// 2. REVOKE INTEGRATION API KEY (POST /api/admin/keys/revoke)
const revokeIntegrationApiKey = async (req, res, next) => {
  const adminId = req.user ? req.user.id : null;
  const { keyId } = req.body;

  if (!adminId) {
    return res.status(401).json({ success: false, message: 'Unauthorized session' });
  }

  if (!keyId) {
    return res.status(400).json({ success: false, message: 'keyId parameter is required' });
  }

  try {
    const [keys] = await db.query(
      'SELECT k.id, k.gym_id, g.owner_id FROM integration_api_keys k JOIN gyms g ON k.gym_id = g.id WHERE k.id = ?',
      [keyId]
    );

    if (!keys || keys.length === 0) {
      return res.status(404).json({ success: false, message: `Key with ID '${keyId}' not found` });
    }

    const targetKey = keys[0];

    // Verify requesting Admin owns key's gym
    if (targetKey.owner_id !== adminId) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: Cannot revoke an integration key belonging to another gym.'
      });
    }

    await db.query(
      'UPDATE integration_api_keys SET is_active = FALSE, revoked_at = NOW() WHERE id = ?',
      [keyId]
    );

    return res.json({
      success: true,
      message: 'Integration API key revoked successfully',
      keyId
    });
  } catch (err) {
    console.error(`[revokeIntegrationApiKey Error] ${err.message}`);
    return res.status(500).json({ success: false, message: 'Failed to revoke integration API key' });
  }
};

module.exports = {
  issueIntegrationApiKey,
  revokeIntegrationApiKey,
};
