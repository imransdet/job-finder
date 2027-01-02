import { Router } from 'express';
import { generateCoverLetter } from '../services/zaiService.js';
import { getProfile, getJobById } from '../services/googleSheets.js';

const router = Router();

// POST /api/cover-letter — generate a cover letter via z.ai.
// Accepts either { jobId } (looked up from the sheet) or an inline { job } object.
router.post('/', async (req, res, next) => {
  try {
    const { jobId, job: inlineJob } = req.body || {};
    let job = inlineJob;
    if (!job && jobId) {
      job = await getJobById(jobId);
    }
    if (!job || !job.title || !job.company) {
      return res.status(400).json({ error: 'A job with at least title and company is required' });
    }

    const profile = await getProfile();
    const letter = await generateCoverLetter(job, profile);
    res.json({ coverLetter: letter, profile, job });
  } catch (err) {
    if (err.code === 'ZAI_NOT_CONFIGURED') {
      return res.status(503).json({ error: 'Cover letter service is not configured (missing ZAI_API_KEY)' });
    }
    next(err);
  }
});

export default router;
