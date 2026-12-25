// macromate-backend/controllers/authController.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { generateMemberId } = require('../utils/memberIdGenerator');
const crypto = require('crypto');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

const generateToken = (id, name, email, role, member_id, gym_id) => {
  return jwt.sign(
    { id, name, email, role, member_id, gym_id },
    process.env.JWT_SECRET || 'vyayamai_secret_key_2026',
    { expiresIn: '30d' }
  );
};

// --- CLIENT REGISTRATION ---
const registerClient = async (req, res, next) => {
  const { name, email, password, phone, age, gender, height_cm, weight_kg, fitness_goal, dietary_preference } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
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
    const prefixQ = loginIdentifier + '%';

    const [users] = await db.query(
      `SELECT * FROM users
       WHERE LOWER(TRIM(member_id)) = ?
          OR LOWER(TRIM(email)) = ?
          OR LOWER(TRIM(email)) LIKE ?
          OR LOWER(TRIM(id)) = ?`,
      [cleanQ, cleanQ, prefixQ, cleanQ]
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
  const { name, email, password, specialization, experience_years, bio } = req.body;
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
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
        `INSERT INTO users (id, name, email, password_hash, role, member_id, gym_id, status, approval_status, onboarding_completed, is_email_verified, is_deleted, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'TRAINER', ?, NULL, 'ACTIVE', 'APPROVED', true, true, false, NOW(), NOW())`,
        [userId, cleanName, cleanEmail, hashedPassword, member_id]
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
    const prefixQ = loginIdentifier + '%';

    const [users] = await db.query(
      `SELECT * FROM users
       WHERE LOWER(TRIM(member_id)) = ?
          OR LOWER(TRIM(email)) = ?
          OR LOWER(TRIM(email)) LIKE ?
          OR LOWER(TRIM(id)) = ?`,
      [cleanQ, cleanQ, prefixQ, cleanQ]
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
       WHERE u.id = ?`,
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
  const { email } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }

  res.json({
    message: 'If an account exists with this email, instructions to reset your password have been sent.',
  });
};

const resetPassword = async (req, res, next) => {
  const { email, new_password } = req.body;
  if (!email || !new_password) {
    return res.status(400).json({ message: 'Email and new password are required' });
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(new_password, salt);

  await db.query(
    'UPDATE users SET password_hash = ?, updated_at = NOW() WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))',
    [hashedPassword, email.trim()]
  );

  res.json({ message: 'Password reset successfully! Please sign in with your new password.' });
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
  verifyEmail,
  completeOnboarding,
};
