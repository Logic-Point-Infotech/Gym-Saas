const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5087, async () => {
  console.log("Local test server running on port 5087");

  async function postJson(path, body) {
    return new Promise((resolve) => {
      const data = JSON.stringify(body);
      const req = http.request({
        hostname: 'localhost',
        port: 5087,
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

  const brandNewEmail = `anshul_new_coach_${Date.now()}@vyayamai.com`;

  console.log(`--- Testing Registration for Brand New Trainer Email (${brandNewEmail}) ---`);
  await postJson('/api/auth/register', { name: "Anshul Coach", email: brandNewEmail, password: "password123", role: "trainer" });

  server.close(() => {
    process.exit(0);
  });
});
