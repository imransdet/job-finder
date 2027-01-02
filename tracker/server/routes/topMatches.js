import { Router } from 'express';
import { appendApplied, getTopMatchesFromSheet, getJobs } from '../services/googleSheets.js';
import { cached, invalidate } from '../middleware/cache.js';
import { SHEETS } from '../config.js';

const router = Router();

// Map ?source= values to sheet tabs. Unknown/missing defaults to Xing.
const SOURCE_SHEETS = {
  xing: SHEETS.TOP_MATCHES,
  linkedin: SHEETS.LINKEDIN_RAW,
  glassdoor: SHEETS.GLASSDOOR_RAW,
  stepstone: SHEETS.STEPSTONE_RAW,
};

// Fallback: when the dedicated Top Matches sheet is empty, derive the feed from the
// scored Jobs tab (only jobs that have a numeric score). Returns the same shape as
// getTopMatchesFromSheet so the client doesn't need to change.
async function getTopMatchesFallback() {
  const jobs = await getJobs();
  const scored = jobs
    .filter((j) => j.score != null && !Number.isNaN(Number(j.score)))
    .map((j) => ({
      matchScore: Number(j.score),
      matchReason: (j.reasons || []).join(', '),
      title: j.title,
      company: j.company,
      location: j.location,
      workplace: j.workplace,
      employmentType: j.employmentType,
      salary: j.salary,
      posted: j.posted,
      url: j.url,
      description: j.description,
      foundVia: '',
      date: j.dateFound || '',
    }))
    .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  scored.forEach((j, i) => {
    j.rank = i + 1;
  });
  return {
    generatedAt: scored.length ? new Date().toISOString() : null,
    location: '',
    count: scored.length,
    jobs: scored,
  };
}

// GET /api/top-matches — AI-scored top matches read from the sheet (xing-raw-data by default),
// ranked by match score. Use ?source=linkedin or ?source=glassdoor to read from their sheets
// instead. If the dedicated sheet is empty, falls back to the scored Jobs tab for the Xing
// source only. Cached 10 min, stale-on-error.
router.get('/', async (req, res, next) => {
  try {
    const sourceKey = String(req.query.source || 'xing').toLowerCase();
    const sheetTab = SOURCE_SHEETS[sourceKey] || SOURCE_SHEETS.xing;
    const cacheKey = `topmatches:feed:${sourceKey}`;
    const { data } = await cached(
      cacheKey,
      async () => {
        const sheet = await getTopMatchesFromSheet(sheetTab);
        // Fallback to the scored Jobs tab only for Xing when its dedicated sheet is empty.
        if (sheet.jobs.length === 0 && sourceKey === 'xing') {
          return getTopMatchesFallback();
        }
        return sheet;
      },
      10 * 60 * 1000
    );
    res.json(data || { generatedAt: null, jobs: [] });
  } catch (err) {
    next(err);
  }
});

// POST /api/top-matches/:id/apply — move a top match job to the Applied tab
router.post('/:id/apply', async (req, res, next) => {
  try {
    const { title, company, url, location, workplace, employmentType, salary, source } = req.body || {};
    if (!company || !title) {
      return res.status(400).json({ error: 'Company and position are required.' });
    }

    const today = new Date().toISOString().slice(0, 10);
    const entry = {
      id: req.params.id,
      title,
      company,
      platform: source || 'Arbeitnow',
      dateApplied: today,
      coverLetter: '',
      outcome: 'Pending',
      notes: '',
      url: url || '',
      location: location || '',
      workplace: workplace || '',
      employmentType: employmentType || '',
      salary: salary || '',
    };

    await appendApplied(entry);
    invalidate('applied:all');

    res.status(201).json({ ok: true, entry });
  } catch (err) {
    next(err);
  }
});

export default router;