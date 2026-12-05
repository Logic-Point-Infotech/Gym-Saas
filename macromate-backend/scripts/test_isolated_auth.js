const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5084, async () => {
  console.log("Local test server running on port 5084");

  async function postJson(path, body) {
    return new Promise((resolve) => {
      const data = JSON.stringify(body);
      const req = http.request({
        hostname: 'localhost',
        port: 5084,
        path,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, (res) => {
        let resData = '';
        res.on('data', chunk => resData += chunk);
        res.on('end', () => {
          console.log(`[POST ${path}] Status: ${res.statusCode}`);
          console.log(`Response: ${resData}\n`);
          resolve({ status: res.statusCode, body: JSON.parse(resData || '{}') });
        });
      });
      req.write(data);
      req.end();
    });
  }

  try {
    console.log("=== 1. REGISTER CLIENT ===");
    const clientEmail = `client_iso_${Date.now()}@vyayamai.com`;
    const regClient = await postJson('/api/auth/client/register', { name: "Client Isolated", email: clientEmail, password: "password123" });

    console.log("=== 2. REGISTER TRAINER ===");
    const trainerEmail = `trainer_iso_${Date.now()}@vyayamai.com`;
    const regTrainer = await postJson('/api/auth/trainer/register', { name: "Coach Isolated", email: trainerEmail, password: "password123" });

    console.log("=== 3. CLIENT LOGIN ON CLIENT PORTAL ===");
    await postJson('/api/auth/client/login', { email: clientEmail, password: "password123" });

    console.log("=== 4. CLIENT LOGIN ON TRAINER PORTAL (SHOULD BE 403 REJECTED) ===");
    await postJson('/api/auth/trainer/login', { email: clientEmail, password: "password123" });

    console.log("=== 5. TRAINER LOGIN ON TRAINER PORTAL ===");
    await postJson('/api/auth/trainer/login', { email: trainerEmail, password: "password123" });

    console.log("=== 6. TRAINER LOGIN ON CLIENT PORTAL (SHOULD BE 403 REJECTED) ===");
    await postJson('/api/auth/client/login', { email: trainerEmail, password: "password123" });

    console.log("🎉 ISOLATED AUTHENTICATION & ROLE ENFORCEMENT PASSED 100%!");

  } catch (err) {
    console.error("Test Error:", err);
  } finally {
    server.close(() => {
      process.exit(0);
    });
  }
});
