require('dotenv').config();
const mysql = require('mysql2/promise');

// ─── Shared MySQL pool ──────────────────────────────────────────────────────
// Used by both the web server (server.js) and the seeders (seeders/index.js)
// so connection config lives in exactly one place.
const pool = mysql.createPool({
  host:     process.env.MYSQL_HOST     || 'localhost',
  port:     process.env.MYSQL_PORT     || 3306,
  user:     process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
});

module.exports = pool;
