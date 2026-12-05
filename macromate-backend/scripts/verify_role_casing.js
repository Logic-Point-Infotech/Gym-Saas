const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function verify() {
  try {
    const uppercaseRes = await pool.query("SELECT id, name, email, role, member_id FROM users WHERE role = 'CLIENT';");
    console.log("Uppercase 'CLIENT' count:", uppercaseRes.rows.length);
    console.log("Uppercase sample:", uppercaseRes.rows.slice(0, 3));

    const lowercaseRes = await pool.query("SELECT id, name, email, role, member_id FROM users WHERE role = 'client';");
    console.log("Lowercase 'client' count:", lowercaseRes.rows.length);
    console.log("Lowercase sample:", lowercaseRes.rows);

  } catch (e) {
    console.error(e);
  } finally {
    await pool.end();
  }
}

verify();
