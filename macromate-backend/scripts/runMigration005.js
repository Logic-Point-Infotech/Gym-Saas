const db = require('../config/db');
const fs = require('fs');
const path = require('path');

async function runMigration() {
  try {
    const sqlPath = path.join(__dirname, '../migrations/005_add_membership_payment_requests.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('[MIGRATION 005] Executing membership_payment_requests migration...');
    await db.query(sql);
    console.log('[MIGRATION 005] Migration 005 executed successfully!');
  } catch (err) {
    console.error('[MIGRATION 005 ERROR]', err.message);
  } finally {
    await db.pool.end();
  }
}

runMigration();
