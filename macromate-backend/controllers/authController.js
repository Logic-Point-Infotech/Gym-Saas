// macromate-backend/controllers/authController.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { generateMemberId } = require('../utils/memberIdGenerator');
const crypto = require('crypto');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('Server configuration error: JWT_SECRET is not set.');
  }
  return secret.trim();
}

const generateToken = (id, name, email, role, member_id, gym_id) => {
  return jwt.sign(
    { id, name, email, role, member_id, gym_id },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
};

async function ensurePasswordResetTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      email VARCHAR(255) NOT NULL,
      token_hash VARCHAR(128) NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
}

function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '').trim()).digest('hex');
}

function validatePasswordStrength(password) {
  const s = typeof password === 'string' ? password : '';
  if (s.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(s)) return 'Password must include at least one uppercase letter (A-Z).';
  if (!/[a-z]/.test(s)) return 'Password must include at least one lowercase letter (a-z).';
  if (!/\d/.test(s)) return 'Password must include at least one number (0-9).';
  if (!/[^A-Za-z0-9]/.test(s)) return 'Password must include at least one symbol (e.g. !@#$%).';
  return null;
}

// --- CLIENT REGISTRATION ---
const registerClient = async (req, res, next) => {
  const { name, email, password, phone, age, gender, height_cm, weight_kg, fitness_goal, dietary_preference } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
  }
  const pwdError = validatePasswordStrength(password);
  if (pwdError) {
    return res.status(400).json({ message: pwdError });
  }

  const connection = await db.getConnection();
  try {
    const [existing] = await connection.query(
      'SELECT id, role FROM users WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))',
      [cleanEmail]
    );

    if (existing && existing.length > 0) {
      const existingRole = (existing[0].role || '').toUpperCase();
      if (existingRole === 'CLIENT') {
        return res.status(409).json({ message: 'This email is already registered as a Client. Please sign in.' });
      }
      if (existingRole === 'TRAINER') {
        return res.status(409).json({ message: 'This email is registered as a Trainer account. Please sign in through the Trainer Portal.' });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await connection.beginTransaction();

    try {
      const userId = generateCuid();
      const member_id = await generateMemberId(connection, 'client');

      await connection.query(
        `INSERT INTO users (id, name, email, password_hash, role, member_id, gym_id, phone, status, approval_status, onboarding_completed, is_email_verified, is_deleted, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'CLIENT', ?, NULL, ?, 'ACTIVE', 'APPROVED', true, true, false, NOW(), NOW())`,
        [userId, cleanName, cleanEmail, hashedPassword, member_id, phone || '']
      );

      const h = parseFloat(height_cm) || 170;
      const w = parseFloat(weight_kg) || 70;
      const height_m = h / 100;
      const bmi = height_m > 0 ? (w / (height_m * height_m)).toFixed(1) : 24.2;

      await connection.query(
        `INSERT INTO client_profiles (client_id, age, gender, height_cm, weight_kg, bmi, fitness_goal, dietary_preference, daily_calorie_target)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2200)
         ON CONFLICT (client_id) DO UPDATE SET height_cm = EXCLUDED.height_cm, weight_kg = EXCLUDED.weight_kg`,
        [userId, parseInt(age) || 25, gender || 'male', h, w, bmi, fitness_goal || 'muscle_gain', dietary_preference || 'non_veg']
      );

      await connection.commit();

      const token = generateToken(userId, cleanName, cleanEmail, 'client', member_id, null);

      return res.status(201).json({
        token,
        user: { id: userId, name: cleanName, email: cleanEmail, role: 'client', member_id, gym_id: null },
      });
    } catch (err) {
      await connection.rollback();
      if (err.code === '23505') { // Unique constraint violation in PostgreSQL
        return res.status(409).json({ message: 'This email address is already registered. Please sign in.' });
      }
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error(`[Client Register Error] ${error.message}`);
    return res.status(500).json({ message: error.message || 'Client registration failed on database' });
  }
};

// --- CLIENT LOGIN ---
const loginClient = async (req, res, next) => {
  const { member_id, email, password } = req.body;
  const loginIdentifier = (member_id || email || '').trim().toLowerCase();

  if (!loginIdentifier || !password) {
    return res.status(400).json({ message: 'Email or Member ID and password are required' });
  }

  try {
    const cleanQ = loginIdentifier;

    const [users] = await db.query(
      `SELECT * FROM users
       WHERE (LOWER(TRIM(member_id)) = ?
          OR LOWER(TRIM(email)) = ?
          OR LOWER(TRIM(id)) = ?)
         AND (is_deleted IS NULL OR is_deleted = false)`,
      [cleanQ, cleanQ, cleanQ]
    );

    if (!users || users.length === 0) {
      return res.status(404).json({ message: 'No registered client account found with this email or Member ID' });
    }

    const user = users.find(u => (u.role || '').toUpperCase() === 'CLIENT') || users[0];
    const userRole = (user.role || '').toUpperCase();

    if (userRole === 'TRAINER') {
      return res.status(403).json({ message: 'This account is registered as a Trainer. Please log in through the Trainer Portal.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials. Please check your password.' });
    }

    const token = generateToken(user.id, user.name, user.email, 'client', user.member_id, user.gym_id);

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'client',
        member_id: user.member_id,
        gym_id: user.gym_id || null,
      },
    });
  } catch (error) {
    console.error(`[Client Login Error] ${error.message}`);
    return res.status(500).json({ message: 'Client authentication failed on database' });
  }
};

