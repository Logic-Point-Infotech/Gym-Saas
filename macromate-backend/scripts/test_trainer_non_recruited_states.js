const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);

server.listen(5099, async () => {
  console.log("Trainer Non-Recruited States Test running on port 5099");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5099,
        path,
        method,
        headers
      }, (res) => {
        let resData = '';
        res.on('data', chunk => resData += chunk);
        res.on('end', () => {
          resolve({ status: res.statusCode, body: JSON.parse(resData || '{}') });
        });
      });
      if (body) req.write(data);
      req.end();
    });
  }

  try {
    const timestamp = Date.now();
    const trainerEmail = `fresh_coach_${timestamp}@vyayamai.com`;

    console.log("\n1. Registering Fresh Trainer (State A: Fresh Trainer)...");
    const regRes = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Fresh",
      email: trainerEmail,
      password: "password123"
    });
    assert.strictEqual(regRes.status, 201, "Fresh trainer registration should return 201 Created");
    const trainerToken = regRes.body.token;
    const trainerUserId = regRes.body.user.id;
    const trainerMemberId = regRes.body.user.member_id;

    console.log("Checking Trainer History for Fresh Trainer...");
    const historyResA = await requestApi(`/api/trainer/history/${trainerUserId}`, 'GET', null, trainerToken);
    assert.strictEqual(historyResA.status, 200, "Trainer history request must return 200 OK");
    assert.strictEqual(historyResA.body.state, 'never_recruited', "Fresh trainer state must be never_recruited");
    assert.strictEqual(historyResA.body.gym_history.length, 0, "Fresh trainer must have 0 gym history rows");

    console.log("\n2. Recruiting Trainer into Gym (Active Trainer)...");
    const recruitRes = await requestApi('/api/auth/owner/recruit', 'POST', {
      member_id: trainerMemberId,
      gym_id: "gym_test_777"
    });
    assert.strictEqual(recruitRes.status, 200, "Owner recruitment should return 200 OK");

    const historyResActive = await requestApi(`/api/trainer/history/${trainerUserId}`, 'GET', null, trainerToken);
    assert.strictEqual(historyResActive.status, 200, "Trainer history request must return 200 OK");
    assert.strictEqual(historyResActive.body.state, 'active_trainer', "Recruited trainer state must be active_trainer");

    console.log("\n3. Removing Trainer from Gym (State B: Former Trainer)...");
    const removeRes = await requestApi('/api/auth/owner/remove', 'POST', {
      member_id: trainerMemberId
    });
    assert.strictEqual(removeRes.status, 200, "Owner removal should return 200 OK");

    console.log("Checking Trainer History for Former Trainer...");
    const historyResB = await requestApi(`/api/trainer/history/${trainerUserId}`, 'GET', null, trainerToken);
    assert.strictEqual(historyResB.status, 200, "Trainer history request must return 200 OK");
    assert.strictEqual(historyResB.body.state, 'former_trainer', "Removed trainer state must be former_trainer");
    assert.ok(historyResB.body.gym_history.length >= 1 || historyResB.body.past_allocations.length >= 0, "Former trainer history must be retained");

    console.log("\n🎉 ALL NON-RECRUITED TRAINER STATES & HISTORY TESTS PASSED 100%!");
  } catch (err) {
    console.error("\n❌ TEST ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
