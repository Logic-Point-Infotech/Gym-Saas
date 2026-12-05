const { Pool } = require('pg');
const dns = require('dns');

const projectRef = 'mdlpeualjuqgltlcsyey';
const pass = 'Vyaym@1june2026';

const regions = [
  'aws-0-ap-south-1.pooler.supabase.com',
  'aws-0-us-east-1.pooler.supabase.com',
  'aws-0-eu-central-1.pooler.supabase.com',
  'aws-0-us-west-1.pooler.supabase.com',
  `db.${projectRef}.supabase.co`
];

async function testAll() {
  for (const host of regions) {
    console.log(`\nResolving ${host}...`);
    dns.lookup(host, async (err, address) => {
      if (err) {
        console.log(`  DNS failed: ${err.message}`);
      } else {
        console.log(`  DNS resolved: ${address}`);
        const pool = new Pool({
          host: host,
          port: 6543,
          user: `postgres.${projectRef}`,
          password: pass,
          database: 'postgres',
          ssl: { rejectUnauthorized: false },
          connectionTimeoutMillis: 5000
        });
        try {
          const res = await pool.query('SELECT 1 as test');
          console.log(`  >>> CONNECTION SUCCESSFUL ON ${host}! <<<`);
        } catch (e) {
          console.log(`  Connection error: ${e.message}`);
        } finally {
          await pool.end();
        }
      }
    });
  }
}

testAll();