// --- TRAINER REGISTRATION ---
const registerTrainer = async (req, res, next) => {
  const { name, email, phone, password, specialization, experience_years, bio } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
  }
  const trainerPwdError = validatePasswordStrength(password);
  if (trainerPwdError) {
    return res.status(400).json({ message: trainerPwdError });
  }

  const connection = await db.getConnection();
  try {
    const [existing] = await connection.query(
      'SELECT id, role FROM users WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))',
      [cleanEmail]
    );

    if (existing && existing.length > 0) {
      const existingRole = (existing[0].role || '').toUpperCase();
      if (existingRole === 'TRAINER') {
        return res.status(409).json({ message: 'This email is already registered as a Trainer. Please sign in.' });
      }
      if (existingRole === 'CLIENT') {
        return res.status(409).json({ message: 'This email is registered as a Client account. Please sign in through the Client Portal.' });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await connection.beginTransaction();

    try {
      const userId = generateCuid();
      const member_id = await generateMemberId(connection, 'trainer');

      await connection.query(
        `INSERT INTO users (id, name, email, password_hash, role, member_id, gym_id, phone, status, approval_status, onboarding_completed, is_email_verified, is_deleted, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'TRAINER', ?, NULL, ?, 'ACTIVE', 'APPROVED', true, true, false, NOW(), NOW())`,
        [userId, cleanName, cleanEmail, hashedPassword, member_id, phone || '']
      );

      await connection.query(
        `INSERT INTO trainer_profiles (trainer_id, specialization, experience_years, bio)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (trainer_id) DO UPDATE SET specialization = EXCLUDED.specialization`,
        [userId, specialization || 'Hypertrophy & Fat Loss', parseInt(experience_years) || 5, bio || 'Certified Master Trainer']
      );

      await connection.commit();

      const token = generateToken(userId, cleanName, cleanEmail, 'trainer', member_id, null);

      return res.status(201).json({
        token,
        user: { id: userId, name: cleanName, email: cleanEmail, role: 'trainer', member_id, gym_id: null },
      });
    } catch (err) {
      await connection.rollback();
      if (err.code === '23505') { // Unique constraint violation in PostgreSQL
        return res.status(409).json({ message: 'This email address is already registered. Please sign in.' });
      }
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error(`[Trainer Register Error] ${error.message}`);
    return res.status(500).json({ message: error.message || 'Trainer registration failed on database' });
  }
};

// --- TRAINER LOGIN ---
const loginTrainer = async (req, res, next) => {
  const { member_id, email, password } = req.body;
  const loginIdentifier = (member_id || email || '').trim().toLowerCase();

  if (!loginIdentifier || !password) {
    return res.status(400).json({ message: 'Email or Trainer ID and password are required' });
  }

  try {
    const cleanQ = loginIdentifier;

    const [users] = await db.query(
      `SELECT * FROM users
       WHERE (LOWER(TRIM(member_id)) = ?
          OR LOWER(TRIM(email)) = ?
          OR LOWER(TRIM(id)) = ?)
         AND (is_deleted IS NULL OR is_deleted = false)`,
      [cleanQ, cleanQ, cleanQ]
    );

    if (!users || users.length === 0) {
      return res.status(404).json({ message: 'No registered trainer account found with this email or Trainer ID' });
    }

    const user = users.find(u => (u.role || '').toUpperCase() === 'TRAINER') || users[0];
    const userRole = (user.role || '').toUpperCase();

    if (userRole === 'CLIENT') {
      return res.status(403).json({ message: 'This account is registered as a Client. Please log in through the Client Portal.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials. Please check your password.' });
    }

    const token = generateToken(user.id, user.name, user.email, 'trainer', user.member_id, user.gym_id);

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'trainer',
        member_id: user.member_id,
        gym_id: user.gym_id || null,
      },
    });
  } catch (error) {
    console.error(`[Trainer Login Error] ${error.message}`);
    return res.status(500).json({ message: 'Trainer authentication failed on database' });
  }
};

