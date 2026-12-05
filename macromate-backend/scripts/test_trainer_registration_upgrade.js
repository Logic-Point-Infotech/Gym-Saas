const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5088, async () => {
  console.log("Local test server running on port 5088");

  async function postJson(path, body) {
    return new Promise((resolve) => {
      const data = JSON.stringify(body);
      const req = http.request({
        hostname: 'localhost',
        port: 5088,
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

  const existingClientEmail = `client_upgrade_${Date.now()}@vyayamai.com`;

  console.log("--- 1. Registering account as Client ---");
  await postJson('/api/auth/register', { name: "Client Coach Dual", email: existingClientEmail, password: "password123", role: "client" });

  console.log("--- 2. Onboarding same email as Trainer ---");
  await postJson('/api/auth/register', { name: "Client Coach Dual", email: existingClientEmail, password: "password123", role: "trainer" });

  console.log("--- 3. Registering brand new Trainer account ---");
  const newTrainerEmail = `new_coach_${Date.now()}@vyayamai.com`;
  await postJson('/api/auth/register', { name: "Coach Rahul", email: newTrainerEmail, password: "password123", role: "trainer" });

  server.close(() => {
    process.exit(0);
  });
});
