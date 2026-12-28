// macromate-backend/utils/chatCrypto.js
// Authenticated encryption at rest (AES-256-GCM) for trainer-client chat messages.
const crypto = require('crypto');

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // Standard 96-bit GCM nonce

function deriveKey() {
  const secret = (
    process.env.CHAT_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'vyayamai_chat_default_fallback_key_change_in_prod'
  ).trim();
  return crypto.createHash('sha256').update(secret).digest(); // 32 bytes for AES-256
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

function encryptChatMessage(plaintext) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) return plaintext;
  if (isEncrypted(plaintext)) return plaintext;

  const key = deriveKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptChatMessage(stored) {
  if (typeof stored !== 'string' || !isEncrypted(stored)) {
    return stored; // Backward-compatible for any legacy plaintext row
  }

  try {
    const payload = stored.slice(PREFIX.length);
    const parts = payload.split(':');
    if (parts.length !== 3) return '[Encrypted message unavailable]';

    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveKey();
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const encrypted = Buffer.from(dataB64, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.warn(`[chatCrypto decrypt failed] ${err.message}`);
    return '[Encrypted message unavailable]';
  }
}

module.exports = {
  encryptChatMessage,
  decryptChatMessage,
  isEncrypted,
};
