import { Router } from 'express';
import { getProfile, updateProfile } from '../services/googleSheets.js';
import { invalidate } from '../middleware/cache.js';

const router = Router();

// GET /api/profile — candidate profile from the My Profile sheet (falls back to defaults).
router.get('/', async (req, res, next) => {
  try {
    const profile = await getProfile();
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

// PUT /api/profile — write profile fields back to the My Profile sheet.
router.put('/', async (req, res, next) => {
  try {
    const profile = await updateProfile(req.body || {});
    invalidate('jobs:all'); // profile changes affect scoring context
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

export default router;
