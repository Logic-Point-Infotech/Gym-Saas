const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5086, async () => {
  console.log("Local test server running on port 5086");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5086,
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
    const testEmail = `meal_test_${Date.now()}@vyayamai.com`;
    console.log("\n=== STEP 1: REGISTER NEW MEMBER ===");
    const regRes = await requestApi('/api/auth/register', 'POST', {
      name: "Meal Test Athlete",
      email: testEmail,
      password: "password123",
      role: 'client'
    });

    const token = regRes.body.token;
    const memberId = regRes.body.user.member_id;

    console.log("\n=== STEP 2: GET INITIAL TODAY NUTRITION LOG ===");
    const initialLog = await requestApi('/api/nutrition/log/today', 'GET', null, token);
    console.log("Initial Log:", initialLog.body);

    console.log("\n=== STEP 3: SAVE SCANNED MEAL TO LOGS ===");
    const saveMealRes = await requestApi('/api/nutrition/meal', 'POST', {
      meal_type: 'AI Camera Scan',
      detected_foods: ['Paneer Tikka (150g)', 'Jeera Rice (150g)'],
      total_calories: 500,
      total_protein: 22,
      total_carbs: 60,
      total_fat: 18,
      image_url: 'file://tmp/meal_photo.jpg'
    }, token);

    console.log("Save Meal Response:", saveMealRes.body);

    console.log("\n=== STEP 4: GET UPDATED TODAY NUTRITION LOG FROM DB ===");
    const updatedLog = await requestApi('/api/nutrition/log/today', 'GET', null, token);
    console.log("Updated Log from DB:", updatedLog.body);

    if (updatedLog.body.meals && updatedLog.body.meals.length > 0 && updatedLog.body.total_calories === 500) {
      console.log("\n🎉 MEAL PERSISTENCE TEST PASSED 100%! Saved meal retrieved from DB!");
    } else {
      console.error("\n❌ MEAL PERSISTENCE TEST FAILED!");
    }

  } catch (err) {
    console.error("Test Error:", err);
  } finally {
    server.close(() => {
      process.exit(0);
    });
  }
});
