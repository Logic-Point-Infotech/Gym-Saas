const db = require('../config/db');

async function inspectDb() {
  console.log('=== INSPECTING DATABASE USERS & ASSOCIATED DATA ===');
  try {
    const [users] = await db.query('SELECT id, name, email, role, member_id, created_at FROM users');
    console.log(`Total users in DB: ${users.length}`);
    users.forEach(u => console.log(`  User #${u.id}: [${u.role}] ${u.name} (${u.email}) - ID: ${u.member_id}`));

    const [clients] = await db.query("SELECT COUNT(*) as cnt FROM users WHERE LOWER(role) = 'client'");
    const [trainers] = await db.query("SELECT COUNT(*) as cnt FROM users WHERE LOWER(role) = 'trainer'");
    const [clientProfiles] = await db.query("SELECT COUNT(*) as cnt FROM client_profiles");
    const [allocations] = await db.query("SELECT COUNT(*) as cnt FROM trainer_allocations");

    console.log(`Clients count: ${clients[0]?.cnt}`);
    console.log(`Trainers count: ${trainers[0]?.cnt}`);
    console.log(`Client Profiles count: ${clientProfiles[0]?.cnt}`);
    console.log(`Trainer Allocations count: ${allocations[0]?.cnt}`);

    process.exit(0);
  } catch (err) {
    console.error('Inspect DB Error:', err);
    process.exit(1);
  }
}

inspectDb();
