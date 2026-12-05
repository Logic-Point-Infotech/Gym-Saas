const db = require('../config/db');

async function fixDatabaseSchema() {
  console.log('=== FIXING DATABASE SCHEMA & CONSTRAINTS FOR TRAINER WORKSPACE ===');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fix trainer_allocations table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS trainer_allocations (
        id VARCHAR(255) PRIMARY KEY,
        trainer_id VARCHAR(255) NOT NULL,
        client_id VARCHAR(255) NOT NULL,
        assigned_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        is_active BOOLEAN DEFAULT TRUE
      )
    `);

    // 2. Add title column & make name nullable in workout_plans
    try {
      await connection.query('ALTER TABLE workout_plans ADD COLUMN IF NOT EXISTS title VARCHAR(255)');
      await connection.query('ALTER TABLE workout_plans ADD COLUMN IF NOT EXISTS trainer_id VARCHAR(255)');
      await connection.query('ALTER TABLE workout_plans ALTER COLUMN name DROP NOT NULL');
    } catch (e) {
      console.log('workout_plans column note:', e.message);
    }

    // 3. Ensure messages, appointments, diet_plans, trainer_profiles tables exist with correct schema
    await connection.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        sender_id VARCHAR(255) NOT NULL,
        receiver_id VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS appointments (
        id SERIAL PRIMARY KEY,
        trainer_id VARCHAR(255) NOT NULL,
        client_id VARCHAR(255) NOT NULL,
        appointment_date DATE NOT NULL,
        appointment_time VARCHAR(50) NOT NULL,
        appointment_type VARCHAR(100) DEFAULT 'Consultation',
        status VARCHAR(50) DEFAULT 'scheduled',
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS diet_plans (
        id SERIAL PRIMARY KEY,
        client_id VARCHAR(255) NOT NULL,
        trainer_id VARCHAR(255) NOT NULL,
        title VARCHAR(255) NOT NULL,
        daily_calories INT DEFAULT 2000,
        daily_protein NUMERIC(5,2) DEFAULT 150,
        daily_carbs NUMERIC(5,2) DEFAULT 200,
        daily_fat NUMERIC(5,2) DEFAULT 60,
        notes TEXT,
        meals_json JSONB,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS trainer_profiles (
        id SERIAL PRIMARY KEY,
        trainer_id VARCHAR(255) UNIQUE NOT NULL,
        specialization VARCHAR(255) DEFAULT 'Strength & Conditioning',
        experience_years INT DEFAULT 5,
        bio TEXT,
        rating NUMERIC(3,2) DEFAULT 4.9,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await connection.commit();
    console.log('✅ DATABASE SCHEMA FIXED SUCCESSFULLY!');
    process.exit(0);
  } catch (err) {
    await connection.rollback();
    console.error('Schema fix failed:', err);
    process.exit(1);
  } finally {
    connection.release();
  }
}

fixDatabaseSchema();
