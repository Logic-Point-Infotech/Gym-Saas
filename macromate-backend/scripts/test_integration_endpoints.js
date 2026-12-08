const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);
const API_KEY = 'vyayamai_integration_secret_key_2026';

server.listen(5091, async () => {
  console.log("Shared Backend Integration Endpoints Test running on port 5091");

  async function requestApi(path, method, body = null, apiKey = null, gymId = 'gym_mumbai_01') {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers['X-Integration-API-Key'] = apiKey;
        headers['X-Gym-ID'] = gymId;
      }

      const req = http.request({
        hostname: 'localhost',
        port: 5091,
        path,
        method,
        headers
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
    const clientEmail = `integ_client_${timestamp}@vyayamai.com`;
    const trainerEmail = `integ_trainer_${timestamp}@vyayamai.com`;

    console.log("\n1. Testing API Key Authentication (401 Rejection)...");
    const unauthRes = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: "VM-2026-00001" }, null);
    assert.strictEqual(unauthRes.status, 401, "Request without API key must return 401 Unauthorized");

    const invalidKeyRes = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: "VM-2026-00001" }, "invalid_key_123");
    assert.strictEqual(invalidKeyRes.status, 401, "Request with invalid API key must return 401 Unauthorized");

    console.log("\n2. Registering Client and Trainer for Integration Testing...");
    const regClient = await requestApi('/api/auth/client/register', 'POST', {
      name: "Integration Client Athlete",
      email: clientEmail,
      password: "password123"
    });
    assert.strictEqual(regClient.status, 201, "Client registration must return 201 Created");
    const clientMemberId = regClient.body.user.member_id;

    const regTrainer = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Integration Coach",
      email: trainerEmail,
      password: "password123"
    });
    assert.strictEqual(regTrainer.status, 201, "Trainer registration must return 201 Created");
    const trainerMemberId = regTrainer.body.user.member_id;

    console.log("\n3. Testing GET /api/integration/members/:memberId Profile Retrieval...");
    const profileRes = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, API_KEY);
    assert.strictEqual(profileRes.status, 200, "Member profile lookup must return 200 OK");
    assert.strictEqual(profileRes.body.success, true, "Response success flag must be true");
    assert.strictEqual(profileRes.body.member.memberId, clientMemberId, "Returned memberId must match requested ID");
    assert.strictEqual(profileRes.body.member.password_hash, undefined, "Sensitive password_hash must NOT be exposed");

    console.log("\n4. Testing POST /api/integration/gym/recruit (Client Recruitment)...");
    const recruitClient = await requestApi('/api/integration/gym/recruit', 'POST', {
      memberId: clientMemberId,
      expectedRole: "CLIENT"
    }, API_KEY, 'gym_mumbai_01');
    assert.strictEqual(recruitClient.status, 200, "Integration client recruitment must return 200 OK");
    assert.strictEqual(recruitClient.body.success, true, "Response success flag must be true");
    assert.strictEqual(recruitClient.body.member.gymId, 'gym_mumbai_01', "Member gymId must be updated to gym_mumbai_01");

    console.log("Testing Idempotent Recruitment Resubmission...");
    const recruitDup = await requestApi('/api/integration/gym/recruit', 'POST', {
      memberId: clientMemberId,
      expectedRole: "CLIENT"
    }, API_KEY, 'gym_mumbai_01');
    assert.strictEqual(recruitDup.status, 200, "Idempotent recruitment resubmission must return 200 OK");

    console.log("\n5. Testing Role Mismatch Rejection...");
    const mismatchRes = await requestApi('/api/integration/gym/recruit', 'POST', {
      memberId: trainerMemberId,
      expectedRole: "CLIENT"
    }, API_KEY, 'gym_mumbai_01');
    assert.strictEqual(mismatchRes.status, 400, "Recruiting Trainer with expectedRole CLIENT must return 400 Bad Request");

    console.log("\n6. Testing POST /api/integration/gym/disassociate (Member Disassociation)...");
    const disassocRes = await requestApi('/api/integration/gym/disassociate', 'POST', {
      memberId: clientMemberId
    }, API_KEY, 'gym_mumbai_01');
    assert.strictEqual(disassocRes.status, 200, "Member disassociation must return 200 OK");
    assert.strictEqual(disassocRes.body.success, true, "Response success flag must be true");

    console.log("Verifying Member Profile After Disassociation...");
    const profileAfterDisassoc = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, API_KEY);
    assert.strictEqual(profileAfterDisassoc.status, 200, "Member profile lookup must return 200 OK");
    assert.strictEqual(profileAfterDisassoc.body.member.gymId, null, "Member gymId must be cleared to null after disassociation");

    console.log("\n🎉 ALL SHARED BACKEND INTEGRATION ENDPOINT TESTS PASSED 100%!");
  } catch (err) {
    console.error("\n❌ TEST ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
