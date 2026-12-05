const db = require('../config/db');

async function runTest() {
  try {
    console.log("Testing DB query SELECT id, name FROM users WHERE role = 'client'...");
    const [rows] = await db.query('SELECT id, name FROM users WHERE role = ?', ['client']);
    console.log("Success! Rows returned:", rows.length);
    console.log("Rows sample:", rows.slice(0, 2));
  } catch (err) {
    console.error("DB Query Error:", err.message);
    console.error("Stack:", err.stack);
  } finally {
    process.exit(0);
  }
}

runTest();
