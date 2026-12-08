// macromate-backend/config/db.js
const { Pool } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const dbUrl = process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : '';

// Fail fast synchronously during direct CLI process startup if DATABASE_URL is missing and not on Vercel
if (!dbUrl && !process.env.VERCEL) {
  console.error('Fatal DB Startup Error: DATABASE_URL environment variable is missing.');
  throw new Error('Fatal DB Startup Error: DATABASE_URL environment variable is missing.');
}

let poolInstance = null;

function getPool() {
  if (!poolInstance) {
    const currentDbUrl = process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : '';
    if (!currentDbUrl) {
      console.error('Fatal DB Error: DATABASE_URL environment variable is missing.');
      throw new Error('Fatal DB Error: DATABASE_URL environment variable is missing.');
    }
    poolInstance = new Pool({
      connectionString: currentDbUrl,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 10000,
    });
    poolInstance.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client:', err.message);
    });
  }
  return poolInstance;
}

// Helper function to convert '?' placeholders to PostgreSQL '$1, $2...'
function convertPlaceholders(sql) {
  let paramIndex = 1;
  return sql.replace(/\?/g, () => `$${paramIndex++}`);
}

// Global query wrapper maintaining [rows, result] structure
const query = async (sql, params = []) => {
  let pgSql = convertPlaceholders(sql);

  // Auto-append RETURNING id for INSERT queries if not present
  if (/^\s*INSERT\s+INTO/i.test(pgSql) && !/RETURNING/i.test(pgSql)) {
    pgSql += ' RETURNING id';
  }

  try {
    const activePool = getPool();
    const result = await activePool.query(pgSql, params);
    const rows = result.rows || [];

    // Emulate insertId behavior for INSERT queries
    if (rows.length > 0 && rows[0].id !== undefined) {
      rows.insertId = rows[0].id;
    }

    return [rows, result];
  } catch (err) {
    console.error(`[DB Query Error] ${err.message} (SQL: ${pgSql})`);
    throw err;
  }
};

// Transaction connection wrapper
const getConnection = async () => {
  try {
    const activePool = getPool();
    const client = await activePool.connect();

    const clientQuery = async (sql, params = []) => {
      let pgSql = convertPlaceholders(sql);
      if (/^\s*INSERT\s+INTO/i.test(pgSql) && !/RETURNING/i.test(pgSql)) {
        pgSql += ' RETURNING id';
      }
      const result = await client.query(pgSql, params);
      const rows = result.rows || [];
      if (rows.length > 0 && rows[0].id !== undefined) {
        rows.insertId = rows[0].id;
      }
      return [rows, result];
    };

    return {
      query: clientQuery,
      beginTransaction: () => client.query('BEGIN'),
      commit: () => client.query('COMMIT'),
      rollback: () => client.query('ROLLBACK'),
      release: () => client.release(),
    };
  } catch (err) {
    console.error(`[DB Connection Error] ${err.message}`);
    throw err;
  }
};

module.exports = {
  get pool() {
    return getPool();
  },
  query,
  getConnection,
};
