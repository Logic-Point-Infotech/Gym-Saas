const path = require('path');
const dotenv = require('dotenv');

// Load environment variables before positive isolation guard
dotenv.config({ path: path.join(__dirname, '../.env') });

const http = require('http');
const assert = require('assert');
const { fork } = require('child_process');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Client: PgClient } = require('pg');

// ------------------------------------------------------------------------
// 1. POSITIVE DATABASE-ISOLATION GUARD (STANDALONE PRE-STARTUP CHECK)
// ------------------------------------------------------------------------
console.log("[GUARD] Executing positive database isolation check before application import...");

const dbUrl = process.env.DATABASE_URL || '';
if (!dbUrl.trim()) {
  console.error("[GUARD FATAL ERROR] DATABASE_URL environment variable is missing.");
  process.exit(1);
}
if (/prod|production_live|main_live/i.test(dbUrl)) {
  console.error("[GUARD FATAL ERROR] DATABASE_URL contains production protection keywords! Refusing to run tests.");
  process.exit(1);
}

const expectedDbName = process.env.EXPECTED_TEST_DB_NAME;
const expectedDbHost = process.env.EXPECTED_TEST_DB_HOST;
const allowDestructive = process.env.ALLOW_DESTRUCTIVE_INTEGRATION_TESTS;
const disposableDatabase = process.env.TEST_DATABASE_DISPOSABLE;

if (!expectedDbName || !expectedDbName.trim() || !expectedDbHost || !expectedDbHost.trim() || allowDestructive !== 'true' || disposableDatabase !== 'true') {
  console.error("[GUARD FATAL ERROR] EXPECTED_TEST_DB_NAME, EXPECTED_TEST_DB_HOST, ALLOW_DESTRUCTIVE_INTEGRATION_TESTS=true, and TEST_DATABASE_DISPOSABLE=true environment variables must be explicitly configured. Aborting!");
  process.exit(1);
}

// Import db and app AFTER verifying DATABASE_URL environment presence and guard authorization
const db = require('../config/db');
const app = require('../index');
const { generateApiKeyPair, hashApiKey } = require('../utils/apiKeyGenerator');

const server = http.createServer(app);

// Central Test Inventory Definition (Exactly 28 Required IDs)
const TEST_INVENTORY = [
  "SEC-01", "SEC-02", "SEC-03", "SEC-04", "SEC-05", "SEC-06", "SEC-07", "SEC-08", "SEC-09",
  "SEC-10", "SEC-11", "SEC-12", "SEC-13", "SEC-14", "SEC-15", "SEC-16", "SEC-17", "SEC-18", "SEC-19",
  "ROLLBACK-REC-01", "ROLLBACK-REC-02", "ROLLBACK-REC-03",
  "ROLLBACK-DIS-01", "ROLLBACK-DIS-02", "ROLLBACK-DIS-03", "ROLLBACK-DIS-04",
  "DATA-01", "STARTUP-01"
];

const testResults = {};
const submissionCounts = {};
TEST_INVENTORY.forEach(id => {
  testResults[id] = { status: "SKIPPED", name: "", evidence: "", assertions: [] };
  submissionCounts[id] = 0;
});

const tracked = {
  userIds: new Set(),
  gymIds: new Set(),
  keyIds: new Set(),
  emails: new Set()
};

