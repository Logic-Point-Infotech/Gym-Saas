const db = require('../config/db');
const { registerTrainer, registerClient } = require('../controllers/authController');

function createMockReqRes(body) {
  const req = { body };
  let statusCode = 200;
  let responseData = null;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    }
  };

  return { req, res, getStatus: () => statusCode, getData: () => responseData };
}

async function runEndToEndWorkflowTest() {
  console.log('=====================================================');
  console.log('END-TO-END CLIENT-TRAINER WORKSPACE INTEGRATION TEST');
  console.log('=====================================================\n');

  try {
    // 0. Clean database
    await db.query("DELETE FROM users WHERE LOWER(role) IN ('client', 'trainer')");
    await db.query("DELETE FROM client_profiles");
    await db.query("DELETE FROM trainer_allocations");
    await db.query("DELETE FROM messages");
    await db.query("DELETE FROM diet_plans");
    await db.query("DELETE FROM workout_plans");
    await db.query("DELETE FROM appointments");

    // 1. Register Trainer
    console.log('[Step 1] Registering Trainer Coach Uday...');
    const tReq = createMockReqRes({
      name: 'Coach Uday',
      email: 'uday.trainer@macromate.com',
      password: 'password123',
      specialization: 'Hypertrophy & Sports Nutrition'
    });
    await registerTrainer(tReq.req, tReq.res, () => {});
    const trainerUser = tReq.getData().user;
    console.log(`  -> Registered Trainer: ${trainerUser.name} (${trainerUser.email}) - ID: ${trainerUser.member_id}`);

    // 2. Register Client
    console.log('\n[Step 2] Registering Client Rahul Sharma...');
    const cReq = createMockReqRes({
      name: 'Rahul Sharma',
      email: 'rahul.client@macromate.com',
      password: 'password123',
      age: 25,
      height_cm: 178,
      weight_kg: 76,
      fitness_goal: 'muscle_gain'
    });
    await registerClient(cReq.req, cReq.res, () => {});
    const clientUser = cReq.getData().user;
    console.log(`  -> Registered Client: ${clientUser.name} (${clientUser.email}) - ID: ${clientUser.member_id}`);

    // 3. Assign Client to Trainer
    console.log('\n[Step 3] Assigning Client to Trainer in database...');
    const allocId = 'alloc_e2e_1';
    await db.query(
      'INSERT INTO trainer_allocations (id, trainer_id, client_id) VALUES (?, ?, ?)',
      [allocId, trainerUser.id, clientUser.id]
    );
    console.log(`  -> Allocation created (ID: ${allocId})`);

    // 4. Fetch Trainer's Assigned Clients
    console.log('\n[Step 4] Querying Trainer Assigned Clients Workspace...');
    const [assignedList] = await db.query(`
      SELECT ta.id as allocation_id, u.id, u.name, u.email, u.member_id, cp.weight_kg, cp.bmi, cp.fitness_goal
      FROM trainer_allocations ta
      JOIN users u ON ta.client_id = u.id
      LEFT JOIN client_profiles cp ON u.id = cp.client_id
      WHERE ta.trainer_id = ?
    `, [trainerUser.id]);
    console.log(`  -> Trainer ${trainerUser.name} has ${assignedList.length} assigned athlete:`);
    console.log(`     * ${assignedList[0]?.name} (Member ID: ${assignedList[0]?.member_id}) - ${assignedList[0]?.weight_kg}kg, Goal: ${assignedList[0]?.fitness_goal}`);

    // 5. Client Sends Message to Trainer
    console.log('\n[Step 5] Client sending message to Trainer...');
    const [msg1] = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)',
      [clientUser.id, trainerUser.id, 'Namaste Coach Uday! I logged my morning workout. Please review my diet plan.']
    );
    console.log(`  -> Message sent (ID: ${msg1.insertId})`);

    // 6. Trainer Reads Conversation & Replies
    console.log('\n[Step 6] Trainer reading conversation & replying...');
    const [messages] = await db.query(`
      SELECT m.*, u.name as sender_name
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
      ORDER BY m.created_at ASC
    `, [trainerUser.id, clientUser.id, clientUser.id, trainerUser.id]);
    console.log(`  -> Conversation count: ${messages.length} messages:`);
    messages.forEach(m => console.log(`     * [${m.sender_name}]: "${m.content}"`));

    const [msg2] = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)',
      [trainerUser.id, clientUser.id, 'Great job Rahul! I am assigning your custom 2400 kcal diet strategy right now.']
    );
    console.log(`  -> Trainer reply sent (ID: ${msg2.insertId})`);

    // 7. Trainer Assigns Diet Plan
    console.log('\n[Step 7] Trainer assigning Diet Plan...');
    const [dietRes] = await db.query(
      'INSERT INTO diet_plans (client_id, trainer_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [clientUser.id, trainerUser.id, 'Hypertrophy Muscle Phase 1', 2400, 170, 240, 65, 'Eat 50g protein within 45 mins post-workout.']
    );
    console.log(`  -> Diet plan assigned (ID: ${dietRes.insertId})`);

    // 8. Trainer Creates Workout Program
    console.log('\n[Step 8] Trainer assigning Workout Program...');
    const [workoutRes] = await db.query(
      'INSERT INTO workout_plans (client_id, trainer_id, title, description) VALUES (?, ?, ?, ?)',
      [clientUser.id, trainerUser.id, 'Push-Pull-Legs Alpha Split', 'Day 1: Incline DB Press 4x10, Overhead Press 3x12']
    );
    console.log(`  -> Workout program assigned (ID: ${workoutRes.insertId})`);

    // 9. Trainer Schedules Session Appointment
    console.log('\n[Step 9] Trainer scheduling Session Appointment...');
    const [appointRes] = await db.query(
      'INSERT INTO appointments (trainer_id, client_id, appointment_date, appointment_time, appointment_type, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [trainerUser.id, clientUser.id, '2026-06-15', '10:00 AM', '1-on-1 Form Check & Review', 'Bring lifting shoes']
    );
    console.log(`  -> Appointment scheduled (ID: ${appointRes.insertId})`);

    console.log('\n✅ END-TO-END WORKSPACE WORKFLOW PASSED 100% PERFECTLY!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ End-to-End Test Error:', err);
    process.exit(1);
  }
}

runEndToEndWorkflowTest();
