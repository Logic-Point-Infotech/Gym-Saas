const { Pool } = require('pg');

async function testConfig(name, config) {
  console.log(`\n--- Testing ${name} ---`);
  console.log(`Host: ${config.host || config.connectionString}`);
  const pool = new Pool(config);
  try {
    const res = await pool.query('SELECT current_database(), current_user, NOW()');
    console.log(`SUCCESS! Result:`, res.rows[0]);
  } catch (err) {
    console.error(`FAILED: ${err.message}`);
  } finally {
    await pool.end();
  }
}

async function runAll() {
  await testConfig("Direct Postgres (db.mdlpeualjuqgltlcsyey.supabase.co:5432)", {
    host: 'db.mdlpeualjuqgltlcsyey.supabase.co',
    port: 5432,
    user: 'postgres',
    password: 'Vyaym@1june2026',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  await testConfig("Supabase Pooler (aws-0-ap-south-1.pooler.supabase.com:5432 - Session)", {
    host: 'aws-0-ap-south-1.pooler.supabase.com',
    port: 5432,
    user: 'postgres.mdlpeualjuqgltlcsyey',
    password: 'Vyaym@1june2026',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  await testConfig("Supabase Pooler (aws-0-ap-south-1.pooler.supabase.com:6543 - Transaction)", {
    host: 'aws-0-ap-south-1.pooler.supabase.com',
    port: 6543,
    user: 'postgres.mdlpeualjuqgltlcsyey',
    password: 'Vyaym@1june2026',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });
}

runAll();
