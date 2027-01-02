import { Router } from 'express';
import { getSchedulerStatus, runMatchingJob } from '../services/scheduler.js';

const router = Router();

// GET /api/scheduler — current status + last run summary.
router.get('/', async (req, res, next) => {
  try {
    res.json(await getSchedulerStatus());
  } catch (err) {
    next(err);
  }
});

// POST /api/scheduler/run — manually trigger a matching run now (force = score even
// when no new rows are detected).
router.post('/run', async (req, res, next) => {
  try {
    const result = await runMatchingJob({ trigger: 'manual', force: req.body?.force !== false });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
