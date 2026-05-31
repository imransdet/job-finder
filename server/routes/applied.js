import { Router } from 'express';
import { getCombinedApplied, updateApplied } from '../services/googleSheets.js';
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

// PUT /api/applied/:id — update outcome/notes for an applied entry.
router.put('/:id', async (req, res, next) => {
  try {
    const { outcome, notes } = req.body || {};
    await updateApplied(req.params.id, { outcome, notes });
    invalidate(APPLIED_CACHE_KEY);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
