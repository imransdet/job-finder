import { Router } from 'express';
import { appendApplied } from '../services/googleSheets.js';
import { invalidate } from '../middleware/cache.js';

const router = Router();

const ARBEITNOW_API = 'https://www.arbeitnow.com/api/job-board-api';

// GET /api/top-matches — fetch jobs from external source (Arbeitnow)
router.get('/', async (req, res, next) => {
  try {
    const { page = 1, search, location, remote } = req.query;
    const params = new URLSearchParams();
    params.set('page', page);

    const url = `${ARBEITNOW_API}?${params.toString()}`;
    const response = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error(`Arbeitnow API returned ${response.status}`);
    }

    const data = await response.json();
    let jobs = (data.data || []).map((job) => {
      const allText = `${job.location || ''} ${(job.tags || []).join(' ')} ${job.title || ''} ${job.description || ''}`.toLowerCase();
      let workplace = 'On-site';
      if (job.remote || allText.includes('remote')) {
        workplace = 'Remote';
      }
      if (allText.includes('hybrid')) {
        workplace = 'Hybrid';
      }
      return {
        id: job.slug || `ext-${job.id}`,
        title: job.title || '',
        company: job.company_name || '',
        url: job.url || '',
        location: job.location || '',
        remote: job.remote || false,
        workplace,
        employmentType: job.employment_type || '',
        salary: job.salary || '',
        posted: job.created_at || '',
        description: job.description || '',
        tags: job.tags || [],
        source: 'Arbeitnow',
      };
    }));

    // Client-side filtering by search term
    if (search) {
      const q = search.toLowerCase();
      jobs = jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          (j.description || '').toLowerCase().includes(q)
      );
    }

    // Filter by location
    if (location) {
      const q = location.toLowerCase();
      jobs = jobs.filter((j) => j.location.toLowerCase().includes(q));
    }

    // Filter by remote
    if (remote === 'true') {
      jobs = jobs.filter((j) => j.remote);
    }

    res.json({
      jobs,
      meta: {
        total: data.meta?.total || jobs.length,
        page: Number(page),
        totalPages: data.meta?.last_page || 1,
        source: 'Arbeitnow',
      },
    });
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