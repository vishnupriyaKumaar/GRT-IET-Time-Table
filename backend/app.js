const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '.env') }); // older layout, still honoured
const express = require('express');

const authRoutes = require('./routes/auth');
const timetableRoutes = require('./routes/timetable');
const guideRoutes = require('./routes/guide');
const { requireAuth, getSecret } = require('./middleware/auth');
const { isFirebaseConfigured } = require('./config/firebase');

// The Express app WITHOUT app.listen(). Vercel imports it through
// api/index.js; for local use backend/server.js listens on a port.
const app = express();
app.set('trust proxy', true); // real client IP behind Vercel's proxy
app.disable('x-powered-by');

// Timetable payloads (config + generated grids) travel as JSON. Vercel itself
// rejects request bodies over 4.5 MB before they reach this code.
app.use(express.json({ limit: '4mb' }));

// Never let a browser or CDN cache an API answer (login state etc.).
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Public: health check + login. Everything else needs a valid session.
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    checks: {
      jwtSecret: !!getSecret(),
      firebaseCredentials: isFirebaseConfigured(),
    },
  });
});
app.use('/api/auth', authRoutes);
app.use('/api/timetable', requireAuth, timetableRoutes);
app.use('/api/guide', requireAuth, guideRoutes);

// Unknown /api routes -> JSON 404 (instead of an HTML page).
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Last-resort error handler: always answer with JSON, never crash the request.
// (Body-parser errors such as "payload too large" also land here.)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The timetable data is too large to send. Try a smaller logo image.' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid request data.' });
  }
  console.error('Unhandled error:', err);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Server error', detail: err && err.message });
});

module.exports = app;
