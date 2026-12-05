const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function verifyZero() {
  try {
    const clients = await pool.query("SELECT COUNT(*) FROM users WHERE role IN ('CLIENT', 'client');");
    const trainers = await pool.query("SELECT COUNT(*) FROM users WHERE role IN ('TRAINER', 'trainer');");
    const profiles = await pool.query("SELECT COUNT(*) FROM client_profiles;");
    const memberships = await pool.query("SELECT COUNT(*) FROM memberships;");
    const allocations = await pool.query("SELECT COUNT(*) FROM trainer_allocations;");

    console.log("=== DATABASE RESET VERIFICATION STATE ===");
    console.log(`Client Accounts: ${clients.rows[0].count}`);
    console.log(`Trainer Accounts: ${trainers.rows[0].count}`);
    console.log(`Client Profiles: ${profiles.rows[0].count}`);
    console.log(`Active Memberships: ${memberships.rows[0].count}`);
    console.log(`Trainer Allocations: ${allocations.rows[0].count}`);

    if (parseInt(clients.rows[0].count) === 0 && parseInt(trainers.rows[0].count) === 0) {
      console.log("\n✅ VERIFIED: CLIENT AND TRAINER ACCOUNTS ARE EXACTLY 0!");
    }

  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

verifyZero();
