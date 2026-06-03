require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const views = path.join(__dirname, 'views');

// ─── View engine ──────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'templates'));

// Template helpers available in all views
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
app.use(session({
  secret: process.env.SESSION_SECRET || 'consilium-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 8 * 60 * 60 * 1000 },
}));

// ─── Public routes ────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(views, 'consiliumone-website.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(views, 'consiliumone-website.html')));
app.get('/business/detailed', (req, res) => res.sendFile(path.join(views, 'business-detailed.html')));
app.get('/business/quick',    (req, res) => res.sendFile(path.join(views, 'business-quick.html')));
app.get('/expert/detailed',   (req, res) => res.sendFile(path.join(views, 'expert-detailed.html')));
app.get('/expert/quick',      (req, res) => res.sendFile(path.join(views, 'expert-quick.html')));

// ─── Mongoose ─────────────────────────────────────────────────────────────────
const submissionSchema = new mongoose.Schema(
  { form_type: String },
  { strict: false, timestamps: true }
);
const Submission = mongoose.model('Submission', submissionSchema);

// ─── Form API ─────────────────────────────────────────────────────────────────
app.post('/api/submit', async (req, res) => {
  try {
    await Submission.create(req.body);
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

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) { crypto.timingSafeEqual(ba, ba); return false; }
  return crypto.timingSafeEqual(ba, bb);
}

// ─── Admin routes ─────────────────────────────────────────────────────────────
app.get('/admin/login', (req, res) => {
  if (req.session.authenticated) return res.redirect('/admin');
  res.render('admin/login', { error: !!req.query.error });
});

app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  const okUser = safeEqual(username, process.env.ADMIN_USERNAME || '');
  const okPass = safeEqual(password, process.env.ADMIN_PASSWORD || '');
  if (okUser && okPass) {
    req.session.authenticated = true;
    return res.redirect('/admin');
  }
  res.redirect('/admin/login?error=1');
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

app.get('/admin', requireAuth, async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 25;
    const typeFilter = req.query.type || '';
    const filter = typeFilter ? { form_type: typeFilter } : {};

    const [submissions, total] = await Promise.all([
      Submission.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Submission.countDocuments(filter),
    ]);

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
      prevUrl: page > 1 ? `/admin?${new URLSearchParams({ ...req.query, page: page - 1 })}` : null,
      nextUrl: page < pages ? `/admin?${new URLSearchParams({ ...req.query, page: page + 1 })}` : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error loading dashboard');
  }
});

app.get('/admin/download', requireAuth, async (req, res) => {
  try {
    const filter = req.query.type ? { form_type: req.query.type } : {};
    const submissions = await Submission.find(filter).sort({ createdAt: -1 }).lean();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="consilium-leads-${Date.now()}.csv"`);
    res.send('﻿' + toCSV(submissions));
  } catch (err) {
    res.status(500).send('Error generating CSV');
  }
});

// ─── CSV helper ───────────────────────────────────────────────────────────────
function toCSV(docs) {
  if (!docs.length) return 'No submissions';
  const skip = new Set(['_id', '__v']);
  const keys = [...new Set(docs.flatMap(d => Object.keys(d).filter(k => !skip.has(k))))];
  const esc = v => {
    if (v == null) return '';
    const s = Array.isArray(v) ? v.join('; ') : String(v);
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(','), ...docs.map(d => keys.map(k => esc(d[k])).join(','))].join('\r\n');
}

// ─── Start ────────────────────────────────────────────────────────────────────
mongoose
  .connect(process.env.DATABASE_URL)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(PORT, () =>
      console.log(`ConsiliumOne:  http://localhost:${PORT}\nAdmin panel:   http://localhost:${PORT}/admin`)
    );
  })
  .catch(err => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
