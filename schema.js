// ─── Table definitions ──────────────────────────────────────────────────────
// Shared by server.js (app startup) and seeders/index.js so the schema lives
// in one place.

async function ensureSubmissionsTable(pool) {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS submissions (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      form_type  VARCHAR(100),
      data       JSON NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function ensureUsersTable(pool) {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(255),
      email      VARCHAR(255) NOT NULL UNIQUE,
      password   VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

module.exports = { ensureSubmissionsTable, ensureUsersTable };
