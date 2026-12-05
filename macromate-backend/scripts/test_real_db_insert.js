const { Pool } = require('pg');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

async function testInsert() {
  const client = await pool.connect();
  try {
    const testEmail = `test_member_${Date.now()}@vyayamai.com`;
    const testName = "Vyayamai Real Test User";
    const passwordHash = await bcrypt.hash("password123", 10);
    const userId = generateCuid();

    // Get max member_id sequence
    const maxRes = await client.query("SELECT member_id FROM users WHERE member_id LIKE 'MM-2026-%' ORDER BY member_id DESC LIMIT 1;");
    let nextSeq = 15;
    if (maxRes.rows.length > 0 && maxRes.rows[0].member_id) {
      const match = maxRes.rows[0].member_id.match(/\d+$/);
      if (match) nextSeq = parseInt(match[0]) + 1;
    }
    const memberId = `MM-2026-${String(nextSeq).padStart(5, '0')}`;

    console.log(`Attempting INSERT for User ID: ${userId}, Member ID: ${memberId}, Email: ${testEmail}...`);

    await client.query('BEGIN');

    const insertUserRes = await client.query(
      `INSERT INTO users (id, name, email, password_hash, role, member_id, status, approval_status, onboarding_completed, is_email_verified, is_deleted, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', 'APPROVED', true, true, false, NOW(), NOW())
       RETURNING id, name, email, role, member_id;`,
      [userId, testName, testEmail, passwordHash, 'CLIENT', memberId]
    );

    await client.query(
      `INSERT INTO client_profiles (client_id, age, gender, height_cm, weight_kg, bmi, fitness_goal, dietary_preference, daily_calorie_target)
       VALUES ($1, 25, 'male', 180, 75, 23.1, 'muscle_gain', 'non_veg', 2200)
       ON CONFLICT (client_id) DO UPDATE SET weight_kg = EXCLUDED.weight_kg;`,
      [userId]
    );

    await client.query('COMMIT');

    console.log("✅ REAL DB INSERT SUCCESSFUL!");
    console.log("Inserted User Row:", insertUserRes.rows[0]);

    // Verify lookup by member_id
    const lookupRes = await client.query("SELECT u.id, u.name, u.email, u.role, u.member_id, cp.weight_kg FROM users u LEFT JOIN client_profiles cp ON u.id = cp.client_id WHERE u.member_id = $1;", [memberId]);
    console.log("\n✅ DB LOOKUP BY MEMBER ID SUCCESSFUL:");
    console.log(lookupRes.rows[0]);

  } catch (err) {
    await client.query('ROLLBACK');
    console.error("❌ INSERT FAILED:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

testInsert();
