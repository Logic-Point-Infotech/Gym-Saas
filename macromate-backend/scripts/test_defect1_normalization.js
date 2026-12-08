const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);

server.listen(5092, async () => {
  console.log("Defect 1 Verification Test running on port 5092");

  async function requestApi(path, method, body = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const req = http.request({
        hostname: 'localhost',
        port: 5092,
        path,
        method,
        headers: { 'Content-Type': 'application/json' }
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
    const email1 = `distinct_trainer_1_${timestamp}@vyayamai.com`;
    const email2 = `distinct_trainer_2_${timestamp}@vyayamai.com`;
    const email3 = `distinct_trainer_3_${timestamp}@vyayamai.com`;

    console.log("\n1. Registering Trainer 1 with Email 1...");
    const reg1 = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach One",
      email: email1,
      password: "password123"
    });
    assert.strictEqual(reg1.status, 201, "First unique trainer email registration must succeed (201)");

    console.log("2. Registering Trainer 2 with Email 2...");
    const reg2 = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Two",
      email: email2,
      password: "password123"
    });
    assert.strictEqual(reg2.status, 201, "Second unique trainer email registration must succeed (201)");

    console.log("3. Registering Trainer 3 with Email 3...");
    const reg3 = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Three",
      email: email3,
      password: "password123"
    });
    assert.strictEqual(reg3.status, 201, "Third unique trainer email registration must succeed (201)");

    console.log("4. Attempting duplicate registration of Email 1 with different capitalization & whitespace...");
    const regDup = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Duplicate",
      email: `  ${email1.toUpperCase()}   `,
      password: "password123"
    });
    assert.strictEqual(regDup.status, 409, "Duplicate email attempt with uppercase/whitespace must return 409 Conflict");

    console.log("\n🎉 DEFECT 1 REGISTRATION UNIQUENESS & NORMALIZATION VERIFIED 100%!");
  } catch (err) {
    console.error("❌ DEFECT 1 VERIFICATION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
