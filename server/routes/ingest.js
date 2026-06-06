import { Router } from 'express';
import { createHash } from 'node:crypto';
import { appendApplied, getAppliedLog, saveTopMatches } from '../services/googleSheets.js';
import { invalidate } from '../middleware/cache.js';

const router = Router();

const norm = (s) => String(s || '').toLowerCase().trim();

// Parse a flexible date (ISO, DD/MM/YYYY, DD.MM.YY, DD-MM-YY) into ISO YYYY-MM-DD.
// Defaults to today when missing.
function parseDate(raw) {
  if (!raw) return new Date().toISOString().slice(0, 10);
  const s = String(raw).trim();
  const m = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);
  if (m) {
    let [, d, mo, y] = m;
    d = +d;
    mo = +mo;
    y = +y;
    if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (!isNaN(dt)) return dt.toISOString().slice(0, 10);
  }
  const dt = new Date(s);
  return isNaN(dt) ? s : dt.toISOString().slice(0, 10);
}

// POST /api/ingest/applied — add an applied entry from an external system.
// Body (JSON): accepts spec-cased or camelCase keys:
//   { "Job Title": "...", "Company": "...", "Platform": "...", "Date Applied": "..." }
//   or { jobTitle/title, company, platform, dateApplied/date }
router.post('/applied', async (req, res, next) => {
  try {
    const b = req.body || {};
    const title = b['Job Title'] ?? b.jobTitle ?? b.title;
    const company = b['Company'] ?? b.company;
    const platform = b['Platform'] ?? b.platform ?? '';
    const dateRaw = b['Date Applied'] ?? b.dateApplied ?? b.date;

    if (!title || !company) {
      return res.status(400).json({ error: 'Job Title and Company are required' });
    }
    const dateApplied = parseDate(dateRaw);

    // Skip if the same company + title is already in the Applied Log (idempotent).
    const existing = await getAppliedLog();
    const dup = existing.find((e) => norm(e.company) === norm(company) && norm(e.title) === norm(title));
    if (dup) {
      return res.json({ ok: true, duplicate: true, message: 'Already in Applied Log', entry: { title, company, platform, dateApplied } });
    }

    const id = `ext-${createHash('sha1').update(`${company}|${title}|${dateApplied}`).digest('hex').slice(0, 10)}`;
    const entry = { id, title, company, platform, dateApplied, coverLetter: '', outcome: 'Pending', notes: '' };
    await appendApplied(entry);
    invalidate('applied:all');

    res.status(201).json({ ok: true, entry });
  } catch (err) {
    next(err);
  }
});

// POST /api/ingest/top-matches — receive the daily Top Matches feed from the pipeline.
// Body: the full feed JSON { generatedAt, location, sincePeriod, count, jobs: [...] }.
router.post('/top-matches', async (req, res, next) => {
  try {
    const feed = req.body || {};
    if (!Array.isArray(feed.jobs)) {
      return res.status(400).json({ error: 'Body must be the feed JSON with a "jobs" array' });
    }
    const saved = await saveTopMatches(feed);
    invalidate('topmatches:feed');
    res.status(201).json({ ok: true, count: saved.count, generatedAt: saved.generatedAt });
  } catch (err) {
    next(err);
  }
});

export default router;
