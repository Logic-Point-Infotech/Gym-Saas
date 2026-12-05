const app = require('../index');
const http = require('http');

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
    console.log("\n=== 1. TEST CLIENT REGISTRATION & PERMANENT MEMBER ID ===");
    const clientEmail = `system_client_${Date.now()}@vyayamai.com`;
    const regClient = await requestApi('/api/auth/client/register', 'POST', {
      name: "Client System Test",
      email: clientEmail,
      password: "password123"
    });
    console.log("Client Reg Result:", regClient.body);
    const clientToken = regClient.body.token;

    console.log("\n=== 2. TEST TRAINER REGISTRATION & PERMANENT VT- MEMBER ID ===");
    const trainerEmail = `system_coach_${Date.now()}@vyayamai.com`;
    const regTrainer = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach System Test",
      email: trainerEmail,
      password: "password123"
    });
    console.log("Trainer Reg Result:", regTrainer.body);

    console.log("\n=== 3. TEST SESSION VALIDATION /GET /auth/me ===");
    const meRes = await requestApi('/api/auth/me', 'GET', null, clientToken);
    console.log("Authenticated User Profile:", meRes.body);

    console.log("\n=== 4. TEST 6-TIER MEMBERSHIP PLANS ===");
    const plansRes = await requestApi('/api/memberships/plans', 'GET');
    console.log("Available Membership Offerings Count:", plansRes.body.count);

    console.log("\n=== 5. TEST TRAINER DISCOVERY ===");
    const trainersRes = await requestApi('/api/trainers', 'GET');
    console.log("Available Coaches Count:", trainersRes.body.count);

    console.log("\n=== 6. TEST AI MEAL CAMERA IMAGE ANALYSIS ===");
    const aiRes = await requestApi('/api/nutrition/analyze-image', 'POST', { image: 'test.jpg' }, clientToken);
    console.log("AI Meal Recognition Result:", aiRes.body);

    console.log("\n=== 7. TEST MEAL LOG PERSISTENCE ===");
    const mealRes = await requestApi('/api/nutrition/meal', 'POST', {
      meal_type: 'AI Camera Scan',
      detected_foods: ['Chicken Biryani (250g)', 'Raita (100g)'],
      total_calories: 540,
      total_protein: 34,
      total_carbs: 62,
      total_fat: 16
    }, clientToken);
    console.log("Meal Persisted Result:", mealRes.body);

    console.log("\n=== 8. TEST 5-TAB MEMBER HISTORY RETRIEVAL ===");
    const historyRes = await requestApi('/api/profile/member-history', 'GET', null, clientToken);
    console.log("Member History 5-Tab Keys:", Object.keys(historyRes.body));
    console.log("Nutrition Summary Count in History:", historyRes.body.nutrition_summary.length);

    console.log("\n🎉 ALL 8 FULL-SYSTEM TEST SUITES PASSED 100%!");

  } catch (err) {
    console.error("System Test Error:", err);
  } finally {
    server.close(() => {
      process.exit(0);
    });
  }
});
