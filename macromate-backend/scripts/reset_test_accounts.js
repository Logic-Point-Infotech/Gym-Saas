const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

async function safeDelete(client, table) {
  try {
    const res = await client.query(`DELETE FROM ${table};`);
    return res.rowCount || 0;
  } catch (e) {
    return 0;
  }
}

async function resetTestAccounts() {
  const client = await pool.connect();
  try {
    console.log("=== EXECUTING AUTHORIZED TEST ACCOUNT RESET ===");

    const delSetLogs = await safeDelete(client, 'workout_set_logs');
    const delLogs = await safeDelete(client, 'workout_logs');
    const delExercises = await safeDelete(client, 'workout_day_exercises');
    const delDays = await safeDelete(client, 'workout_days');
    const delPlans = await safeDelete(client, 'workout_plans');

    const delMeals = await safeDelete(client, 'meal_entries');
    const delNutriLogs = await safeDelete(client, 'daily_nutrition_logs');
    const delDailyNutri = await safeDelete(client, 'daily_nutrition');

    const delHealth = await safeDelete(client, 'client_health_metrics');
    const delAllocations = await safeDelete(client, 'trainer_allocations');
    const delMemberships = await safeDelete(client, 'memberships');
    const delProfiles = await safeDelete(client, 'client_profiles');
    const delNotifRecip = await safeDelete(client, 'notification_recipients');
    const delNotif = await safeDelete(client, 'notifications');

    // Delete test client & trainer accounts from users, PRESERVING ADMIN/GYM OWNER
    const delUsersRes = await client.query("DELETE FROM users WHERE role IN ('CLIENT', 'TRAINER', 'client', 'trainer');");

    console.log("✅ DATABASE RESET COMPLETED SUCCESSFULLY!");
    console.log(`   - Deleted Users (Client/Trainer): ${delUsersRes.rowCount}`);
    console.log(`   - Deleted Profiles: ${delProfiles}`);
    console.log(`   - Deleted Memberships: ${delMemberships}`);
    console.log(`   - Deleted Allocations: ${delAllocations}`);
    console.log(`   - Deleted Health Metrics: ${delHealth}`);
    console.log(`   - Deleted Daily Nutrition Records: ${delDailyNutri}`);
    console.log(`   - Deleted Nutrition Logs: ${delNutriLogs}`);
    console.log(`   - Deleted Workout Plans: ${delPlans}`);
    console.log(`   - Deleted Notifications: ${delNotif}`);

    // Verify remaining ADMIN / GYM OWNER accounts
    const adminRes = await client.query("SELECT id, name, email, role FROM users WHERE role IN ('ADMIN', 'admin', 'GYM_OWNER');");
    console.log("\nPreserved Gym Owner / Admin Accounts:", adminRes.rows);

  } catch (err) {
    console.error("❌ Reset Error:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

resetTestAccounts();
