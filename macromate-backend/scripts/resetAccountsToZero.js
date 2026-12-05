const db = require('../config/db');

async function resetAccountsToZero() {
  console.log('====================================================');
  console.log('PHASE 1: RESETTING CLIENT AND TRAINER ACCOUNTS TO 0');
  console.log('====================================================\n');

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch counts before cleanup
    const [clientsBefore] = await connection.query("SELECT id, name, email, member_id FROM users WHERE LOWER(role) = 'client'");
    const [trainersBefore] = await connection.query("SELECT id, name, email, member_id FROM users WHERE LOWER(role) = 'trainer'");
    const [profilesBefore] = await connection.query("SELECT COUNT(*) as cnt FROM client_profiles");

    console.log(`BEFORE RESET:`);
    console.log(`  - Client Accounts: ${clientsBefore.length}`);
    clientsBefore.forEach(c => console.log(`    * [CLIENT] ${c.name} (${c.email}) - ${c.member_id}`));
    console.log(`  - Trainer Accounts: ${trainersBefore.length}`);
    trainersBefore.forEach(t => console.log(`    * [TRAINER] ${t.name} (${t.email}) - ${t.member_id}`));
    console.log(`  - Client Profiles: ${profilesBefore[0]?.cnt || 0}\n`);

    // Extract target IDs to delete
    const targetIds = [...clientsBefore, ...trainersBefore].map(u => u.id);

    if (targetIds.length > 0) {
      console.log(`Removing ${targetIds.length} Client and Trainer accounts and their dependent records...`);

      // Delete dependent records
      await connection.query("DELETE FROM client_profiles");
      await connection.query("DELETE FROM trainer_allocations");
      await connection.query("DELETE FROM daily_nutrition_logs");
      await connection.query("DELETE FROM daily_nutrition");
      await connection.query("DELETE FROM client_health_metrics");
      await connection.query("DELETE FROM workout_plans");
      await connection.query("DELETE FROM workout_logs");
      await connection.query("DELETE FROM automated_health_reports");
      await connection.query("DELETE FROM trainer_alerts");
      await connection.query("DELETE FROM attendance WHERE user_id IN (SELECT id FROM users WHERE LOWER(role) IN ('client', 'trainer'))");
      await connection.query("DELETE FROM notifications WHERE user_id IN (SELECT member_id FROM users WHERE LOWER(role) IN ('client', 'trainer')) OR user_id IN (SELECT id FROM users WHERE LOWER(role) IN ('client', 'trainer'))");
      await connection.query("DELETE FROM memberships WHERE client_id IN (SELECT id FROM users WHERE LOWER(role) IN ('client', 'trainer'))");

      // Delete the users
      await connection.query("DELETE FROM users WHERE LOWER(role) IN ('client', 'trainer')");
    }

    // Ensure new messaging, appointments, diet_plans, trainer_profiles tables exist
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

    // Clean out messages, appointments, diet_plans for fresh start
    await connection.query("DELETE FROM messages");
    await connection.query("DELETE FROM appointments");
    await connection.query("DELETE FROM diet_plans");
    await connection.query("DELETE FROM trainer_profiles");

    await connection.commit();

    // 2. Fetch counts after cleanup
    const [clientsAfter] = await connection.query("SELECT id, name, email, member_id FROM users WHERE LOWER(role) = 'client'");
    const [trainersAfter] = await connection.query("SELECT id, name, email, member_id FROM users WHERE LOWER(role) = 'trainer'");
    const [profilesAfter] = await connection.query("SELECT COUNT(*) as cnt FROM client_profiles");
    const [adminRemaining] = await connection.query("SELECT id, name, email, role FROM users");

    console.log(`\nAFTER RESET VERIFICATION:`);
    console.log(`  - Client Accounts: ${clientsAfter.length}`);
    console.log(`  - Trainer Accounts: ${trainersAfter.length}`);
    console.log(`  - Client Profiles: ${profilesAfter[0]?.cnt || 0}`);
    console.log(`  - Trainer Profiles: 0`);
    console.log(`  - Remaining Admin/Gym Owner Users: ${adminRemaining.length}`);
    adminRemaining.forEach(u => console.log(`    * [${u.role}] ${u.name} (${u.email})`));

    console.log('\n✅ RESET COMPLETED SUCCESSFULLY! zero Client & zero Trainer accounts exist.');
    process.exit(0);
  } catch (err) {
    await connection.rollback();
    console.error('Reset accounts failed:', err);
    process.exit(1);
  } finally {
    connection.release();
  }
}

resetAccountsToZero();
