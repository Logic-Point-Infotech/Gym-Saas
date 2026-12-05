const { Pool } = require('pg');
const dns = require('dns');

// Let's test different hostnames, ports, and connection formats
const configs = [
  {
    name: "Env DATABASE_URL (aws-0-ap-south-1.pooler.supabase.com:6543)",
    connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
  },
  {
    name: "Supabase Pooler Port 5432 (aws-0-ap-south-1.pooler.supabase.com:5432)",
    connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
  },
  {
    name: "Direct Supabase Host (db.mdlpeualjuqgltlcsyey.supabase.co:5432)",
    connectionString: "postgresql://postgres:Vyaym%401june2026@db.mdlpeualjuqgltlcsyey.supabase.co:5432/postgres"
  },
  {
    name: "Supabase US Pooler (aws-0-us-east-1.pooler.supabase.com:6543)",
    connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-us-east-1.pooler.supabase.com:6543/postgres"
  },
  {
    name: "Supabase US Pooler Port 5432 (aws-0-us-east-1.pooler.supabase.com:5432)",
    connectionString: "postgresql://postgres.mdlpeualjuqgltlcsyey:Vyaym%401june2026@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
  }
];

async function testAll() {
  for (const c of configs) {
    console.log(`\n========================================`);
    console.log(`Testing: ${c.name}`);
    console.log(`URI: ${c.connectionString}`);
    const pool = new Pool({
      connectionString: c.connectionString,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 5000
    });

    try {
      const res = await pool.query('SELECT current_database(), current_user, NOW()');
      console.log(`✅ SUCCESS! Connected to Postgres!`);
      console.log(`   Database: ${res.rows[0].current_database}`);
      console.log(`   User: ${res.rows[0].current_user}`);
      console.log(`   Time: ${res.rows[0].now}`);
    } catch (err) {
      console.error(`❌ FAILED: ${err.message}`);
    } finally {
      await pool.end();
    }
  }
}

testAll();
