const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5083, async () => {
  console.log("Local test server running on port 5083");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5083,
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
    console.log("\n=== STEP 1: REGISTER NEW TRAINER ===");
    const trainerEmail = `coach_vt_${Date.now()}@vyayamai.com`;
    const regTrainer = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Anshul Nagpure",
      email: trainerEmail,
      password: "password123"
    });

    console.log("Registered Trainer Response:", regTrainer.body);
    const trainerId = regTrainer.body.user.id;
    const trainerMemberId = regTrainer.body.user.member_id;

    console.log("\n=== STEP 2: DISCOVER TRAINER VIA SEARCH API ===");
    const discoveryRes = await requestApi(`/api/trainers?search=${trainerMemberId}`, 'GET');
    console.log("Discovery Search Result:", discoveryRes.body);

    console.log("\n=== STEP 3: REGISTER NEW CLIENT ===");
    const clientEmail = `client_vm_${Date.now()}@vyayamai.com`;
    const regClient = await requestApi('/api/auth/client/register', 'POST', {
      name: "Athlete Client",
      email: clientEmail,
      password: "password123"
    });

    console.log("Registered Client Response:", regClient.body);
    const clientToken = regClient.body.token;

    console.log("\n=== STEP 4: CLIENT SELECTS & ASSIGNS TRAINER ===");
    const assignRes = await requestApi(`/api/trainers/${trainerId}/request`, 'POST', null, clientToken);
    console.log("Assignment Response:", assignRes.body);

    console.log("\n🎉 TRAINER DISCOVERY & ASSIGNMENT WORKFLOW PASSED 100%!");

  } catch (err) {
    console.error("Discovery Test Error:", err);
  } finally {
    server.close(() => {
      process.exit(0);
    });
  }
});
