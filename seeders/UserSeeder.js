const { hashPassword } = require('../auth');

// ─── UserSeeder ─────────────────────────────────────────────────────────────
// Like a Laravel database seeder: inserts the default admin user(s).
// Idempotent — running it again updates the existing row instead of erroring
// (matches on the unique `email` column).

const users = [
  {
    name:     process.env.ADMIN_NAME     || 'Administrator',
    email:    'admin@example.com',
    password: 'Admin@123',
  },
];

async function run(pool) {
  for (const user of users) {
    await pool.execute(
      `INSERT INTO users (name, email, password)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), password = VALUES(password)`,
      [user.name, user.email, hashPassword(user.password)]
    );
    console.log(`  ✓ seeded user: ${user.email}`);
  }
}

module.exports = { run };
