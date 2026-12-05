const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function verifyAdminLookup() {
  try {
    const memberId = 'MM-2026-00017';
    console.log(`Searching Admin Dashboard DB for member_id = '${memberId}'...`);

    const res = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.member_id, u.status, u.approval_status, u.created_at,
              cp.age, cp.height_cm, cp.weight_kg, cp.bmi, cp.fitness_goal
       FROM users u
       LEFT JOIN client_profiles cp ON u.id = cp.client_id
       WHERE u.role = 'CLIENT' AND u.member_id = $1;`,
      [memberId]
    );

    if (res.rows.length > 0) {
      console.log("✅ GYM OWNER ADMIN DASHBOARD LOOKUP SUCCESSFUL!");
      console.log("Found Member Record:", res.rows[0]);
    } else {
      console.error("❌ MEMBER NOT FOUND IN ADMIN DASHBOARD LOOKUP!");
    }
  } catch (err) {
    console.error("Error during Admin Dashboard lookup:", err);
  } finally {
    await pool.end();
  }
}

verifyAdminLookup();
