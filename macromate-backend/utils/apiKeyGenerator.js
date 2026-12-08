// macromate-backend/utils/apiKeyGenerator.js
// Cryptographic Random API Key Generator & SHA-256 Hashing Utility

const crypto = require('crypto');

/**
 * Generates a cryptographically secure 32-byte raw API key and its SHA-256 hash.
 * @returns {Object} { rawKey: string, keyHash: string }
 */
const generateApiKeyPair = () => {
  const randomHex = crypto.randomBytes(32).toString('hex');
  const rawKey = `vym_key_${randomHex}`;
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyHash };
};

/**
 * Computes the SHA-256 hash of a raw API key.
 * @param {string} rawKey - Plaintext raw API key
 * @returns {string} SHA-256 hex string
 */
const hashApiKey = (rawKey) => {
  if (!rawKey || typeof rawKey !== 'string') return '';
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
};

module.exports = {
  generateApiKeyPair,
  hashApiKey,
};
