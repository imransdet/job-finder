import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { authMiddleware, login } from './middleware/auth.js';
import jobsRouter from './routes/jobs.js';
import profileRouter from './routes/profile.js';
import appliedRouter from './routes/applied.js';
import coverLetterRouter from './routes/coverLetter.js';
import translateRouter from './routes/translate.js';
import schedulerRouter from './routes/scheduler.js';
import { startScheduler } from './services/scheduler.js';

const app = express();

app.use(
  cors({
    origin: config.clientOrigins.length ? config.clientOrigins : true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Health check + config status (no secrets leaked).
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    googleConfigured: Boolean(config.google.sheetId && config.google.serviceAccountEmail && config.google.privateKey),
    zaiConfigured: Boolean(config.zai.apiKey),
    authRequired: Boolean(config.auth.password),
  });
});

// Auth
app.post('/api/login', express.json(), login);

// Protected API
app.use('/api/jobs', authMiddleware, jobsRouter);
app.use('/api/profile', authMiddleware, profileRouter);
app.use('/api/applied', authMiddleware, appliedRouter);
app.use('/api/cover-letter', authMiddleware, coverLetterRouter);
app.use('/api/translate', authMiddleware, translateRouter);
app.use('/api/scheduler', authMiddleware, schedulerRouter);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Central error handler — friendly message, full error logged server-side.
app.use((err, req, res, next) => {
  console.error('[API error]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
    code: err.code || undefined,
  });
});

app.listen(config.port, () => {
  console.log(`Job Tracker API running on http://localhost:${config.port}`);
  if (!config.google.sheetId) console.warn('⚠  GOOGLE_SHEET_ID not set');
  if (!config.zai.apiKey) console.warn('⚠  ZAI_API_KEY not set — scoring & cover letters disabled');
  startScheduler();
});
