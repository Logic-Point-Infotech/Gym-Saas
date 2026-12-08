const app = require('../index');
const http = require('http');
const assert = require('assert');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }
});

const server = http.createServer(app);

server.listen(5085, async () => {
  console.log("Local test server running on port 5085");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5085,
        path,
        method,
        headers
      }, (res) => {
        let resData = '';
        res.on('data', chunk => resData += chunk);
        res.on('end', () => {
          console.log(`[${method} ${path}] Status: ${res.statusCode}`);
          resolve({ status: res.statusCode, body: JSON.parse(resData || '{}') });
        });
      });
      if (body) req.write(data);
      req.end();
    });
  }

  try {
    console.log("\n=== 1. ASSERT CLIENT REGISTRATION & VM- PREFIX ===");
    const clientEmail = `assert_client_${Date.now()}@vyayamai.com`;
    const regClient = await requestApi('/api/auth/client/register', 'POST', {
      name: "Assert Client Athlete",
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(regClient.status, 201, "Client registration HTTP status should be 201");
    assert.strictEqual(regClient.body.user.role, 'client', "Role should be client");
    assert.match(regClient.body.user.member_id, /^VM-\d{4}-\d{5}$/, "Client Member ID must use VM-YYYY-XXXXX format");
    assert.ok(regClient.body.token, "Token should be issued");

    const clientUserId = regClient.body.user.id;
    const clientToken = regClient.body.token;

    console.log("\n=== 2. ASSERT TRAINER REGISTRATION & VT- PREFIX ===");
    const trainerEmail = `assert_coach_${Date.now()}@vyayamai.com`;
    const regTrainer = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Assert Coach Master",
      email: trainerEmail,
      password: "password123"
    });
    assert.strictEqual(regTrainer.status, 201, "Trainer registration HTTP status should be 201");
    assert.strictEqual(regTrainer.body.user.role, 'trainer', "Role should be trainer");
    assert.match(regTrainer.body.user.member_id, /^VT-\d{4}-T?\d{4,5}$/, "Trainer Member ID must use VT-YYYY-TXXXX format");
    assert.ok(regTrainer.body.token, "Token should be issued");

    const trainerUserId = regTrainer.body.user.id;
    const trainerMemberId = regTrainer.body.user.member_id;

    console.log("\n=== 3. ASSERT CLIENT LOGIN ON TRAINER PORTAL (403 REJECTED) ===");
    const clientCrossLogin = await requestApi('/api/auth/trainer/login', 'POST', {
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(clientCrossLogin.status, 403, "Client cross login on trainer portal must be 403 Forbidden");

    console.log("\n=== 4. ASSERT TRAINER LOGIN ON CLIENT PORTAL (403 REJECTED) ===");
    const trainerCrossLogin = await requestApi('/api/auth/client/login', 'POST', {
      email: trainerEmail,
      password: "password123"
    });
    assert.strictEqual(trainerCrossLogin.status, 403, "Trainer cross login on client portal must be 403 Forbidden");

    console.log("\n=== 5. ASSERT TRAINER DISCOVERY BY VT- ID ===");
    const discoveryRes = await requestApi(`/api/trainers?search=${trainerMemberId}`, 'GET');
    assert.strictEqual(discoveryRes.status, 200, "Trainer discovery should return 200 OK");
    assert.strictEqual(discoveryRes.body.count, 1, "Should find exactly 1 matching trainer");
    assert.strictEqual(discoveryRes.body.data[0].id, trainerUserId, "Discovered trainer ID must match registered trainer");

    console.log("\n=== 6. ASSERT CLIENT ASSIGNS TRAINER IN DATABASE ===");
    const assignRes = await requestApi(`/api/trainers/${trainerUserId}/request`, 'POST', null, clientToken);
    assert.strictEqual(assignRes.status, 201, "Trainer assignment should return 201 Created");
    assert.ok(assignRes.body.id, "Allocation CUID primary key should be returned");

    const dbAlloc = await pool.query("SELECT * FROM trainer_allocations WHERE id = $1;", [assignRes.body.id]);
    assert.strictEqual(dbAlloc.rows.length, 1, "Allocation row must exist in Supabase PostgreSQL database");
    assert.strictEqual(dbAlloc.rows[0].trainer_id, trainerUserId, "Trainer ID in DB allocation must match");
    assert.strictEqual(dbAlloc.rows[0].client_id, clientUserId, "Client ID in DB allocation must match");

    console.log("\n=== 7. ASSERT MEAL LOG PERSISTENCE IN DATABASE ===");
    const mealRes = await requestApi('/api/nutrition/meal', 'POST', {
      meal_type: 'AI Camera Scan',
      detected_foods: ['Paneer Tikka (150g)', 'Jeera Rice (150g)'],
      total_calories: 500,
      total_protein: 22,
      total_carbs: 60,
      total_fat: 18
    }, clientToken);
    assert.strictEqual(mealRes.status, 201, "Meal persistence should return 201 Created");
    assert.ok(mealRes.body.id, "Meal CUID primary key should be returned");

    const todayLog = await requestApi('/api/nutrition/log/today', 'GET', null, clientToken);
    assert.strictEqual(todayLog.status, 200, "Today log should return 200 OK");
    assert.strictEqual(todayLog.body.total_calories, 500, "Daily total calories must be 500");
    assert.strictEqual(todayLog.body.meals.length, 1, "Daily meals count must be 1");

    console.log("\n=== 8. ASSERT OWNER RECRUITMENT & REMOVAL OPERATIONS ===");
    const recruitRes = await requestApi('/api/auth/owner/recruit', 'POST', {
      member_id: clientEmail, // or member_id
      gym_id: 'gym_test_999'
    });
    // Try recruiting with member_id
    const recruitClientRes = await requestApi('/api/auth/owner/recruit', 'POST', {
      member_id: regClient.body.user.member_id,
      gym_id: 'gym_test_999'
    });
    assert.strictEqual(recruitClientRes.status, 200, "Owner recruitment should return 200 OK");
    assert.strictEqual(recruitClientRes.body.user.gym_id, 'gym_test_999', "Client gym_id must match recruited gym");

    const removeClientRes = await requestApi('/api/auth/owner/remove', 'POST', {
      member_id: regClient.body.user.member_id
    });
    assert.strictEqual(removeClientRes.status, 200, "Owner removal should return 200 OK");
    assert.strictEqual(removeClientRes.body.user.gym_id, null, "Client gym_id should be cleared to null upon removal");

    console.log("\n🎉 ALL STRICT SYSTEM ASSERTIONS PASSED 100%!");

  } catch (err) {
    console.error("\n❌ SYSTEM ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    await pool.end();
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
});
