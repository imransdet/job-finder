import { Router } from 'express';
import {
  getJobs,
  getJobById,
  getProfile,
  updateJobFields,
  appendApplied,
  getAppliedJobIds,
  getCombinedApplied,
  ingestRawJobs,
  clearScores,
} from '../services/googleSheets.js';
import { applyPreScoringFilters, buildCooldownCompanies } from '../services/filters.js';
import { config } from '../config.js';
import { sortByScore } from '../services/scoring.js';
import { triggerBackgroundMatching, isMatchingInProgress } from '../services/scheduler.js';
import { cached, invalidate } from '../middleware/cache.js';

const router = Router();

const JOBS_CACHE_KEY = 'jobs:all';

async function loadJobsCached() {
  return cached(JOBS_CACHE_KEY, getJobs);
}

// GET /api/jobs — all jobs from the Jobs sheet (cached 5 min, stale-on-error).
router.get('/', async (req, res, next) => {
  try {
    const { data, cached: isCached, stale, updatedAt } = await loadJobsCached();
    res.json({ jobs: data, meta: { cached: isCached, stale, updatedAt } });
  } catch (err) {
    next(err);
  }
});

// GET /api/jobs/top5 — return the current top 5 already-scored jobs (fast, no z.ai
// call in the request path). If unscored jobs remain, kick off a background scoring
// run; the client polls this endpoint to pick up new scores as they land.
router.get('/top5', async (req, res, next) => {
  try {
    // Pull any new scraper rows into the Jobs tab.
    let ingested = { appended: 0 };
    try {
      ingested = await ingestRawJobs();
      if (ingested.appended > 0) invalidate(JOBS_CACHE_KEY);
    } catch (e) {
      console.error('Ingestion failed (continuing with existing jobs):', e.message);
    }

    const [{ data: jobs, stale, updatedAt }, appliedIds, appliedEntries] = await Promise.all([
      loadJobsCached(),
      getAppliedJobIds(),
      getCombinedApplied(),
    ]);

    const cooldownCompanies = buildCooldownCompanies(appliedEntries, config.applied);
    const filtered = applyPreScoringFilters(jobs, { appliedIds, cooldownCompanies });
    const scoredJobs = filtered.filter((j) => j.score != null && !Number.isNaN(j.score));
    const unscored = filtered.length - scoredJobs.length;

    // Start background scoring for any unscored jobs (non-blocking).
    let scoringTriggered = false;
    if (unscored > 0) scoringTriggered = triggerBackgroundMatching();

    // Only surface genuine matches: score >= MIN_SCORE, up to 5 (don't pad with weak ones).
    const MIN_SCORE = 5;
    const top = sortByScore(scoredJobs)
      .filter((j) => j.score >= MIN_SCORE)
      .slice(0, 5);

    res.json({
      jobs: top,
      meta: {
        minScore: MIN_SCORE,
        totalFiltered: filtered.length,
        scoredCount: scoredJobs.length,
        qualifying: top.length,
        belowThreshold: scoredJobs.length - scoredJobs.filter((j) => j.score >= MIN_SCORE).length,
        unscored,
        scoringInProgress: isMatchingInProgress(),
        scoringTriggered,
        ingested: ingested.appended,
        stale,
        updatedAt,
        generatedAt: Date.now(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/jobs/rescore — clear all scores and kick off background re-scoring
// (e.g. after a profile change). Returns immediately; scores refill via polling.
router.post('/rescore', async (req, res, next) => {
  try {
    const result = await clearScores();
    invalidate(JOBS_CACHE_KEY);
    const triggered = triggerBackgroundMatching();
    res.json({ ok: true, cleared: result.cleared, scoringTriggered: triggered });
  } catch (err) {
    next(err);
  }
});

// GET /api/jobs/:id — single job.
router.get('/:id', async (req, res, next) => {
  try {
    const job = await getJobById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

// POST /api/jobs/:id/apply — write to Applied Log + mark job Applied.
router.post('/:id/apply', async (req, res, next) => {
  try {
    const job = await getJobById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const today = new Date().toISOString().slice(0, 10);
    await appendApplied({
      id: job.id,
      title: job.title,
      company: job.company,
      platform: job.platform,
      dateApplied: today,
      coverLetter: req.body?.coverLetter || job.coverLetter || '',
      outcome: 'Pending',
      notes: req.body?.notes || '',
    });

    await updateJobFields(job.id, { status: 'Applied', dateApplied: today });
    invalidate(JOBS_CACHE_KEY);
    invalidate('applied:all');

    res.json({ ok: true, status: 'Applied', dateApplied: today });
  } catch (err) {
    next(err);
  }
});

// POST /api/jobs/:id/ignore — mark job Ignored.
router.post('/:id/ignore', async (req, res, next) => {
  try {
    const job = await getJobById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    await updateJobFields(job.id, { status: 'Ignored' });
    invalidate(JOBS_CACHE_KEY);
    res.json({ ok: true, status: 'Ignored' });
  } catch (err) {
    next(err);
  }
});

export default router;
