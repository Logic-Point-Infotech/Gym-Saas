// macromate-backend/scripts/runMigration004.js
// Transactional, Advisory-Locked Controlled Migration Runner for Migration 004

const db = require('../config/db');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ADVISORY_LOCK_ID = 88912345;
const MIGRATION_VERSION = '004';
const MIGRATION_NAME = '004_add_integration_keys_and_history';

const runMigration004 = async () => {
  console.log(`[Migration ${MIGRATION_VERSION}] Starting controlled migration runner...`);

  let client;
  try {
    // 1. Acquire single checked-out PostgreSQL connection client
    client = await db.pool.connect();
    console.log(`[Migration ${MIGRATION_VERSION}] Connection client acquired.`);

    // 2. Acquire session-level advisory lock on this exact client
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
    console.log(`[Migration ${MIGRATION_VERSION}] Session advisory lock acquired.`);

    // 3. Ensure schema_migrations_ledger exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations_ledger (
          version VARCHAR(50) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          checksum VARCHAR(255) NOT NULL,
          applied_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
      );
    `);

    // 4. Check if migration 004 is already recorded
    const sqlPath = path.join(__dirname, '../migrations/004_add_integration_keys_and_history.sql');
    if (!fs.existsSync(sqlPath)) {
      throw new Error(`Migration SQL file not found at ${sqlPath}`);
    }

    const sqlContent = fs.readFileSync(sqlPath, 'utf8');
    const currentChecksum = crypto.createHash('sha256').update(sqlContent).digest('hex');

    const ledgerRes = await client.query('SELECT checksum FROM schema_migrations_ledger WHERE version = $1', [MIGRATION_VERSION]);
    if (ledgerRes.rows.length > 0) {
      const storedChecksum = ledgerRes.rows[0].checksum;
      if (storedChecksum === currentChecksum) {
        console.log(`[Migration ${MIGRATION_VERSION}] Already applied and verified matching checksum. Skipping.`);
        return;
      } else {
        throw new Error(`Migration checksum mismatch! Recorded: ${storedChecksum}, Current File: ${currentChecksum}`);
      }
    }

    // 5. Preflight Structural & Type Verification
    console.log(`[Migration ${MIGRATION_VERSION}] Running preflight schema checks...`);
    const tablesRes = await client.query(`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'
    `);
    const existingTables = (tablesRes.rows || []).map(r => r.table_name);

    // 6. Mandatory Duplicate Active Association Check (if gym_associations_history exists)
    if (existingTables.includes('gym_associations_history')) {
      console.log(`[Migration ${MIGRATION_VERSION}] Checking for duplicate active associations in gym_associations_history...`);
      const dupRes = await client.query(`
        SELECT user_id, COUNT(*) as active_count
        FROM gym_associations_history
        WHERE status = 'ACTIVE'
        GROUP BY user_id
        HAVING COUNT(*) > 1
      `);
      if (dupRes.rows.length > 0) {
        throw new Error(`Duplicate active associations found for ${dupRes.rows.length} users! Resolve data conflicts before applying index.`);
      }
    }

    // 7. Execute DDL statements & record ledger inside a single transaction
    console.log(`[Migration ${MIGRATION_VERSION}] Executing DDL queries...`);
    await client.query('BEGIN');

    // Execute SQL queries
    const queries = sqlContent.split(';').map(q => q.trim()).filter(q => q.length > 0);
    for (const statement of queries) {
      await client.query(statement);
    }

    // Insert ledger row
    await client.query(
      `INSERT INTO schema_migrations_ledger (version, name, checksum, applied_at)
       VALUES ($1, $2, $3, NOW())`,
      [MIGRATION_VERSION, MIGRATION_NAME, currentChecksum]
    );

    await client.query('COMMIT');
    console.log(`[Migration ${MIGRATION_VERSION}] Successfully applied and recorded in schema_migrations_ledger.`);

  } catch (err) {
    console.error(`[Migration ${MIGRATION_VERSION} ERROR] ${err.message}`);
    if (client) {
      try {
        await client.query('ROLLBACK');
        console.log(`[Migration ${MIGRATION_VERSION}] Transaction rolled back successfully.`);
      } catch (rbErr) {
        console.error(`[Migration ${MIGRATION_VERSION}] Rollback error:`, rbErr.message);
      }
    }
    process.exitCode = 1;
    throw err;
  } finally {
    if (client) {
      try {
        await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]);
        console.log(`[Migration ${MIGRATION_VERSION}] Advisory lock released.`);
      } catch (unlockErr) {
        console.error(`[Migration ${MIGRATION_VERSION}] Unlock error:`, unlockErr.message);
      }
      client.release();
      console.log(`[Migration ${MIGRATION_VERSION}] Connection client released.`);
    }
  }
};

if (require.main === module) {
  runMigration004()
    .then(() => {
      console.log(`[Migration ${MIGRATION_VERSION}] Execution complete.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(`[Migration ${MIGRATION_VERSION}] Migration failed:`, err.message);
      process.exit(1);
    });
}

module.exports = { runMigration004 };
