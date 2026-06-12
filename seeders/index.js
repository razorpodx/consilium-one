require('dotenv').config();
const pool = require('../db');
const { ensureUsersTable } = require('../schema');
const userSeeder = require('./UserSeeder');

// ─── Seeder runner ──────────────────────────────────────────────────────────
// Equivalent of `php artisan db:seed`. Register additional seeders in the
// `seeders` array below and they'll run in order.
const seeders = [
  { name: 'UserSeeder', run: userSeeder.run },
];

async function main() {
  await ensureUsersTable(pool);

  console.log('Seeding database...');
  for (const seeder of seeders) {
    console.log(`Running ${seeder.name}`);
    await seeder.run(pool);
  }
  console.log('Seeding complete.');
}

main()
  .then(() => pool.end())
  .catch(err => {
    console.error('Seeding failed:', err.message);
    pool.end();
    process.exit(1);
  });
