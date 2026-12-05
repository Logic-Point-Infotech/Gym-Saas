const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function checkEmail() {
  try {
    const email = "Groutbhardenge123@gmail.com".trim().toLowerCase();
    console.log(`Checking database for email: '${email}'...`);

    const res = await pool.query("SELECT id, name, email, role, member_id FROM users WHERE LOWER(email) = $1;", [email]);
    console.log("Matching rows count:", res.rows.length);
    console.log("Matching rows:", res.rows);

    const allTrainers = await pool.query("SELECT id, name, email, role, member_id FROM users WHERE role = 'TRAINER';");
    console.log("\nAll Trainers in DB count:", allTrainers.rows.length);
    console.log("All Trainers sample:", allTrainers.rows);

  } catch (err) {
    console.error("Check Email Error:", err);
  } finally {
    await pool.end();
  }
}

checkEmail();
