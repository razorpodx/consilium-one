require('dotenv').config();
const pool = require('./db');
const { ensureSubmissionsTable, ensureUsersTable } = require('./schema');
const { hashPassword } = require('./auth');

const ADMIN_NAME     = process.env.ADMIN_NAME     || 'Admin';
const ADMIN_EMAIL    = process.env.ADMIN_EMAIL    || 'admin@consiliumone.in';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (() => { throw new Error('Set ADMIN_PASSWORD in .env before running this script'); })();

async function seed() {
  await pool.execute('SELECT 1');
  console.log('MySQL connected');

  await ensureSubmissionsTable(pool);
  await ensureUsersTable(pool);
  console.log('Tables ready');

  const [existing] = await pool.execute(
    'SELECT id FROM users WHERE email = ? LIMIT 1',
    [ADMIN_EMAIL]
  );

  if (existing.length > 0) {
    console.log(`Admin user already exists: ${ADMIN_EMAIL}`);
    process.exit(0);
  }

  const hashed = hashPassword(ADMIN_PASSWORD);
  await pool.execute(
    'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
    [ADMIN_NAME, ADMIN_EMAIL, hashed]
  );

  console.log(`✓ Admin user created: ${ADMIN_EMAIL}`);
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
