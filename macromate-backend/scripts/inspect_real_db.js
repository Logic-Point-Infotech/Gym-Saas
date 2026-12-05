const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function inspectMemberships() {
  try {
    console.log("=== CHECKING MEMBERSHIPS COLUMNS ===");
    const res = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'memberships';
    `);
    console.log(res.rows);
  } catch (err) {
    console.error("Inspect Error:", err);
  } finally {
    await pool.end();
  }
}

inspectMemberships();
