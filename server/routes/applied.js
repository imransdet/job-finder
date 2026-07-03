import { Router } from 'express';
import { createHash } from 'node:crypto';
import { getCombinedApplied, updateApplied, appendApplied } from '../services/googleSheets.js';
import { cached, invalidate } from '../middleware/cache.js';

const router = Router();

const APPLIED_CACHE_KEY = 'applied:all';

// GET /api/applied — app Applied Log merged with the legacy already-applied history.
router.get('/', async (req, res, next) => {
  try {
    const { data, cached: isCached, stale, updatedAt } = await cached(APPLIED_CACHE_KEY, getCombinedApplied);
    res.json({ applied: data, meta: { cached: isCached, stale, updatedAt } });
  } catch (err) {
    next(err);
  }
});

// POST /api/applied — manually add an applied entry.
router.post('/', async (req, res, next) => {
  try {
    const { company, title, platform, dateApplied } = req.body || {};
    if (!company || !title) {
      return res.status(400).json({ error: 'Company and position are required.' });
    }
    const id = `manual-${createHash('sha1').update(`${company}|${title}|${Date.now()}`).digest('hex').slice(0, 10)}`;
    const entry = {
      id,
      title,
      company,
      platform: platform || '',
      dateApplied: dateApplied || new Date().toISOString().slice(0, 10),
      coverLetter: '',
      outcome: 'Pending',
      notes: '',
    };
    await appendApplied(entry);
    invalidate(APPLIED_CACHE_KEY);
    res.status(201).json({ ok: true, entry });
  } catch (err) {
    next(err);
  }
});

// PUT /api/applied/:id — update outcome/notes for an applied entry.
router.put('/:id', async (req, res, next) => {
  try {
    const { outcome, notes, interviewed } = req.body || {};
    await updateApplied(req.params.id, { outcome, notes, interviewed });
    invalidate(APPLIED_CACHE_KEY);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
