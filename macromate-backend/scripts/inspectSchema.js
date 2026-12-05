const db = require('../config/db');

async function inspectSchema() {
  console.log('=== INSPECTING POSTGRESQL TABLES & COLUMNS ===');
  try {
    const [tables] = await db.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `);
    console.log('Tables in database:', tables.map(t => t.table_name));

    for (const t of tables) {
      const [cols] = await db.query(`
        SELECT column_name, data_type, character_maximum_length
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ?
      `, [t.table_name]);
      console.log(`\nTable [${t.table_name}]:`);
      cols.forEach(c => console.log(`  - ${c.column_name}: ${c.data_type}`));
    }

    process.exit(0);
  } catch (err) {
    console.error('Inspect Schema Error:', err);
    process.exit(1);
  }
}

inspectSchema();
