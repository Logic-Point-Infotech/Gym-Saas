const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5089, async () => {
  console.log("Local test server running on port 5089");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5089,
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
    const testEmail = `profile_test_${Date.now()}@vyayamai.com`;
    const testPassword = "password123";
    const testName = "John Vyayamai Athlete";

    console.log("\n=== STEP 1: REGISTER NEW MEMBER ON CENTRAL DB ===");
    const regRes = await requestApi('/api/auth/register', 'POST', {
      name: testName,
      email: testEmail,
      password: testPassword,
      age: 28,
      gender: 'male',
      height_cm: 185,
      weight_kg: 82,
      fitness_goal: 'muscle_gain',
      dietary_preference: 'non_veg',
      role: 'client'
    });

    console.log("Registration Response:", regRes.body);

    const generatedMemberId = regRes.body.user.member_id;
    const generatedUserId = regRes.body.user.id;

    console.log(`\n=== STEP 2: LOGIN AS NEW MEMBER (${generatedMemberId}) ===`);
    const loginRes = await requestApi('/api/auth/login', 'POST', {
      member_id: generatedMemberId,
      password: testPassword,
      portal_role: 'client'
    });

    console.log("\n=== STEP 3: PROFILE FETCH /GET /api/profile ===");
    const profileRes = await requestApi('/api/profile', 'GET', null, loginRes.body.token);
    console.log("Fetched Profile from DB:", profileRes.body);

    if (profileRes.body.name === testName && profileRes.body.member_id === generatedMemberId) {
      console.log("\n🎉 PROFILE FETCH RETURNED EXACT NEWLY REGISTERED DB USER!");
    } else {
      console.error("\n❌ PROFILE TEST FAILED: Name/MemberID mismatch!");
    }

  } catch (err) {
    console.error("E2E Test Exception:", err);
  } finally {
    server.close(() => {
      process.exit(0);
    });
  }
});
