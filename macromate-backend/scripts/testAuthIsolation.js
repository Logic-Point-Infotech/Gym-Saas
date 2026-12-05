const db = require('../config/db');
const { registerTrainer, loginTrainer, registerClient, loginClient } = require('../controllers/authController');

function createMockReqRes(body) {
  const req = { body };
  let statusCode = 200;
  let responseData = null;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    }
  };

  return { req, res, getStatus: () => statusCode, getData: () => responseData };
}

async function runAuthIsolationTests() {
  console.log('=====================================================');
  console.log('PHASE 2 AUTHENTICATION & ISOLATION ACCEPTANCE TESTS');
  console.log('=====================================================\n');

  try {
    // Test 1: Register Trainer
    console.log('[Test 1] Registering fresh Trainer account...');
    const t1 = createMockReqRes({
      name: 'Coach Test',
      email: 'coach.test@macromate.com',
      password: 'password123',
      specialization: 'Strength Coach'
    });
    await registerTrainer(t1.req, t1.res, () => {});
    console.log(`  -> Status: ${t1.getStatus()}`);
    console.log(`  -> Response: Role=${t1.getData()?.user?.role}, MemberID=${t1.getData()?.user?.member_id}`);
    if (t1.getStatus() !== 201 || t1.getData()?.user?.role !== 'trainer') {
      throw new Error('Test 1 Failed: Trainer registration error');
    }

    // Test 2: Register Client
    console.log('\n[Test 2] Registering fresh Client account...');
    const c1 = createMockReqRes({
      name: 'Client Test',
      email: 'client.test@macromate.com',
      password: 'password123',
      age: 24,
      height_cm: 180,
      weight_kg: 78
    });
    await registerClient(c1.req, c1.res, () => {});
    console.log(`  -> Status: ${c1.getStatus()}`);
    console.log(`  -> Response: Role=${c1.getData()?.user?.role}, MemberID=${c1.getData()?.user?.member_id}`);
    if (c1.getStatus() !== 201 || c1.getData()?.user?.role !== 'client') {
      throw new Error('Test 2 Failed: Client registration error');
    }

    // Test 3: Trainer Login as Trainer
    console.log('\n[Test 3] Trainer logging in via Trainer Login...');
    const tl1 = createMockReqRes({
      email: 'coach.test@macromate.com',
      password: 'password123'
    });
    await loginTrainer(tl1.req, tl1.res, () => {});
    console.log(`  -> Status: ${tl1.getStatus()}`);
    console.log(`  -> Response: Role=${tl1.getData()?.user?.role}`);
    if (tl1.getStatus() !== 200 || tl1.getData()?.user?.role !== 'trainer') {
      throw new Error('Test 3 Failed: Trainer login failed');
    }

    // Test 4: Client Login as Client
    console.log('\n[Test 4] Client logging in via Client Login...');
    const cl1 = createMockReqRes({
      email: 'client.test@macromate.com',
      password: 'password123'
    });
    await loginClient(cl1.req, cl1.res, () => {});
    console.log(`  -> Status: ${cl1.getStatus()}`);
    console.log(`  -> Response: Role=${cl1.getData()?.user?.role}`);
    if (cl1.getStatus() !== 200 || cl1.getData()?.user?.role !== 'client') {
      throw new Error('Test 4 Failed: Client login failed');
    }

    // Test 5: Cross-login isolation (Trainer attempts Client login)
    console.log('\n[Test 5] Cross-login isolation check (Trainer trying Client Login route)...');
    const x1 = createMockReqRes({
      email: 'coach.test@macromate.com',
      password: 'password123'
    });
    await loginClient(x1.req, x1.res, () => {});
    console.log(`  -> Status: ${x1.getStatus()} (Expected 403 Forbidden)`);
    console.log(`  -> Message: "${x1.getData()?.message}"`);
    if (x1.getStatus() !== 403) {
      throw new Error('Test 5 Failed: Cross-login isolation broken!');
    }

    // Test 6: Cross-login isolation (Client attempts Trainer login)
    console.log('\n[Test 6] Cross-login isolation check (Client trying Trainer Login route)...');
    const x2 = createMockReqRes({
      email: 'client.test@macromate.com',
      password: 'password123'
    });
    await loginTrainer(x2.req, x2.res, () => {});
    console.log(`  -> Status: ${x2.getStatus()} (Expected 403 Forbidden)`);
    console.log(`  -> Message: "${x2.getData()?.message}"`);
    if (x2.getStatus() !== 403) {
      throw new Error('Test 6 Failed: Cross-login isolation broken!');
    }

    // Test 7: Duplicate Email Prevention (Register Client with existing Trainer email)
    console.log('\n[Test 7] Duplicate Email Check (Client signup with Trainer email)...');
    const dup1 = createMockReqRes({
      name: 'Imposter',
      email: 'coach.test@macromate.com',
      password: 'password123'
    });
    await registerClient(dup1.req, dup1.res, () => {});
    console.log(`  -> Status: ${dup1.getStatus()} (Expected 409 Conflict)`);
    console.log(`  -> Message: "${dup1.getData()?.message}"`);
    if (dup1.getStatus() !== 409) {
      throw new Error('Test 7 Failed: Duplicate email handled improperly');
    }

    // Test 8: Invalid password check
    console.log('\n[Test 8] Invalid password check...');
    const inv1 = createMockReqRes({
      email: 'client.test@macromate.com',
      password: 'wrongpassword'
    });
    await loginClient(inv1.req, inv1.res, () => {});
    console.log(`  -> Status: ${inv1.getStatus()} (Expected 401 Unauthorized)`);
    console.log(`  -> Message: "${inv1.getData()?.message}"`);
    if (inv1.getStatus() !== 401) {
      throw new Error('Test 8 Failed: Invalid password allowed');
    }

    console.log('\n✅ ALL AUTHENTICATION ISOLATION TESTS PASSED PERFECTLY!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Auth Isolation Test Error:', err);
    process.exit(1);
  }
}

runAuthIsolationTests();
