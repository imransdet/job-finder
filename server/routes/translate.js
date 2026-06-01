import { Router } from 'express';
import { createHash } from 'node:crypto';
import { translateToEnglish } from '../services/zaiService.js';
import { cached } from '../middleware/cache.js';

const router = Router();

// POST /api/translate — translate text to English (cached by content hash for 24h).
router.post('/', async (req, res, next) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'text is required' });
    }
    const key = `translate:${createHash('sha1').update(text).digest('hex')}`;
    const { data } = await cached(key, () => translateToEnglish(text), 24 * 60 * 60 * 1000);
    res.json({ translated: data });
  } catch (err) {
    if (err.code === 'ZAI_NOT_CONFIGURED') {
      return res.status(503).json({ error: 'Translation unavailable (z.ai not configured)' });
    }
    next(err);
  }
});

export default router;