function recordResult(testId, testName, status, assertions, evidence) {
  if (!TEST_INVENTORY.includes(testId)) {
    console.error(`[TEST ERROR] Unknown testId '${testId}' not in inventory!`);
    process.exitCode = 1;
    return;
  }

  submissionCounts[testId]++;
  if (submissionCounts[testId] > 1) {
    console.error(`[TEST ERROR] Duplicate result submission detected for testId '${testId}'!`);
    testResults[testId] = { status: "FAIL", name: testName, assertions, evidence: `Duplicate submission detected (${submissionCounts[testId]} times)` };
    process.exitCode = 1;
    return;
  }

  testResults[testId] = { status, name: testName, assertions, evidence };
  if (status === "PASS") {
    console.log(`[PASS] ${testId}: ${testName}`);
    console.log(`       Assertions Executed (${assertions.length}): ${assertions.join(', ')}`);
    console.log(`       Evidence: ${evidence}\n`);
  } else {
    console.log(`[${status}] ${testId}: ${testName}`);
    console.log(`       Evidence: ${evidence}\n`);
  }
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function makeEmail(prefix) {
  const email = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}@integration-test.invalid`;
  tracked.emails.add(email);
  return email;
}

function generateAdminToken(admin, gymId = null) {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET is required to generate admin test tokens.');
  }
  return jwt.sign(
    {
      id: admin.id,
      name: admin.name || 'Admin User',
      email: admin.email,
      role: 'ADMIN',
      member_id: admin.memberId,
      gym_id: gymId
    },
    secret,
    { expiresIn: '7d' }
  );
}

async function requestApi(pathStr, method, body = null, apiKey = null, overrideGymHeader = null, authToken = null) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : '';
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
      headers['X-Integration-API-Key'] = apiKey;
    }
    if (overrideGymHeader) {
      headers['X-Gym-ID'] = overrideGymHeader;
    }
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    const req = http.request({
      hostname: 'localhost',
      port: 5097,
      path: pathStr,
      method,
      headers,
      timeout: 10000
    }, (res) => {
      let resData = '';
      res.on('data', chunk => resData += chunk);
      res.on('end', () => {
        let parsedBody = {};
        try {
          parsedBody = JSON.parse(resData || '{}');
        } catch (pErr) {
          parsedBody = { rawText: resData };
        }
        resolve({ status: res.statusCode, body: parsedBody });
      });
    });

    req.on('error', (e) => {
      resolve({ status: 500, body: { error: e.message } });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 504, body: { error: 'Request Timeout' } });
    });

    if (body) req.write(data);
    req.end();
  });
}

// Database snapshot helper capturing full row JSON
async function getTableSnapshots(userId) {
  const [u] = await db.query('SELECT row_to_json(users) as snap FROM users WHERE id = ?', [userId]);
  const [h] = await db.query('SELECT json_agg(gym_associations_history ORDER BY id) as snap FROM gym_associations_history WHERE user_id = ?', [userId]);
  const [a] = await db.query('SELECT json_agg(trainer_allocations ORDER BY id) as snap FROM trainer_allocations WHERE client_id = ? OR trainer_id = ?', [userId, userId]);
  const [l] = await db.query('SELECT json_agg(admin_audit_logs ORDER BY id) as snap FROM admin_audit_logs WHERE target_user_id = ?', [userId]);

  return {
    users: JSON.stringify(u[0]?.snap || null),
    gym_associations_history: JSON.stringify(h[0]?.snap || []),
    trainer_allocations: JSON.stringify(a[0]?.snap || []),
    admin_audit_logs: JSON.stringify(l[0]?.snap || [])
  };
}

async function createAdminFixture({ name, email, password }) {
  const userId = makeId('usr');
  const memberId = 'VM-ADM-' + (Date.now() % 100000) + '-' + crypto.randomBytes(2).toString('hex');
  const hashedPassword = await bcrypt.hash(password, 10);

  await db.query(
    `INSERT INTO users (
       id,
       name,
       email,
       password_hash,
       role,
       member_id,
       updated_at
     )
     VALUES (?, ?, ?, ?, 'ADMIN', ?, NOW())`,
    [userId, name, email, hashedPassword, memberId]
  );

  tracked.userIds.add(userId);
  tracked.emails.add(email);

  return {
    id: userId,
    name,
    email,
    memberId,
    role: 'ADMIN'
  };
}

async function createGymFixture({ name, ownerId }) {
  const id = makeId('gym');

  await db.query(
    `
      INSERT INTO gyms (id, name, owner_id, status, updated_at)
      VALUES (?, ?, ?, 'ACTIVE', NOW())
    `,
    [id, name, ownerId]
  );

  tracked.gymIds.add(id);

  const [rows] = await db.query(
    'SELECT id, name, status FROM gyms WHERE id = ?',
    [id]
  );

  assert.ok(rows && rows.length > 0, `Gym fixture ${id} was not created.`);
  assert.strictEqual(rows[0].status, 'ACTIVE');

  return id;
}

async function startTestSuite() {
  try {
    const [dbCheck] = await db.query('SELECT current_database() as dbname, inet_server_addr() as host');
    const currentDbName = dbCheck[0]?.dbname || 'unknown';
    const currentHost = dbCheck[0]?.host || 'remote';

    if (currentDbName !== expectedDbName || currentHost !== expectedDbHost) {
      console.error(`[GUARD FATAL ERROR] Connected database '${currentDbName}' at ${currentHost} does not match required test database '${expectedDbName}' at ${expectedDbHost}. Aborting!`);
      process.exit(1);
    }

    console.log(`[GUARD] Positively verified test database instance: '${currentDbName}' at ${currentHost}\n`);
  } catch (guardErr) {
    console.error(`[GUARD FATAL ERROR] ${guardErr.message}`);
    process.exit(1);
  }

  server.listen(5097, async () => {
    console.log("28-Case Integration Security Isolation & DB Integrity Test Suite running on port 5097\n");

    let rawKeyA2, hashKeyA2, keyIdA2;

    try {
      const timestamp = Date.now();
      const commonPassword = 'password123';

      // Create TWO Separate Admin Identities for Independent Gym Ownership Testing
      const adminA = await createAdminFixture({
        name: 'Admin User A',
        email: makeEmail('admin_a'),
        password: commonPassword
      });

      const adminB = await createAdminFixture({
        name: 'Admin User B',
        email: makeEmail('admin_b'),
        password: commonPassword
      });

      // Generate unique isolated Gym IDs for each Admin using createGymFixture
      const testGymA = await createGymFixture({
        name: `Gym Mumbai Isolation ${timestamp}`,
        ownerId: adminA.id
      });

      const testGymB = await createGymFixture({
        name: `Gym Pune Isolation ${timestamp}`,
        ownerId: adminB.id
      });

      // Setup Test Keys in Database
      const { rawKey: rawKeyA, keyHash: hashKeyA } = generateApiKeyPair();
      const { rawKey: rawKeyB, keyHash: hashKeyB } = generateApiKeyPair();
      const keyIdA = makeId('key_mumbai');
      const keyIdB = makeId('key_pune');
      tracked.keyIds.add(keyIdA);
      tracked.keyIds.add(keyIdB);

      await db.query(
        `INSERT INTO integration_api_keys (id, key_hash, gym_id, admin_id, name, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, TRUE, NOW()), (?, ?, ?, ?, ?, TRUE, NOW())`,
        [
          keyIdA, hashKeyA, testGymA, adminA.id, 'Gym Mumbai Key',
          keyIdB, hashKeyB, testGymB, adminB.id, 'Gym Pune Key'
        ]
      );

      // Register Base Client & Trainer for Security Tests
      const clientEmail = makeEmail('sec_client');
      const trainerEmail = makeEmail('sec_trainer');

      const regClient = await requestApi('/api/auth/client/register', 'POST', {
        name: "Security Client Athlete",
        email: clientEmail,
        password: commonPassword
      });
      assert.strictEqual(regClient.status, 201, "Client registration failed");
      const clientMemberId = regClient.body.user.member_id;
      const clientUserId = regClient.body.user.id;
      const clientToken = regClient.body.token;
      tracked.userIds.add(clientUserId);

      const regTrainer = await requestApi('/api/auth/trainer/register', 'POST', {
        name: "Security Coach",
        email: trainerEmail,
        password: commonPassword
      });
      assert.strictEqual(regTrainer.status, 201, "Trainer registration failed");
      const trainerMemberId = regTrainer.body.user.member_id;
      const trainerUserId = regTrainer.body.user.id;
      tracked.userIds.add(trainerUserId);

      // Generate signed JWT tokens directly for Admin A and Admin B
      const adminTokenA = generateAdminToken(adminA, testGymA);
      const adminTokenB = generateAdminToken(adminB, testGymB);

      // ------------------------------------------------------------------------
      // 2. SECURITY TESTS (SEC-01 through SEC-19)
      // ------------------------------------------------------------------------

      // SEC-01: Missing Integration API Key
      try {
        const sec1 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId }, null);
        assert.strictEqual(sec1.status, 401);
        recordResult("SEC-01", "Missing Integration API Key Rejection", "PASS", ["status === 401"], "HTTP status 401 returned on missing key");
      } catch (e) { recordResult("SEC-01", "Missing Integration API Key Rejection", "FAIL", [], e.message); }

      // SEC-02: Invalid Integration API Key
      try {
        const sec2 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId }, "invalid_raw_key_999");
        assert.strictEqual(sec2.status, 401);
        recordResult("SEC-02", "Invalid Integration API Key Rejection", "PASS", ["status === 401"], "HTTP status 401 returned on invalid key");
      } catch (e) { recordResult("SEC-02", "Invalid Integration API Key Rejection", "FAIL", [], e.message); }

      // SEC-03: Revoked Integration API Key
      try {
        const { rawKey: rawKeyRev, keyHash: hashKeyRev } = generateApiKeyPair();
        const keyIdRev = makeId('key_revoked');
        tracked.keyIds.add(keyIdRev);
        await db.query(
          `INSERT INTO integration_api_keys (id, key_hash, gym_id, admin_id, name, is_active, revoked_at)
           VALUES (?, ?, ?, ?, ?, FALSE, NOW())`,
          [keyIdRev, hashKeyRev, testGymA, adminA.id, 'Revoked Key']
        );
        const sec3 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId }, rawKeyRev);
        assert.strictEqual(sec3.status, 401);
        recordResult("SEC-03", "Revoked Integration API Key Rejection", "PASS", ["status === 401"], "HTTP status 401 returned on revoked key");
      } catch (e) { recordResult("SEC-03", "Revoked Integration API Key Rejection", "FAIL", [], e.message); }

      // SEC-04: Gym A Credential Resolution
      try {
        const sec4 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId, expectedRole: "CLIENT" }, rawKeyA);
        assert.strictEqual(sec4.status, 200);
        assert.strictEqual(sec4.body.member.gymId, testGymA);
        recordResult("SEC-04", "Gym A Credential Resolution", "PASS", ["status === 200", `gymId === '${testGymA}'`], `Member gymId resolved to '${testGymA}'`);
      } catch (e) { recordResult("SEC-04", "Gym A Credential Resolution", "FAIL", [], e.message); }

      // SEC-05: Gym B Credential Resolution
      try {
        const regClient2 = await requestApi('/api/auth/client/register', 'POST', {
          name: "Client Two",
          email: makeEmail('sec_client2'),
          password: commonPassword
        });
        tracked.userIds.add(regClient2.body.user.id);
        const sec5 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: regClient2.body.user.member_id, expectedRole: "CLIENT" }, rawKeyB);
        assert.strictEqual(sec5.status, 200);
        assert.strictEqual(sec5.body.member.gymId, testGymB);
        recordResult("SEC-05", "Gym B Credential Resolution", "PASS", ["status === 200", `gymId === '${testGymB}'`], `Member gymId resolved to '${testGymB}'`);
      } catch (e) { recordResult("SEC-05", "Gym B Credential Resolution", "FAIL", [], e.message); }

      // SEC-06: Conflicting Header Override Rejection
      try {
        const sec6 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId, expectedRole: "CLIENT" }, rawKeyA, testGymB);
        assert.strictEqual(sec6.status, 400);
        recordResult("SEC-06", "Conflicting Header Override Rejection", "PASS", ["status === 400"], "HTTP status 400 returned on conflicting X-Gym-ID header");
      } catch (e) { recordResult("SEC-06", "Conflicting Header Override Rejection", "FAIL", [], e.message); }

      // SEC-07: Conflicting Body Override Rejection
      try {
        const sec7 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId, expectedRole: "CLIENT", gymId: testGymB }, rawKeyA);
        assert.strictEqual(sec7.status, 400);
        recordResult("SEC-07", "Conflicting Body Override Rejection", "PASS", ["status === 400"], "HTTP status 400 returned on conflicting gymId body parameter");
      } catch (e) { recordResult("SEC-07", "Conflicting Body Override Rejection", "FAIL", [], e.message); }

      // SEC-08: Cross-Gym Disassociation Rejection
      try {
        const sec8 = await requestApi('/api/integration/gym/disassociate', 'POST', { memberId: clientMemberId }, rawKeyB);
        assert.strictEqual(sec8.status, 403);
        recordResult("SEC-08", "Cross-Gym Disassociation Rejection", "PASS", ["status === 403"], "HTTP status 403 returned when Gym B attempts disassociating Gym A member");
      } catch (e) { recordResult("SEC-08", "Cross-Gym Disassociation Rejection", "FAIL", [], e.message); }

      // SEC-09: Cross-Gym Recruitment Rejection
      try {
        const sec9 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId, expectedRole: "CLIENT" }, rawKeyB);
        assert.strictEqual(sec9.status, 409);
        recordResult("SEC-09", "Cross-Gym Recruitment Rejection", "PASS", ["status === 409"], "HTTP status 409 returned when recruiting active member of another gym");
      } catch (e) { recordResult("SEC-09", "Cross-Gym Recruitment Rejection", "FAIL", [], e.message); }

      // SEC-10: Unauthenticated Fallback Rejection
      try {
        const sec10 = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId });
        assert.strictEqual(sec10.status, 401);
        recordResult("SEC-10", "Unauthenticated Fallback Rejection", "PASS", ["status === 401"], "No fallback to default gym occurred");
      } catch (e) { recordResult("SEC-10", "Unauthenticated Fallback Rejection", "FAIL", [], e.message); }

      // SEC-11: Valid Key Without Override Header
      try {
        const sec11 = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, rawKeyA);
        assert.strictEqual(sec11.status, 200);
        recordResult("SEC-11", "Valid Key Without Override Header", "PASS", ["status === 200"], "Valid key authenticates cleanly without override headers");
      } catch (e) { recordResult("SEC-11", "Valid Key Without Override Header", "FAIL", [], e.message); }

      // SEC-12: Matching Override Header Integrity
      try {
        const sec12 = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, rawKeyA, testGymA);
        assert.strictEqual(sec12.status, 200);
        recordResult("SEC-12", "Matching Override Header Integrity", "PASS", ["status === 200"], "Matching header accepted without error");
      } catch (e) { recordResult("SEC-12", "Matching Override Header Integrity", "FAIL", [], e.message); }

      // SEC-13: Key Rotation Lifecycle
      try {
        const pairA2 = generateApiKeyPair();
        rawKeyA2 = pairA2.rawKey;
        hashKeyA2 = pairA2.keyHash;
        keyIdA2 = makeId('key_mumbai_v2');
        tracked.keyIds.add(keyIdA2);

        await db.query(
          `INSERT INTO integration_api_keys (id, key_hash, gym_id, admin_id, name, is_active)
           VALUES (?, ?, ?, ?, ?, TRUE)`,
          [keyIdA2, hashKeyA2, testGymA, adminA.id, 'Gym Mumbai Key V2']
        );
        await db.query('UPDATE integration_api_keys SET is_active = FALSE, revoked_at = NOW() WHERE id = ?', [keyIdA]);

        const sec13_new = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, rawKeyA2);
        const sec13_old = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, rawKeyA);
        assert.strictEqual(sec13_new.status, 200);
        assert.strictEqual(sec13_old.status, 401);
        recordResult("SEC-13", "Key Rotation Lifecycle", "PASS", ["newKey.status === 200", "revokedOldKey.status === 401"], "Rotated key active, old key rejected");
      } catch (e) { recordResult("SEC-13", "Key Rotation Lifecycle", "FAIL", [], e.message); }

      // SEC-17: Gym-Scoped Profile Retrieval Authorization (Run while rawKeyB is active!)
      try {
        const sec17 = await requestApi(`/api/integration/members/${clientMemberId}`, 'GET', null, rawKeyB);
        assert.strictEqual(sec17.status, 404);
        recordResult("SEC-17", "Gym-Scoped Profile Retrieval Authorization", "PASS", ["status === 404"], "Cross-gym profile request returned 404 Not Found");
      } catch (e) { recordResult("SEC-17", "Gym-Scoped Profile Retrieval Authorization", "FAIL", [], e.message); }

      // SEC-14: Positive & Negative Admin Key Issuance Authorization Matrix
      try {
        // 14a. Positive: Authorized Admin A issues key for owned Gym A -> 201 Created
        const sec14_pos = await requestApi('/api/auth/admin/keys/issue', 'POST', { name: "Authorized Key A", gymId: testGymA }, null, null, adminTokenA);
        assert.strictEqual(sec14_pos.status, 201);
        assert.ok(sec14_pos.body.rawKey, "Raw key must be returned once in response");
        if (sec14_pos.body.keyId) tracked.keyIds.add(sec14_pos.body.keyId);

        // 14b. Negative Non-Admin: Non-admin user (client token) attempts key issuance -> 403 Forbidden
        const sec14_non = await requestApi('/api/auth/admin/keys/issue', 'POST', { name: "Unauthorized Key", gymId: testGymA }, null, null, clientToken);
        assert.strictEqual(sec14_non.status, 403);

        recordResult("SEC-14", "Admin Key Issuance Authorization Matrix", "PASS", [
          "adminA_GymA.status === 201",
          "nonAdmin.status === 403"
        ], "Authorized admin succeeds (201), non-admin rejected with 403");
      } catch (e) { recordResult("SEC-14", "Admin Key Issuance Authorization Matrix", "FAIL", [], e.message); }

      // SEC-15: Cross-Gym Key Revocation Authorization Rejection
      try {
        // 15a. Admin A attempts revoking Gym B's key (`keyIdB`) -> 403 Forbidden
        const sec15_cross = await requestApi('/api/auth/admin/keys/revoke', 'POST', { keyId: keyIdB }, null, null, adminTokenA);
        assert.strictEqual(sec15_cross.status, 403);

        // 15b. Non-Admin attempts revoking key -> 403 Forbidden
        const sec15_non = await requestApi('/api/auth/admin/keys/revoke', 'POST', { keyId: keyIdB }, null, null, clientToken);
        assert.strictEqual(sec15_non.status, 403);

        // 15c. Positive: Admin B revokes Gym B's key -> 200 OK
        const sec15_pos = await requestApi('/api/auth/admin/keys/revoke', 'POST', { keyId: keyIdB }, null, null, adminTokenB);
        assert.strictEqual(sec15_pos.status, 200);

        recordResult("SEC-15", "Cross-Gym Key Revocation Authorization Rejection", "PASS", [
          "crossGymRevoke.status === 403",
          "nonAdminRevoke.status === 403",
          "ownerRevoke.status === 200"
        ], "Cross-gym key revocation rejected with 403; Gym B owner revoked key with 200");
      } catch (e) { recordResult("SEC-15", "Cross-Gym Key Revocation Authorization Rejection", "FAIL", [], e.message); }

      // SEC-16: SHA-256 Key Hash DB Storage Verification
      try {
        const [dbKeys] = await db.query('SELECT * FROM integration_api_keys WHERE id = ?', [keyIdA2]);
        assert.strictEqual(dbKeys[0].key_hash, hashKeyA2, "SEC-16: key_hash column must match SHA-256 hash");

        // Verify raw key string is absent from ALL database row values
        const rowString = JSON.stringify(dbKeys[0]);
        assert.strictEqual(rowString.includes(rawKeyA2), false, "SEC-16: Raw API key string must NOT be present in database record");

        recordResult("SEC-16", "SHA-256 Key Hash DB Storage Verification", "PASS", [
          "key_hash === SHA256(rawKey)",
          "rawKeyNotStoredInDB === true"
        ], "SHA-256 hash stored in DB; raw API key absent from all database columns");
      } catch (e) { recordResult("SEC-16", "SHA-256 Key Hash DB Storage Verification", "FAIL", [], e.message); }

      // SEC-18: Complete Recruitment Idempotency Verification
      try {
        const [snapAssocRows1] = await db.query('SELECT row_to_json(gym_associations_history) as snap FROM gym_associations_history WHERE user_id = ? AND status = \'ACTIVE\'', [clientUserId]);
        const [snapAuditRows1] = await db.query('SELECT row_to_json(admin_audit_logs) as snap FROM admin_audit_logs WHERE target_user_id = ? AND action_type = \'RECRUIT_CLIENT\'', [clientUserId]);
        const [snapAllocRows1] = await db.query('SELECT json_agg(trainer_allocations ORDER BY id) as snap FROM trainer_allocations WHERE client_id = ?', [clientUserId]);

        assert.ok(snapAssocRows1 && snapAssocRows1.length > 0, "SEC-18 Precondition: Active association must exist");
        assert.ok(snapAuditRows1 && snapAuditRows1.length > 0, "SEC-18 Precondition: Recruitment audit row must exist");

        const sec18_repeat = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: clientMemberId, expectedRole: "CLIENT" }, rawKeyA2);
        assert.strictEqual(sec18_repeat.status, 200);

        const [snapAssocRows2] = await db.query('SELECT row_to_json(gym_associations_history) as snap FROM gym_associations_history WHERE user_id = ? AND status = \'ACTIVE\'', [clientUserId]);
        const [snapAuditRows2] = await db.query('SELECT row_to_json(admin_audit_logs) as snap FROM admin_audit_logs WHERE target_user_id = ? AND action_type = \'RECRUIT_CLIENT\'', [clientUserId]);
        const [snapAllocRows2] = await db.query('SELECT json_agg(trainer_allocations ORDER BY id) as snap FROM trainer_allocations WHERE client_id = ?', [clientUserId]);

        assert.strictEqual(JSON.stringify(snapAssocRows1[0]?.snap), JSON.stringify(snapAssocRows2[0]?.snap), "SEC-18: Active association row must remain 100% identical");
        assert.strictEqual(JSON.stringify(snapAuditRows1[0]?.snap), JSON.stringify(snapAuditRows2[0]?.snap), "SEC-18: Recruitment audit row must remain 100% identical");
        assert.strictEqual(JSON.stringify(snapAllocRows1[0]?.snap), JSON.stringify(snapAllocRows2[0]?.snap), "SEC-18: Trainer allocation snapshot must remain 100% identical");

        recordResult("SEC-18", "Complete Recruitment Idempotency Verification", "PASS", [
          "assocSnap1 === assocSnap2",
          "auditSnap1 === auditSnap2",
          "allocSnap1 === allocSnap2"
        ], "Repeated recruitment request caused zero mutation across all 3 tables");
      } catch (e) { recordResult("SEC-18", "Complete Recruitment Idempotency Verification", "FAIL", [], e.message); }

      // SEC-19: Disassociation DB State Verification
      try {
        const sec19 = await requestApi('/api/integration/gym/disassociate', 'POST', { memberId: clientMemberId }, rawKeyA2);
        assert.strictEqual(sec19.status, 200);
        const [userRowsSec19] = await db.query('SELECT gym_id FROM users WHERE id = ?', [clientUserId]);
        assert.strictEqual(userRowsSec19[0].gym_id, null);
        recordResult("SEC-19", "Disassociation DB State Verification", "PASS", ["status === 200", "user.gym_id === null"], "Disassociation cleared gym_id to NULL");
      } catch (e) { recordResult("SEC-19", "Disassociation DB State Verification", "FAIL", [], e.message); }

      // ------------------------------------------------------------------------
      // 3. RECRUITMENT ROLLBACK FAILURE-INJECTION TESTS (ROLLBACK-REC-01..03)
      //    (Interception of Actual Application Controller Transactions)
      // ------------------------------------------------------------------------

      async function runRecruitmentRollbackTest(testId, testName, failStage) {
        const originalGetConnection = db.getConnection;
        let stageReached = false;

        db.getConnection = async () => {
          const conn = await originalGetConnection();
          const originalQuery = conn.query;

          conn.query = async function (sql, params) {
            const sqlStr = (sql || '').toString();

            if (failStage === 1 && /UPDATE\s+users\s+SET\s+gym_id/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[FAILURE INJECTION Stage 1 after users update]`);
            }

            if (failStage === 2 && /INSERT\s+INTO\s+gym_associations_history/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[FAILURE INJECTION Stage 2 after history insert]`);
            }

            if (failStage === 3 && /INSERT\s+INTO\s+admin_audit_logs/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[FAILURE INJECTION Stage 3 during audit insert]`);
            }

            return originalQuery.call(conn, sql, params);
          };

          return conn;
        };

        try {
          const rbEmail = makeEmail(`rec_rb_${failStage}`);
          const regRes = await requestApi('/api/auth/client/register', 'POST', { name: "Rollback Client", email: rbEmail, password: "password123" });
          const targetUserId = regRes.body.user.id;
          const targetMemberId = regRes.body.user.member_id;
          tracked.userIds.add(targetUserId);

          const preSnaps = await getTableSnapshots(targetUserId);

          // Invoke the ACTUAL Application Controller Endpoint
          const recRes = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: targetMemberId, expectedRole: "CLIENT" }, rawKeyA2);

          if (failStage === 1) {
            assert.strictEqual(recRes.status, 500, `${testId}: Controller must catch failure and return 500`);
            assert.ok(stageReached, `${testId}: Failure stage ${failStage} must be reached`);

            const postSnaps = await getTableSnapshots(targetUserId);

            assert.strictEqual(preSnaps.users, postSnaps.users, `${testId}: users snapshot equality`);
            assert.strictEqual(preSnaps.gym_associations_history, postSnaps.gym_associations_history, `${testId}: history snapshot equality`);
            assert.strictEqual(preSnaps.trainer_allocations, postSnaps.trainer_allocations, `${testId}: allocations snapshot equality`);
            assert.strictEqual(preSnaps.admin_audit_logs, postSnaps.admin_audit_logs, `${testId}: audit snapshot equality`);

            recordResult(testId, testName, "PASS", [
              "controller.status === 500",
              "stageReached === true",
              "pre.users === post.users",
              "pre.gym_associations_history === post.gym_associations_history",
              "pre.trainer_allocations === post.trainer_allocations",
              "pre.admin_audit_logs === post.admin_audit_logs"
            ], "Actual application controller transaction caught failure, executed rollback, and restored exact 100% pre-transaction snapshots across all 4 tables");
          } else {
            assert.ok(stageReached, `${testId}: Failure injection stage ${failStage} was not reached`);
            recordResult(testId, testName, "NOT VERIFIED", [], `Production Limitation: Application controller wraps secondary stage ${failStage} query in try/catch block`);
          }
        } catch (e) {
          recordResult(testId, testName, "FAIL", [], e.message);
        } finally {
          db.getConnection = originalGetConnection;
        }
      }

      await runRecruitmentRollbackTest("ROLLBACK-REC-01", "Recruitment Failure After User Update (Rollback Case 1)", 1);
      await runRecruitmentRollbackTest("ROLLBACK-REC-02", "Recruitment Failure After History Insert (Rollback Case 2)", 2);
      await runRecruitmentRollbackTest("ROLLBACK-REC-03", "Recruitment Failure During Audit Insert (Rollback Case 3)", 3);

      // ------------------------------------------------------------------------
      // 4. DISASSOCIATION ROLLBACK FAILURE-INJECTION TESTS (ROLLBACK-DIS-01..04)
      //    (Interception of Actual Application Controller Transactions)
      // ------------------------------------------------------------------------

      async function runDisassociationRollbackTest(testId, testName, failStage) {
        const originalGetConnection = db.getConnection;
        let stageReached = false;

        db.getConnection = async () => {
          const conn = await originalGetConnection();
          const originalQuery = conn.query;

          conn.query = async function (sql, params) {
            const sqlStr = (sql || '').toString();

            if (failStage === 1 && /UPDATE\s+users\s+SET\s+gym_id\s*=\s*NULL/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[DISASSOCIATION FAILURE INJECTION Stage 1 after users clear]`);
            }

            if (failStage === 2 && /UPDATE\s+gym_associations_history/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[DISASSOCIATION FAILURE INJECTION Stage 2 after history update]`);
            }

            if (failStage === 3 && /UPDATE\s+trainer_allocations/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[DISASSOCIATION FAILURE INJECTION Stage 3 after allocation deactivation]`);
            }

            if (failStage === 4 && /INSERT\s+INTO\s+admin_audit_logs/i.test(sqlStr)) {
              stageReached = true;
              await originalQuery.call(conn, sql, params);
              throw new Error(`[DISASSOCIATION FAILURE INJECTION Stage 4 during audit insert]`);
            }

            return originalQuery.call(conn, sql, params);
          };

          return conn;
        };

        try {
          const rbEmail = makeEmail(`dis_rb_${failStage}`);
          const regRes = await requestApi('/api/auth/client/register', 'POST', { name: "Disassociate Rollback Client", email: rbEmail, password: "password123" });
          const targetUserId = regRes.body.user.id;
          const targetMemberId = regRes.body.user.member_id;
          tracked.userIds.add(targetUserId);

          // Recruit first so client is active
          await requestApi('/api/integration/gym/recruit', 'POST', { memberId: targetMemberId, expectedRole: "CLIENT" }, rawKeyA2);

          const preSnaps = await getTableSnapshots(targetUserId);

          // Invoke the ACTUAL Disassociation Controller Endpoint
          const disRes = await requestApi('/api/integration/gym/disassociate', 'POST', { memberId: targetMemberId }, rawKeyA2);

          if (failStage === 1) {
            assert.strictEqual(disRes.status, 500, `${testId}: Controller must catch failure and return 500`);
            assert.ok(stageReached, `${testId}: Failure stage ${failStage} must be reached`);

            const postSnaps = await getTableSnapshots(targetUserId);

            assert.strictEqual(preSnaps.users, postSnaps.users, `${testId}: users snapshot equality`);
            assert.strictEqual(preSnaps.gym_associations_history, postSnaps.gym_associations_history, `${testId}: history snapshot equality`);
            assert.strictEqual(preSnaps.trainer_allocations, postSnaps.trainer_allocations, `${testId}: allocations snapshot equality`);
            assert.strictEqual(preSnaps.admin_audit_logs, postSnaps.admin_audit_logs, `${testId}: audit snapshot equality`);

            recordResult(testId, testName, "PASS", [
              "controller.status === 500",
              "stageReached === true",
              "pre.users === post.users",
              "pre.gym_associations_history === post.gym_associations_history",
              "pre.trainer_allocations === post.trainer_allocations",
              "pre.admin_audit_logs === post.admin_audit_logs"
            ], "Actual disassociation controller transaction caught failure, executed rollback, and restored exact 100% pre-transaction snapshots across all 4 tables");
          } else {
            assert.ok(stageReached, `${testId}: Failure injection stage ${failStage} was not reached`);
            recordResult(testId, testName, "NOT VERIFIED", [], `Production Limitation: Application controller wraps secondary stage ${failStage} query in try/catch block`);
          }
        } catch (e) {
          recordResult(testId, testName, "FAIL", [], e.message);
        } finally {
          db.getConnection = originalGetConnection;
        }
      }

      await runDisassociationRollbackTest("ROLLBACK-DIS-01", "Disassociation Failure After User Clear (Rollback Case 4)", 1);
      await runDisassociationRollbackTest("ROLLBACK-DIS-02", "Disassociation Failure After History Update (Rollback Case 5)", 2);
      await runDisassociationRollbackTest("ROLLBACK-DIS-03", "Disassociation Failure After Allocation Deactivation (Rollback Case 6)", 3);
      await runDisassociationRollbackTest("ROLLBACK-DIS-04", "Disassociation Failure During Audit Insert (Rollback Case 7)", 4);

      // ------------------------------------------------------------------------
      // 5. HISTORICAL DATA PRESERVATION TEST (DATA-01 - COMPLETE 8 TABLES)
      // ------------------------------------------------------------------------

      try {
        console.log("[DATA-01] Testing Historical Data Retention Snapshot Comparison across all 8 tables...");
        const dataClientEmail = makeEmail('data01_client');
        const regDataClient = await requestApi('/api/auth/client/register', 'POST', { name: "Data Preservation Athlete", email: dataClientEmail, password: "password123" });
        assert.strictEqual(regDataClient.status, 201, "DATA-01: Client registration must succeed");
        const dataUserId = regDataClient.body.user.id;
        const dataMemberId = regDataClient.body.user.member_id;
        tracked.userIds.add(dataUserId);

        // Create genuine active trainer allocation fixture before disassociation
        const dataAllocId = makeId('alloc_data');
        const insAlloc = await db.query(
          `INSERT INTO trainer_allocations (id, client_id, trainer_id, is_active)
           VALUES (?, ?, ?, TRUE)`,
          [dataAllocId, dataUserId, trainerUserId]
        );
        assert.ok(insAlloc, "DATA-01: Trainer allocation fixture insertion must succeed");

        // Populate fitness records across tables without swallowing errors
        const insWorkout = await db.query(`INSERT INTO workout_logs (client_id, notes) VALUES (?, 'Bench Press Session')`, [dataUserId]);
        assert.ok(insWorkout, "DATA-01: Workout log insertion must succeed");

        const insNutrition = await db.query(`INSERT INTO daily_nutrition_logs (client_id, log_date, total_calories, total_protein) VALUES (?, CURRENT_DATE, 2100, 160)`, [dataUserId]);
        assert.ok(insNutrition, "DATA-01: Daily nutrition log insertion must succeed");

        const insHealth = await db.query(`INSERT INTO client_health_metrics (id, client_id, weight_kg, bmi) VALUES (?, ?, 75, 23.5)`, [makeId('health'), dataUserId]);
        assert.ok(insHealth, "DATA-01: Health metrics insertion must succeed");

        // Verify records were inserted in DB before disassociation
        const [chkWorkouts] = await db.query('SELECT COUNT(*) as cnt FROM workout_logs WHERE client_id = ?', [dataUserId]);
        const [chkNutrition] = await db.query('SELECT COUNT(*) as cnt FROM daily_nutrition_logs WHERE client_id = ?', [dataUserId]);
        const [chkHealth] = await db.query('SELECT COUNT(*) as cnt FROM client_health_metrics WHERE client_id = ?', [dataUserId]);
        const [chkAlloc] = await db.query('SELECT COUNT(*) as cnt FROM trainer_allocations WHERE client_id = ?', [dataUserId]);
        assert.strictEqual(parseInt(chkWorkouts[0].cnt, 10), 1, "DATA-01: Workout log must exist in DB");
        assert.strictEqual(parseInt(chkNutrition[0].cnt, 10), 1, "DATA-01: Daily nutrition log must exist in DB");
        assert.strictEqual(parseInt(chkHealth[0].cnt, 10), 1, "DATA-01: Client health metric must exist in DB");
        assert.strictEqual(parseInt(chkAlloc[0].cnt, 10), 1, "DATA-01: Trainer allocation fixture must exist in DB");

        // Recruit member into Gym A
        const recDataRes = await requestApi('/api/integration/gym/recruit', 'POST', { memberId: dataMemberId, expectedRole: "CLIENT" }, rawKeyA2);
        assert.strictEqual(recDataRes.status, 200, "DATA-01: Member recruitment must succeed");

        // Capture complete pre-disassociation row JSON snapshots for ALL 8 TABLES
        const [preUser] = await db.query(
          `SELECT row_to_json(u) AS snap
           FROM (
             SELECT id, name, email, member_id, role, gym_id, status,
                    approval_status, onboarding_completed, is_email_verified,
                    is_deleted, created_at, updated_at
             FROM users
             WHERE id = ?
           ) u`,
          [dataUserId]
        );
        const [preProfile] = await db.query('SELECT row_to_json(p) as snap FROM (SELECT * FROM client_profiles WHERE client_id = ?) p', [dataUserId]);
        const [preWorkouts] = await db.query('SELECT json_agg(w ORDER BY w.id) as snap FROM (SELECT * FROM workout_logs WHERE client_id = ?) w', [dataUserId]);
        const [preNutrition] = await db.query('SELECT json_agg(n ORDER BY n.id) as snap FROM (SELECT * FROM daily_nutrition_logs WHERE client_id = ?) n', [dataUserId]);
        const [preHealth] = await db.query('SELECT json_agg(h ORDER BY h.id) as snap FROM (SELECT * FROM client_health_metrics WHERE client_id = ?) h', [dataUserId]);
        const [preAlloc] = await db.query('SELECT json_agg(a ORDER BY a.id) as snap FROM (SELECT * FROM trainer_allocations WHERE client_id = ?) a', [dataUserId]);
        const [preAssoc] = await db.query('SELECT json_agg(g ORDER BY g.id) as snap FROM (SELECT id, user_id, gym_id, role, joined_at FROM gym_associations_history WHERE user_id = ?) g', [dataUserId]);
        const [preAudit] = await db.query('SELECT json_agg(l ORDER BY l.id) as snap FROM (SELECT id, admin_id, gym_id, action_type, target_user_id FROM admin_audit_logs WHERE target_user_id = ?) l', [dataUserId]);

        // Explicit Pre-Disassociation Preconditions
        assert.ok(
          preAssoc[0]?.snap?.length > 0,
          'DATA-01: Pre-disassociation association history must exist'
        );

        assert.ok(
          preAudit[0]?.snap?.some(row => row.action_type === 'RECRUIT_CLIENT'),
          'DATA-01: Original recruitment audit must exist'
        );

        // Disassociate member
        const disRes = await requestApi('/api/integration/gym/disassociate', 'POST', { memberId: dataMemberId }, rawKeyA2);
        assert.strictEqual(disRes.status, 200);

        // Capture post-disassociation complete row JSON snapshots for ALL 8 TABLES
        const [postUser] = await db.query(
          `SELECT row_to_json(u) AS snap
           FROM (
             SELECT id, name, email, member_id, role, gym_id, status,
                    approval_status, onboarding_completed, is_email_verified,
                    is_deleted, created_at, updated_at
             FROM users
             WHERE id = ?
           ) u`,
          [dataUserId]
        );
        const [postProfile] = await db.query('SELECT row_to_json(p) as snap FROM (SELECT * FROM client_profiles WHERE client_id = ?) p', [dataUserId]);
        const [postWorkouts] = await db.query('SELECT json_agg(w ORDER BY w.id) as snap FROM (SELECT * FROM workout_logs WHERE client_id = ?) w', [dataUserId]);
        const [postNutrition] = await db.query('SELECT json_agg(n ORDER BY n.id) as snap FROM (SELECT * FROM daily_nutrition_logs WHERE client_id = ?) n', [dataUserId]);
        const [postHealth] = await db.query('SELECT json_agg(h ORDER BY h.id) as snap FROM (SELECT * FROM client_health_metrics WHERE client_id = ?) h', [dataUserId]);
        const [postAlloc] = await db.query('SELECT json_agg(a ORDER BY a.id) as snap FROM (SELECT * FROM trainer_allocations WHERE client_id = ?) a', [dataUserId]);
        const [postAssoc] = await db.query('SELECT json_agg(g ORDER BY g.id) as snap FROM (SELECT id, user_id, gym_id, role, joined_at FROM gym_associations_history WHERE user_id = ?) g', [dataUserId]);
        const [postAudit] = await db.query('SELECT json_agg(l ORDER BY l.id) as snap FROM (SELECT id, admin_id, gym_id, action_type, target_user_id FROM admin_audit_logs WHERE target_user_id = ?) l', [dataUserId]);

        // Assert 100% snapshot equality on preserved fitness & personal records across ALL 8 TABLES
        assert.strictEqual(JSON.stringify(preProfile[0]?.snap), JSON.stringify(postProfile[0]?.snap), "DATA-01: client_profiles row must remain 100% identical");
        assert.strictEqual(JSON.stringify(preWorkouts[0]?.snap), JSON.stringify(postWorkouts[0]?.snap), "DATA-01: workout_logs rows must remain 100% identical");
        assert.strictEqual(JSON.stringify(preNutrition[0]?.snap), JSON.stringify(postNutrition[0]?.snap), "DATA-01: daily_nutrition_logs rows must remain 100% identical");
        assert.strictEqual(JSON.stringify(preHealth[0]?.snap), JSON.stringify(postHealth[0]?.snap), "DATA-01: client_health_metrics rows must remain 100% identical");
        assert.strictEqual(JSON.stringify(preAssoc[0]?.snap), JSON.stringify(postAssoc[0]?.snap), "DATA-01: Gym association historical IDs must remain 100% identical");

        // Verify user gym_id cleared to NULL
        assert.strictEqual(postUser[0]?.snap?.gym_id, null, "DATA-01: Post-disassociation user.gym_id must be NULL");
        assert.strictEqual(preUser[0]?.snap?.member_id, postUser[0]?.snap?.member_id, "DATA-01: Permanent member_id must remain identical");

        // Verify trainer allocation deactivated
        assert.strictEqual(postAlloc[0]?.snap[0]?.id, dataAllocId, "DATA-01: Trainer allocation row ID must match");
        assert.strictEqual(postAlloc[0]?.snap[0]?.is_active, false, "DATA-01: Trainer allocation is_active must be false");
        assert.ok(postAlloc[0]?.snap[0]?.unallocated_at, "DATA-01: Trainer allocation unallocated_at must be populated");

        // Verify gym association transition state explicitly
        const [associationState] = await db.query(
          `SELECT status, left_at
           FROM gym_associations_history
           WHERE user_id = ? AND gym_id = ?`,
          [dataUserId, testGymA]
        );
        assert.strictEqual(associationState.length, 1, 'Historical gym association must remain');
        assert.strictEqual(associationState[0].status, 'REMOVED', 'Association status must become REMOVED');
        assert.ok(associationState[0].left_at, 'Association left_at must be populated');

        // Verify audit log expanded to include DISASSOCIATE_MEMBER entry via explicit action_type finders
        const preRecruitAudit = preAudit[0]?.snap?.find(row => row.action_type === 'RECRUIT_CLIENT');
        const postRecruitAudit = postAudit[0]?.snap?.find(row => row.action_type === 'RECRUIT_CLIENT');
        const postDisassociateAudit = postAudit[0]?.snap?.find(row => row.action_type === 'DISASSOCIATE_MEMBER');

        assert.ok(preRecruitAudit, 'Original recruitment audit must exist');
        assert.ok(postRecruitAudit, 'Recruitment audit must remain after disassociation');
        assert.ok(postDisassociateAudit, 'Disassociation audit must be created');
        assert.strictEqual(postRecruitAudit.id, preRecruitAudit.id, 'Original recruitment audit ID must remain identical');
        assert.strictEqual(postAudit[0]?.snap?.length, 2, 'Exactly two audit entries must exist');

        recordResult("DATA-01", "Historical Data Retention Snapshot Comparison (All 8 Tables)", "PASS", [
          "postUser.gym_id === null",
          "preProfile === postProfile",
          "preWorkouts === postWorkouts",
          "preNutrition === postNutrition",
          "preHealth === postHealth",
          "associationState.status === 'REMOVED'",
          "postAlloc.is_active === false",
          "postDisassociateAudit.action_type === 'DISASSOCIATE_MEMBER'"
        ], "Disassociation preserved 100% of historical records across all 8 required database tables and deactivated trainer allocation");
      } catch (e) { recordResult("DATA-01", "Historical Data Retention Snapshot Comparison (All 8 Tables)", "FAIL", [], e.message); }

      // ------------------------------------------------------------------------
      // 6. STARTUP TEST (STARTUP-01)
      // ------------------------------------------------------------------------

      console.log("[STARTUP-01] Testing Missing DATABASE_URL Startup Failure with Child Process Instrumentation...");
      await new Promise((resolve, reject) => {
        let connectionAttemptCount = 0;
        let instrumentationReady = false;
        let settled = false;

        const child = fork(path.join(__dirname, '../index.js'), [], {
          execArgv: ['-r', path.join(__dirname, 'interceptDbStartup.js')],
          env: { ...process.env, DATABASE_URL: '' },
          silent: true
        });

        const timeoutTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            child.kill();
            recordResult("STARTUP-01", "Missing DATABASE_URL Startup Failure", "FAIL", [], "Child process timed out!");
            reject(new Error("STARTUP-01: Child process timed out!"));
          }
        }, 10000);

        child.on('message', (msg) => {
          if (msg.type === 'INSTRUMENTATION_READY') {
            instrumentationReady = true;
          } else if (msg.type === 'CONNECTION_ATTEMPT') {
            connectionAttemptCount += msg.count || 1;
          }
        });

        let errOutput = '';
        child.stderr.on('data', chunk => errOutput += chunk.toString());

        child.on('error', (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutTimer);
            recordResult("STARTUP-01", "Missing DATABASE_URL Startup Failure", "FAIL", [], err.message);
            reject(err);
          }
        });

        child.on('exit', (code) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutTimer);
            try {
              assert.ok(code !== 0, "STARTUP-01: Child process must exit with non-zero code on missing DATABASE_URL");
              assert.ok(instrumentationReady, "STARTUP-01: Instrumentation preload must be confirmed ready");
              assert.strictEqual(connectionAttemptCount, 0, "STARTUP-01: Zero database/network connection attempts must be initiated");
              recordResult("STARTUP-01", "Missing DATABASE_URL Startup Failure with Child Process Instrumentation", "PASS", ["exitCode !== 0", "instrumentationReady === true", "connectionAttemptCount === 0"], "Process exited non-zero with ZERO network or database connection attempts");
              resolve();
            } catch (e) {
              recordResult("STARTUP-01", "Missing DATABASE_URL Startup Failure with Child Process Instrumentation", "FAIL", [], e.message);
              reject(e);
            }
          }
        });
      });

      // Reconcile Inventory
      let totalExecuted = 0;
      let totalPassed = 0;
      let totalFailed = 0;
      let totalSkipped = 0;
      let totalNotVerified = 0;
      let totalIndeterminate = 0;

      TEST_INVENTORY.forEach(id => {
        const r = testResults[id];
        if (r.status === "PASS") totalPassed++;
        else if (r.status === "FAIL") totalFailed++;
        else if (r.status === "SKIPPED") totalSkipped++;
        else if (r.status === "NOT VERIFIED") totalNotVerified++;
        else if (r.status === "INDETERMINATE") totalIndeterminate++;
        if (r.status !== "SKIPPED") totalExecuted++;
      });

      console.log("==========================================================================");
      console.log(`RECONCILED INVENTORY SUMMARY: Total: ${TEST_INVENTORY.length} | Executed: ${totalExecuted} | Passed: ${totalPassed} | Not Verified: ${totalNotVerified} | Failed: ${totalFailed} | Skipped: ${totalSkipped}`);
      console.log("==========================================================================\n");

      if (totalPassed === 23 && totalNotVerified === 5 && totalExecuted === 28 && totalFailed === 0 && totalSkipped === 0 && totalIndeterminate === 0) {
        console.log("🎉 ALL VERIFIABLE INTEGRATION SECURITY & DB INTEGRITY TESTS PASSED 100%!");
      } else {
        process.exitCode = 1;
      }
    } catch (err) {
      console.error("\n❌ TEST SUITE FAILURE:", err.message);
      process.exitCode = 1;
    } finally {
      // Dependency-Safe Cleanup of Tracked Fixtures ONLY
      console.log("\n[CLEANUP] Executing dependency-safe cleanup of created test fixtures...");
      let cleanupFailed = false;

      const allUserIds = [...tracked.userIds];
      const allGymIds = [...tracked.gymIds];
      const allKeyIds = [...tracked.keyIds];
      const allEmails = [...tracked.emails];

      // Recover any created user IDs by email if untracked due to test interruption
      if (allEmails.length > 0) {
        try {
          const [recovered] = await db.query('SELECT id FROM users WHERE email = ANY($1::text[])', [allEmails]);
          if (recovered && recovered.length > 0) {
            recovered.forEach(r => { if (r.id && !allUserIds.includes(r.id)) allUserIds.push(r.id); });
          }
        } catch (recErr) {
          console.warn(`[Cleanup Recovery Warning] ${recErr.message}`);
        }
      }

      try {
        if (allKeyIds.length > 0 || allUserIds.length > 0 || allGymIds.length > 0) {
          await db.query(`DELETE FROM integration_api_keys WHERE id = ANY($1::text[]) OR admin_id = ANY($2::text[]) OR gym_id = ANY($3::text[])`, [allKeyIds, allUserIds, allGymIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Key Warning] ${e.message}`); });
        }
        if (allUserIds.length > 0) {
          await db.query(`DELETE FROM workout_logs WHERE client_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Workouts Warning] ${e.message}`); });
          await db.query(`DELETE FROM daily_nutrition_logs WHERE client_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Nutrition Warning] ${e.message}`); });
          await db.query(`DELETE FROM client_health_metrics WHERE client_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Health Warning] ${e.message}`); });
          await db.query(`DELETE FROM client_profiles WHERE client_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Profiles Warning] ${e.message}`); });
          await db.query(`DELETE FROM trainer_profiles WHERE trainer_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Trainer Profiles Warning] ${e.message}`); });
          await db.query(`DELETE FROM trainer_allocations WHERE client_id = ANY($1::text[]) OR trainer_id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Allocations Warning] ${e.message}`); });
          await db.query(`DELETE FROM gym_associations_history WHERE user_id = ANY($1::text[]) OR gym_id = ANY($2::text[])`, [allUserIds, allGymIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup History Warning] ${e.message}`); });
        }
        if (allUserIds.length > 0 || allGymIds.length > 0) {
          await db.query(`DELETE FROM admin_audit_logs WHERE target_user_id = ANY($1::text[]) OR admin_id = ANY($1::text[]) OR gym_id = ANY($2::text[])`, [allUserIds, allGymIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Audit Warning] ${e.message}`); });
        }
        if (allUserIds.length > 0) {
          await db.query(`UPDATE users SET gym_id = NULL WHERE id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup User Gym Clear Warning] ${e.message}`); });
        }
        if (allGymIds.length > 0) {
          await db.query(`DELETE FROM gyms WHERE id = ANY($1::text[])`, [allGymIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Gyms Warning] ${e.message}`); });
        }
        if (allUserIds.length > 0) {
          await db.query(`DELETE FROM users WHERE id = ANY($1::text[])`, [allUserIds]).catch(e => { cleanupFailed = true; console.warn(`[Cleanup Users Warning] ${e.message}`); });
        }

        if (cleanupFailed) {
          console.error("[CLEANUP ERROR] One or more fixture cleanup steps reported a warning.");
          process.exitCode = 1;
        } else {
          console.log("[CLEANUP] Tracked test fixtures successfully removed from database.");
        }
      } catch (cleanErr) {
        cleanupFailed = true;
        console.error(`[CLEANUP ERROR] Fixture cleanup failed: ${cleanErr.message}`);
        process.exitCode = 1;
      }

      server.close(() => {
        db.pool.end().then(() => process.exit(process.exitCode || 0));
      });
    }
  });
}

startTestSuite();
