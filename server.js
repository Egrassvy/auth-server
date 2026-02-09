const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ===== Middleware =====
app.use(cors());
app.use(express.json());

// Serve mobile web app from /public
app.use(express.static(path.join(__dirname, 'public')));

// ===== Database =====
const dbPath = path.join(__dirname, 'data.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// ===== Admin credentials =====
const ADMIN_NAME = 'Egrassvy';
const ADMIN_PASSWORD_HASH = bcrypt.hashSync('egormaster1', 10);

// Active admin tokens (in-memory)
const adminTokens = new Set();

// ===== Helpers =====
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ===== API Routes =====

// --- Health check ---
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Auth API Server is running' });
});

// --- Register ---
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;

  if (!name || name.trim().length < 2) {
    return res.json({ success: false, error: 'Name must be at least 2 characters' });
  }
  if (!email || !isValidEmail(email)) {
    return res.json({ success: false, error: 'Invalid email format' });
  }
  if (!password || password.length < 6) {
    return res.json({ success: false, error: 'Password must be at least 6 characters' });
  }

  try {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
    if (existing) {
      return res.json({ success: false, error: 'Email already registered' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const stmt = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)');
    const result = stmt.run(name.trim(), email.toLowerCase(), hash);

    res.json({
      success: true,
      userId: Number(result.lastInsertRowid),
      message: 'Registration successful!'
    });
  } catch (err) {
    res.json({ success: false, error: 'Registration error: ' + err.message });
  }
});

// --- Login ---
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.json({ success: false, error: 'Fill in all fields' });
  }

  try {
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    if (!user) {
      return res.json({ success: false, error: 'User not found' });
    }

    if (!bcrypt.compareSync(password, user.password)) {
      return res.json({ success: false, error: 'Invalid password' });
    }

    res.json({
      success: true,
      userId: user.id,
      name: user.name,
      message: 'Login successful!'
    });
  } catch (err) {
    res.json({ success: false, error: 'Login error: ' + err.message });
  }
});

// --- Get user by ID ---
app.get('/api/user/:id', (req, res) => {
  try {
    const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(req.params.id);
    if (!user) {
      return res.json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, user });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// --- Admin login ---
app.post('/api/admin/login', (req, res) => {
  const { name, password } = req.body;

  if (name === ADMIN_NAME && bcrypt.compareSync(password, ADMIN_PASSWORD_HASH)) {
    const token = crypto.randomUUID();
    adminTokens.add(token);
    return res.json({ success: true, token, message: 'Welcome, admin!' });
  }

  res.json({ success: false, error: 'Invalid credentials' });
});

// --- Admin middleware ---
function requireAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const token = auth.slice(7);
  if (!adminTokens.has(token)) {
    return res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
  next();
}

// --- Get all users (admin) ---
app.get('/api/admin/users', requireAdmin, (req, res) => {
  try {
    const users = db.prepare('SELECT id, name, email, created_at FROM users ORDER BY created_at DESC').all();
    res.json({ success: true, users });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// --- Delete user (admin) ---
app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  try {
    const stmt = db.prepare('DELETE FROM users WHERE id = ?');
    const result = stmt.run(req.params.id);
    if (result.changes === 0) {
      return res.json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, message: 'User deleted' });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// --- Fallback: serve mobile app for any non-API route ---
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// ===== Start server =====
app.listen(PORT, () => {
  console.log(`Auth API Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} for mobile web app`);
});
