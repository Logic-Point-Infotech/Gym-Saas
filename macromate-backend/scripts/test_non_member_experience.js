const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);

server.listen(5098, async () => {
  console.log("Non-Member Experience & Member History Test running on port 5098");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5098,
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
    const clientEmail = `new_nonmember_${timestamp}@vyayamai.com`;

    console.log("\n1. Testing Brand-New Client Account (State A: New Member)...");
    const regRes = await requestApi('/api/auth/client/register', 'POST', {
      name: "New Athlete",
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(regRes.status, 201, "New client registration should return 201 Created");
    const clientToken = regRes.body.token;
    const clientMemberId = regRes.body.user.member_id;

    console.log("Checking Member History for New Account...");
    const historyStateA = await requestApi('/api/profile/member-history', 'GET', null, clientToken);
    assert.strictEqual(historyStateA.status, 200, "Member history request must return 200 OK");
    assert.strictEqual(historyStateA.body.is_former_member, false, "Brand new account must have is_former_member = false");
    assert.strictEqual(historyStateA.body.memberships.length, 0, "Brand new account must have 0 memberships");
    assert.strictEqual(historyStateA.body.workout_history.length, 0, "Brand new account must have 0 workouts");

    console.log("\n2. Testing Workout Logging & Last 5 Days Persistence...");
    const logWorkoutRes = await requestApi('/api/workout/log', 'POST', {
      logged_date: new Date().toISOString().split('T')[0],
      duration_minutes: 50,
      notes: "Hypertrophy Push Session"
    }, clientToken);
    assert.strictEqual(logWorkoutRes.status, 201, "Logging workout should return 201 Created");

    console.log("Checking Last 5 Days Workout History...");
    const historyAfterWorkout = await requestApi('/api/profile/member-history', 'GET', null, clientToken);
    assert.strictEqual(historyAfterWorkout.status, 200, "Member history request must return 200 OK");
    assert.ok(historyAfterWorkout.body.recent_workouts_5_days.length >= 1, "Last 5 days section must contain logged workout");
    assert.ok(historyAfterWorkout.body.recent_workouts_5_days[0].completed_sets >= 1, "Completed sets count must be at least 1");

    console.log("\n3. Testing Gym Owner Recruitment & Subsequent Removal (State B: Former Member)...");
    const recruitRes = await requestApi('/api/auth/owner/recruit', 'POST', {
      member_id: clientMemberId,
      gym_id: "gym_test_888"
    });
    assert.strictEqual(recruitRes.status, 200, "Owner recruitment should return 200 OK");

    const removeRes = await requestApi('/api/auth/owner/remove', 'POST', {
      member_id: clientMemberId
    });
    assert.strictEqual(removeRes.status, 200, "Owner removal should return 200 OK");

    console.log("Checking Member History for Former Member...");
    const historyStateB = await requestApi('/api/profile/member-history', 'GET', null, clientToken);
    assert.strictEqual(historyStateB.status, 200, "Member history request must return 200 OK");
    assert.strictEqual(historyStateB.body.is_former_member, true, "Removed member must be flagged as is_former_member = true");
    assert.ok(historyStateB.body.recent_workouts_5_days.length >= 1, "Former member must retain historical workout records");

    console.log("\n🎉 ALL NON-MEMBER EXPERIENCE & MEMBER HISTORY TESTS PASSED 100%!");
  } catch (err) {
    console.error("\n❌ TEST ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
