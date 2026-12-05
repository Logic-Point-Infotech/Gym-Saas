const app = require('../index');
const http = require('http');

const server = http.createServer(app);

server.listen(5097, async () => {
  console.log("Local test server running on port 5097");

  async function postJson(path, body, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5097,
        path,
        method: body ? 'POST' : 'GET',
        headers
      }, (res) => {
        let resData = '';
        res.on('data', chunk => resData += chunk);
        res.on('end', () => {
          console.log(`[${body ? 'POST' : 'GET'} ${path}] Status: ${res.statusCode}`);
          console.log(`Response: ${resData}\n`);
          resolve({ status: res.statusCode, body: JSON.parse(resData || '{}') });
        });
      });
      if (body) req.write(data);
      req.end();
    });
  }

  console.log("--- 1. Testing Trainer Login with Portal Role Enforcement ---");
  const loginRes = await postJson('/api/auth/login', { email: 'trainer@macromate.com', password: 'password123', portal_role: 'trainer' });

  console.log("--- 2. Testing Session Validation /GET /api/auth/me ---");
  await postJson('/api/auth/me', null, loginRes.body.token);

  console.log("--- 3. Testing Forgot Password ---");
  await postJson('/api/auth/forgot-password', { email: 'client@macromate.com' });

  console.log("--- 4. Testing Reset Password ---");
  await postJson('/api/auth/reset-password', { email: 'client@macromate.com', token: 'demo_token', new_password: 'newpassword123' });

  console.log("--- 5. Testing Role Mismatch Rejection ---");
  await postJson('/api/auth/login', { member_id: 'MM-2026-00001', password: 'password123', portal_role: 'trainer' });

  server.close(() => {
    process.exit(0);
  });
});
