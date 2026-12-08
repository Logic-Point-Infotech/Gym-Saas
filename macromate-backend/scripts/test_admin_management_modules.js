const app = require('../index');
const http = require('http');
const assert = require('assert');

const server = http.createServer(app);

server.listen(5099, async () => {
  console.log("Gym Admin Management Modules Test running on port 5099");

  async function requestApi(path, method, body = null, token = null) {
    return new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const req = http.request({
        hostname: 'localhost',
        port: 5099,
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
    const clientEmail1 = `admin_client1_${timestamp}@vyayamai.com`;
    const trainerEmail1 = `admin_trainer1_${timestamp}@vyayamai.com`;
    const trainerEmail2 = `admin_trainer2_${timestamp}@vyayamai.com`;

    console.log("\n1. Registering Client 1 and Trainer 1 & 2...");
    const regClient1 = await requestApi('/api/auth/client/register', 'POST', {
      name: "Athlete One",
      email: clientEmail1,
      password: "password123"
    });
    assert.strictEqual(regClient1.status, 201, "Client 1 registration must return 201 Created");
    const client1Id = regClient1.body.user.id;
    const client1MemberId = regClient1.body.user.member_id;

    const regTrainer1 = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach One",
      email: trainerEmail1,
      password: "password123"
    });
    assert.strictEqual(regTrainer1.status, 201, "Trainer 1 registration must return 201 Created");
    const trainer1Id = regTrainer1.body.user.id;
    const trainer1MemberId = regTrainer1.body.user.member_id;

    const regTrainer2 = await requestApi('/api/auth/trainer/register', 'POST', {
      name: "Coach Two",
      email: trainerEmail2,
      password: "password123"
    });
    assert.strictEqual(regTrainer2.status, 201, "Trainer 2 registration must return 201 Created");
    const trainer2Id = regTrainer2.body.user.id;
    const trainer2MemberId = regTrainer2.body.user.member_id;

    console.log("\n2. Testing Client Recruitment by Member ID...");
    const recruitClientRes = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: client1MemberId,
      expected_role: "CLIENT",
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(recruitClientRes.status, 200, "Client recruitment must return 200 OK");
    assert.strictEqual(recruitClientRes.body.user.gym_id, "gym_mumbai_01", "Client gym_id must match recruited gym");

    console.log("Testing Idempotent Client Recruitment Resubmission...");
    const recruitClientDup = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: client1MemberId,
      expected_role: "CLIENT",
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(recruitClientDup.status, 200, "Idempotent recruitment must return 200 OK");

    console.log("\n3. Testing Role Mismatch Rejection...");
    const roleMismatchRes = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: trainer1MemberId, // Trainer ID
      expected_role: "CLIENT",     // Expected Client
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(roleMismatchRes.status, 400, "Role mismatch must return 400 Bad Request");

    console.log("\n4. Testing Trainer Recruitment...");
    const recruitTrainer1 = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: trainer1MemberId,
      expected_role: "TRAINER",
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(recruitTrainer1.status, 200, "Trainer 1 recruitment must return 200 OK");

    const recruitTrainer2 = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: trainer2MemberId,
      expected_role: "TRAINER",
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(recruitTrainer2.status, 200, "Trainer 2 recruitment must return 200 OK");

    console.log("\n5. Testing Multi-Gym Recruitment Protection...");
    const crossGymRecruitRes = await requestApi('/api/auth/admin/recruit', 'POST', {
      member_id: client1MemberId,
      expected_role: "CLIENT",
      gym_id: "gym_pune_02" // Different gym
    });
    assert.strictEqual(crossGymRecruitRes.status, 409, "Recruiting user active in another gym must return 409 Conflict");

    console.log("\n6. Testing Trainer Allocation in Same Gym...");
    const allocRes1 = await requestApi('/api/allocations', 'POST', {
      client_id: client1Id,
      trainer_id: trainer1Id,
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(allocRes1.status, 201, "Same-gym trainer allocation must return 201 Created");

    console.log("Testing Trainer Reassignment (Preserving History)...");
    const allocRes2 = await requestApi('/api/allocations', 'POST', {
      client_id: client1Id,
      trainer_id: trainer2Id,
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(allocRes2.status, 201, "Trainer reassignment must return 201 Created");

    console.log("\n7. Testing Cross-Gym Allocation Rejection...");
    const unrecruitedClientEmail = `unrecruited_${timestamp}@vyayamai.com`;
    const regUnrecruited = await requestApi('/api/auth/client/register', 'POST', {
      name: "Unrecruited Client",
      email: unrecruitedClientEmail,
      password: "password123"
    });
    const unrecruitedClientId = regUnrecruited.body.user.id;

    const crossAllocRes = await requestApi('/api/allocations', 'POST', {
      client_id: unrecruitedClientId,
      trainer_id: trainer1Id,
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(crossAllocRes.status, 400, "Allocation with unrecruited client must return 400 Bad Request");

    console.log("\n8. Testing Admin Member Removal (Preserving Account & History)...");
    const removeClientRes = await requestApi('/api/auth/admin/remove', 'POST', {
      member_id: client1MemberId,
      gym_id: "gym_mumbai_01"
    });
    assert.strictEqual(removeClientRes.status, 200, "Member removal must return 200 OK");
    assert.strictEqual(removeClientRes.body.user.gym_id, null, "Removed member gym_id must be cleared to null");

    console.log("\n🎉 ALL GYM ADMIN MANAGEMENT MODULE TESTS PASSED 100%!");
  } catch (err) {
    console.error("\n❌ TEST ASSERTION FAILURE:", err);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit(process.exitCode || 0));
  }
});
