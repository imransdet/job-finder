import { Router } from 'express';
import { appendApplied, getTopMatchesFromSheet } from '../services/googleSheets.js';
import { cached, invalidate } from '../middleware/cache.js';

const router = Router();

// GET /api/top-matches — AI-scored top matches read from the sheet (xing-raw-data),
// ranked by match score. Cached 10 min, stale-on-error.
router.get('/', async (req, res, next) => {
  try {
    const { data } = await cached('topmatches:feed', getTopMatchesFromSheet, 10 * 60 * 1000);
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