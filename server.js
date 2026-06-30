require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const pool = require('./db');
const { ensureSubmissionsTable, ensureUsersTable } = require('./schema');
const { verifyPassword } = require('./auth');
const { sendBusinessLeadEmail, sendExpertLeadEmail } = require('./mailer');

const app = express();
const PORT = process.env.PORT || 3000;
const views = path.join(__dirname, 'views');

async function initDB() {
  await ensureSubmissionsTable(pool);
  await ensureUsersTable(pool);
}

// ─── View engine ──────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'templates'));

app.locals.fmt = date =>
  new Date(date).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

app.locals.badgeStyle = t => {
  if (t && t.startsWith('Company')) return 'background:#dbeafe;color:#1e40af';
  if (t && t.startsWith('Expert'))  return 'background:#dcfce7;color:#166534';
  return 'background:#e8e4d9;color:#2a4a5e';
};

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(views));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'consilium-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 8 * 60 * 60 * 1000 },
}));

// ─── Public routes ────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(views, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(views, 'index.html')));
app.get('/business/detailed', (req, res) => res.sendFile(path.join(views, 'business-detailed.html')));
app.get('/business/quick',    (req, res) => res.sendFile(path.join(views, 'business-quick.html')));
app.get('/expert/detailed',   (req, res) => res.sendFile(path.join(views, 'expert-detailed.html')));
app.get('/expert/quick',      (req, res) => res.sendFile(path.join(views, 'expert-quick.html')));
app.get('/business-quick.html',    (req, res) => res.sendFile(path.join(views, 'business-quick.html')));
app.get('/business-detailed.html', (req, res) => res.sendFile(path.join(views, 'business-detailed.html')));
app.get('/expert-quick.html',      (req, res) => res.sendFile(path.join(views, 'expert-quick.html')));
app.get('/expert-detailed.html',   (req, res) => res.sendFile(path.join(views, 'expert-detailed.html')));
app.get('/manish-gahlaut.html',    (req, res) => res.sendFile(path.join(views, 'manish-gahlaut.html')));
app.get('/vishal-ahluwalia.html',  (req, res) => res.sendFile(path.join(views, 'vishal-ahluwalia.html')));

// ─── Form API ─────────────────────────────────────────────────────────────────
app.post('/api/submit', async (req, res) => {
  try {
    const { form_type } = req.body;

    // Send lead notification email before saving to DB
    try {
      if (form_type && form_type.startsWith('Company')) {
        await sendBusinessLeadEmail(req.body);
      } else if (form_type && form_type.startsWith('Expert')) {
        await sendExpertLeadEmail(req.body);
      }
    } catch (mailErr) {
      console.error('Email send failed:', mailErr.message);
      // Do not block DB save if email fails
    }

    await pool.execute(
      'INSERT INTO submissions (form_type, data) VALUES (?, ?)',
      [form_type || null, JSON.stringify(req.body)]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('DB error:', err.message);
    res.status(500).json({ ok: false, error: 'Could not save submission.' });
  }
});

// ─── Admin auth ───────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (req.session.authenticated) return next();
  res.redirect('/admin/login');
}

// ─── Admin routes ─────────────────────────────────────────────────────────────
app.get('/admin/login', (req, res) => {
  if (req.session.authenticated) return res.redirect('/admin');
  res.render('admin/login', { error: !!req.query.error });
});

app.post('/admin/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE email = ? LIMIT 1',
      [username]
    );
    const user = rows[0];
    if (user && verifyPassword(password, user.password)) {
      req.session.authenticated = true;
      req.session.userId = user.id;
      req.session.userEmail = user.email;
      return res.redirect('/admin');
    }
    res.redirect('/admin/login?error=1');
  } catch (err) {
    console.error('Login error:', err.message);
    res.redirect('/admin/login?error=1');
  }
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

app.get('/admin', requireAuth, async (req, res) => {
  try {
    const page       = Math.max(1, parseInt(req.query.page) || 1);
    const limit      = 25;
    const offset     = (page - 1) * limit;
    const typeFilter = req.query.type || '';

    const whereSql    = typeFilter ? 'WHERE form_type = ?' : '';
    const whereParams = typeFilter ? [typeFilter] : [];

    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM submissions ${whereSql}`,
      whereParams
    );

    const [rows] = await pool.query(
      `SELECT * FROM submissions ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...whereParams, limit, offset]
    );

    const submissions = rows.map(row => ({
      ...(typeof row.data === 'string' ? JSON.parse(row.data) : row.data),
      createdAt: row.created_at,
      id: row.id,
    }));

    const pages = Math.ceil(total / limit);
    const pageLinks = Array.from({ length: pages }, (_, i) => i + 1).map(n => ({
      n,
      url: `/admin?${new URLSearchParams({ ...req.query, page: n })}`,
      current: n === page,
    }));

    res.render('admin/dashboard', {
      submissions,
      page, pages, total,
      typeFilter,
      formTypes: ['Company · Quick', 'Company · Detailed', 'Expert · Quick', 'Expert · Detailed'],
      dlUrl: typeFilter ? `/admin/download?type=${encodeURIComponent(typeFilter)}` : '/admin/download',
      pageLinks,
      prevUrl: page > 1    ? `/admin?${new URLSearchParams({ ...req.query, page: page - 1 })}` : null,
      nextUrl: page < pages ? `/admin?${new URLSearchParams({ ...req.query, page: page + 1 })}` : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading dashboard');
  }
});

app.get('/admin/download', requireAuth, async (req, res) => {
  try {
    const typeFilter  = req.query.type || '';
    const whereSql    = typeFilter ? 'WHERE form_type = ?' : '';
    const whereParams = typeFilter ? [typeFilter] : [];

    const [rows] = await pool.execute(
      `SELECT * FROM submissions ${whereSql} ORDER BY created_at DESC`,
      whereParams
    );

    const submissions = rows.map(row => ({
      ...(typeof row.data === 'string' ? JSON.parse(row.data) : row.data),
      created_at: row.created_at,
      id: row.id,
    }));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="consilium-leads-${Date.now()}.csv"`);
    res.send('﻿' + toCSV(submissions));
  } catch (err) {
    console.error(err);
    res.status(500).send('Error generating CSV');
  }
});

// ─── CSV helper ───────────────────────────────────────────────────────────────
function toCSV(docs) {
  if (!docs.length) return 'No submissions';
  const keys = [...new Set(docs.flatMap(d => Object.keys(d)))];
  const esc = v => {
    if (v == null) return '';
    const s = Array.isArray(v) ? v.join('; ') : String(v);
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(','), ...docs.map(d => keys.map(k => esc(d[k])).join(','))].join('\r\n');
}

// ─── Start ────────────────────────────────────────────────────────────────────
async function start() {
  await pool.execute('SELECT 1'); // verify connection
  console.log('MySQL connected');
  await initDB();
  console.log('Database ready');
  app.listen(PORT, () =>
    console.log(`ConsiliumOne:  http://localhost:${PORT}\nAdmin panel:   http://localhost:${PORT}/admin`)
  );
}

start().catch(err => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
