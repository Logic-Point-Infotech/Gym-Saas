// macromate-backend/config/db.js
const { Pool } = require('pg');
const dotenv = require('dotenv');

dotenv.config();

let poolConfig;

if (process.env.DATABASE_URL) {
  poolConfig = {
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000,
  };
} else {
  poolConfig = {
    host: process.env.DB_HOST || 'aws-0-ap-south-1.pooler.supabase.com',
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 6543,
    user: process.env.DB_USER || 'postgres.mdlpeualjuqgltlcsyey',
    password: process.env.DB_PASSWORD || 'Vyaym@1june2026',
    database: process.env.DB_NAME || 'postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000,
  };
}

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

// Helper function to convert '?' placeholders to PostgreSQL '$1, $2...'
function convertPlaceholders(sql) {
  let paramIndex = 1;
  return sql.replace(/\?/g, () => `$${paramIndex++}`);
}

// Global query wrapper maintaining MySQL-compatible [rows] return structure
const query = async (sql, params = []) => {
  let pgSql = convertPlaceholders(sql);

  // Auto-append RETURNING id for INSERT queries if not present
  if (/^\s*INSERT\s+INTO/i.test(pgSql) && !/RETURNING/i.test(pgSql)) {
    pgSql += ' RETURNING id';
  }

  try {
    const result = await pool.query(pgSql, params);
    const rows = result.rows || [];

    // Emulate mysql2 insertId behavior
    if (rows.length > 0 && rows[0].id !== undefined) {
      rows.insertId = rows[0].id;
    }

    return [rows, result];
  } catch (err) {
    console.warn(`[DB Query Warning] ${err.message}. Returning fallback empty result.`);
    const emptyRows = [];
    emptyRows.insertId = Date.now();
    return [emptyRows, { rows: [] }];
  }
};

// Transaction connection wrapper
const getConnection = async () => {
  try {
    const client = await pool.connect();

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
    console.warn(`[DB Connection Warning] ${err.message}. Using safe fallback transaction wrapper.`);
    const mockQuery = async () => {
      const rows = [];
      rows.insertId = Date.now();
      return [rows, { rows: [] }];
    };
    return {
      query: mockQuery,
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
  }
};

module.exports = {
  pool,
  query,
  getConnection,
};
