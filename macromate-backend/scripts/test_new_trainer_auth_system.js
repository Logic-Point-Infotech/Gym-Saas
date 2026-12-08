const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);

server.listen(5095, async () => {
  console.log("New Trainer Auth System Verification Test running on port 5095");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5095,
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
    const cleanEmail = `new_coach_${timestamp}@vyayamai.com`;
    const paddedEmail = `  NEW_COACH_${timestamp}@VYAYAMAI.COM   `;

    console.log("\n1. Testing New Trainer Registration with padded email...");
    const regRes = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Arjun Dev",
      email: paddedEmail,
      password: "password123",
      specialization: "Hypertrophy & Functional Strength",
      experience_years: 6,
      bio: "Certified Elite Strength & Nutrition Coach"
    });
    assert.strictEqual(regRes.status, 201, "New trainer registration should return 201 Created");
    assert.strictEqual(regRes.body.user.role, 'trainer', "Role must be trainer");
    assert.match(regRes.body.user.member_id, /^VT-\d{4}-T?\d{4,5}$/, "Permanent Trainer ID must match VT-2026-TXXXX format");
    assert.ok(regRes.body.token, "JWT token must be returned");

    const trainerMemberId = regRes.body.user.member_id;
    const trainerToken = regRes.body.token;

    console.log("\n2. Testing Duplicate Trainer Email Registration Rejection...");
    const dupRes = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Duplicate Coach",
      email: cleanEmail,
      password: "password123"
    });
    assert.strictEqual(dupRes.status, 409, "Duplicate email registration must return 409 Conflict");

    console.log("\n3. Testing Valid Trainer Login with Email...");
    const loginEmailRes = await requestApi('/api/auth/trainer/login', 'POST', {
      email: cleanEmail,
      password: "password123"
    });
    assert.strictEqual(loginEmailRes.status, 200, "Trainer login with email should return 200 OK");
    assert.strictEqual(loginEmailRes.body.user.role, 'trainer', "Logged in user role must be trainer");

    console.log("\n4. Testing Valid Trainer Login with Permanent Trainer ID...");
    const loginIdRes = await requestApi('/api/auth/trainer/login', 'POST', {
      member_id: trainerMemberId,
      password: "password123"
    });
    assert.strictEqual(loginIdRes.status, 200, "Trainer login with Trainer ID should return 200 OK");

    console.log("\n5. Testing Invalid Password Rejection...");
    const wrongPassRes = await requestApi('/api/auth/trainer/login', 'POST', {
      email: cleanEmail,
      password: "wrong_password_999"
    });
    assert.strictEqual(wrongPassRes.status, 401, "Invalid password must return 401 Unauthorized");

    console.log("\n6. Testing Client Cross-Login Rejection on Trainer Portal...");
    const clientEmail = `client_user_${timestamp}@vyayamai.com`;
    const regClient = await requestApi('/api/auth/client/register', 'POST', {
      name: "Client Athlete",
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(regClient.status, 201, "Client registration should return 201 Created");

    const crossLoginRes = await requestApi('/api/auth/trainer/login', 'POST', {
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(crossLoginRes.status, 403, "Client user login on trainer portal must return 403 Forbidden");

    console.log("\n7. Testing Session Profile Validation (/api/auth/me)...");
    const meRes = await requestApi('/api/auth/me', 'GET', null, trainerToken);
    assert.strictEqual(meRes.status, 200, "Session validation must return 200 OK");
    assert.strictEqual(meRes.body.user.role, 'trainer', "Session profile role must be trainer");

    console.log("\n🎉 ALL NEW TRAINER AUTHENTICATION SYSTEM TESTS PASSED 100%!");
  } catch (err) {
    console.error("\n❌ TEST ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
