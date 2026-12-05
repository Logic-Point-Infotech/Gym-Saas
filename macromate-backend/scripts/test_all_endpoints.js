const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5095, async () => {
  console.log("Local test server running on port 5095");

  async function testPath(path, method = 'GET', body = null) {
    return new Promise((resolve) => {
      const options = {
        hostname: 'localhost',
        port: 5095,
        path,
        method,
        headers: { 'Content-Type': 'application/json' }
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          console.log(`[${method}] ${path} -> Status: ${res.statusCode}`);
          resolve({ status: res.statusCode, body: data });
        });
      });

      req.on('error', (err) => {
        console.error(`[${method}] ${path} Error: ${err.message}`);
        resolve({ status: 500, error: err.message });
      });

      if (body) {
        req.write(JSON.stringify(body));
      }
      req.end();
    });
  }

  console.log("\n=== TESTING VYAYAMAI BACKEND ENDPOINTS ===");
  await testPath('/api/health');
  await testPath('/api/memberships/plans');
  await testPath('/api/trainers');
  await testPath('/api/ai/daily-briefing', 'POST', { trainer_name: 'Coach Uday Patil' });

  server.close(() => {
    console.log("Local test server closed.");
    process.exit(0);
  });
});