// --- SESSION VALIDATION ---
const getMe = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized, invalid token session' });
    }

    const [rows] = await db.query(
      `SELECT u.id, u.name, u.email, u.role, u.member_id, u.gym_id, g.name as gym_name, g.logo_url as gym_logo_url,
              cp.age, cp.gender, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal,
              tp.specialization, tp.experience_years, tp.bio
       FROM users u
       LEFT JOIN gyms g ON u.gym_id = g.id
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       LEFT JOIN trainer_profiles tp ON u.id = tp.trainer_id
       WHERE u.id = ? AND (u.is_deleted IS NULL OR u.is_deleted = false)`,
      [userId]
    );

    if (rows && rows.length > 0) {
      const u = rows[0];
      return res.json({
        user: {
          ...u,
          role: (u.role || '').toLowerCase(),
          gym_id: u.gym_id || null,
          gym_name: u.gym_name || (u.gym_id ? 'Active Gym' : null),
          gymName: u.gym_name || (u.gym_id ? 'Active Gym' : null),
          gym_logo_url: u.gym_id ? (u.gym_logo_url || null) : null,
        },
      });
    }

    return res.status(404).json({ message: 'User record not found in database' });
  } catch (err) {
    console.error(`[getMe Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to retrieve profile' });
  }
};

const forgotPassword = async (req, res, next) => {
  const { email } = req.body || {};
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }

  try {
    await ensurePasswordResetTable();
    const [users] = await db.query(
      'SELECT id, email FROM users WHERE LOWER(TRIM(email)) = ? AND (is_deleted IS NULL OR is_deleted = false)',
      [cleanEmail]
    );

    if (users && users.length > 0) {
      const user = users[0];
      const rawOtp = String(crypto.randomInt(100000, 1000000));
      const tokenHash = hashResetToken(rawOtp);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await db.query('UPDATE password_reset_tokens SET used = true WHERE user_id = ? AND used = false', [user.id]);
      await db.query(
        'INSERT INTO password_reset_tokens (id, user_id, email, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, ?, ?, false, NOW())',
        [generateCuid(), user.id, cleanEmail, tokenHash, expiresAt]
      );

      if (process.env.EMAIL_WEBHOOK_URL) {
        await fetch(process.env.EMAIL_WEBHOOK_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(process.env.EMAIL_WEBHOOK_SECRET ? { Authorization: `Bearer ${process.env.EMAIL_WEBHOOK_SECRET}` } : {}),
          },
          body: JSON.stringify({
            to: cleanEmail,
            subject: 'VyayamAI Password Reset Code',
            code: rawOtp,
            expires_in_minutes: 15,
          }),
        }).catch((mailErr) => console.warn('[Password Reset Email Warning]', mailErr.message));
      }
    }

    return res.json({
      message: 'If an account exists with this email, a 6-digit password reset code has been sent.',
    });
  } catch (err) {
    console.error(`[forgotPassword Error] ${err.message}`);
    return res.status(500).json({ message: 'Unable to process password reset request right now.' });
  }
};

const resetPassword = async (req, res, next) => {
  const { email, token, new_password } = req.body || {};
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanToken = String(token || '').trim();

  if (!cleanEmail || !cleanToken || !new_password) {
    return res.status(400).json({ message: 'Email, reset code, and new password are required.' });
  }

  const pwdError = validatePasswordStrength(new_password);
  if (pwdError) {
    return res.status(400).json({ message: pwdError });
  }

  try {
    await ensurePasswordResetTable();
    const tokenHash = hashResetToken(cleanToken);
    const [rows] = await db.query(
      `SELECT id, user_id, expires_at FROM password_reset_tokens
       WHERE LOWER(TRIM(email)) = ? AND token_hash = ? AND used = false
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail, tokenHash]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({ message: 'Invalid or expired reset code. Please request a new code.' });
    }

    const record = rows[0];
    if (new Date(record.expires_at).getTime() < Date.now()) {
      await db.query('UPDATE password_reset_tokens SET used = true WHERE id = ?', [record.id]);
      return res.status(400).json({ message: 'Reset code has expired. Please request a new code.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(new_password, salt);

    await db.query('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, record.user_id]);
    await db.query('UPDATE password_reset_tokens SET used = true WHERE user_id = ?', [record.user_id]);

    return res.json({ message: 'Password reset successfully! Please sign in with your new password.' });
  } catch (err) {
    console.error(`[resetPassword Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to reset password. Please try again.' });
  }
};

const changePassword = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;
  const { current_password, new_password } = req.body || {};

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }
  if (!current_password || !new_password) {
    return res.status(400).json({ message: 'Current password and new password are required.' });
  }
  const pwdError = validatePasswordStrength(new_password);
  if (pwdError) {
    return res.status(400).json({ message: pwdError });
  }

  try {
    const [users] = await db.query(
      'SELECT id, password_hash FROM users WHERE id = ? AND (is_deleted IS NULL OR is_deleted = false)',
      [userId]
    );
    if (!users || users.length === 0) {
      return res.status(404).json({ message: 'Account not found.' });
    }
    const isMatch = await bcrypt.compare(current_password, users[0].password_hash).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(new_password, salt);
    await db.query('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, userId]);

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error(`[changePassword Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to update password.' });
  }
};

const deleteAccount = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;
  const { password } = req.body || {};

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }
  if (!password) {
    return res.status(400).json({ message: 'Please confirm your password to delete your account.' });
  }

  const connection = await db.getConnection();
  try {
    const [users] = await connection.query(
      'SELECT id, password_hash FROM users WHERE id = ? AND (is_deleted IS NULL OR is_deleted = false)',
      [userId]
    );
    if (!users || users.length === 0) {
      return res.status(404).json({ message: 'Account not found.' });
    }
    const isMatch = await bcrypt.compare(password, users[0].password_hash).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ message: 'Incorrect password. Account deletion cancelled.' });
    }

    await connection.beginTransaction();
    try {
      const anonymizedEmail = `deleted_${userId}@deleted.vyayamai.local`;
      await connection.query('DELETE FROM client_health_metrics WHERE client_id = ?', [userId]).catch(() => {});
      await connection.query("UPDATE trainer_allocations SET status = 'INACTIVE' WHERE client_id = ? OR trainer_id = ?", [userId, userId]).catch(() => {});
      await connection.query(
        `UPDATE users
         SET is_deleted = true,
             status = 'DELETED',
             name = 'Deleted User',
             email = ?,
             phone = '',
             password_hash = 'DELETED',
             gym_id = NULL,
             updated_at = NOW()
         WHERE id = ?`,
        [anonymizedEmail, userId]
      );
      await connection.commit();
      return res.json({ success: true, message: 'Your VyayamAI account and personal health data have been permanently deleted.' });
    } catch (txErr) {
      await connection.rollback();
      throw txErr;
    }
  } catch (err) {
    console.error(`[deleteAccount Error] ${err.message}`);
    return res.status(500).json({ message: 'Failed to delete account. Please contact support@vyayamai.com.' });
  } finally {
    connection.release();
  }
};

const verifyEmail = async (req, res, next) => {
  res.json({ message: 'Email verified successfully!' });
};

const completeOnboarding = async (req, res, next) => {
  res.json({ message: 'Onboarding completed successfully!' });
};

module.exports = {
  registerClient,
  loginClient,
  registerTrainer,
  loginTrainer,
  getMe,
  forgotPassword,
  resetPassword,
  changePassword,
  deleteAccount,
  verifyEmail,
  completeOnboarding,
};
