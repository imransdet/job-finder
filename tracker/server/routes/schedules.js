import { Router } from 'express';
import { config, SHEETS } from '../config.js';
import { getTopMatchesFromSheet } from '../services/googleSheets.js';
import { latestRun, startWorkflow } from '../services/githubActions.js';

const router = Router();

// Keep in step with .github/workflows/*-jobs.yml (UTC) and the Mac's launchd job (local time).
const COLLECTORS = [
  { id: 'xing', label: 'Xing', workflow: 'xing-jobs.yml', utcHour: 20, sheet: SHEETS.TOP_MATCHES },
  { id: 'stepstone', label: 'StepStone', workflow: 'stepstone-jobs.yml', utcHour: 21, sheet: SHEETS.STEPSTONE_RAW },
  { id: 'linkedin', label: 'LinkedIn Germany', workflow: 'linkedin-jobs.yml', utcHour: 23, sheet: SHEETS.LINKEDIN_RAW },
  { id: 'glassdoor', label: 'Glassdoor', macTime: '23:00', sheet: SHEETS.GLASSDOOR_RAW },
];

// GET /api/schedules — run times, last run and last saved jobs for each collector.
// One collector failing to load must not hide the others.
router.get('/', async (req, res, next) => {
  try {
    const collectors = await Promise.all(
      COLLECTORS.map(async ({ id, label, workflow, utcHour, macTime, sheet }) => {
        const [run, feed] = await Promise.allSettled([
          workflow ? latestRun(workflow) : null,
          getTopMatchesFromSheet(sheet),
        ]);
        return {
          id,
          label,
          runsOn: workflow ? 'github' : 'mac',
          utcHour,
          macTime,
          lastRun: run.status === 'fulfilled' ? run.value : null,
          error: run.status === 'rejected' ? run.reason.message : undefined,
          savedAt: feed.status === 'fulfilled' ? feed.value.generatedAt : null,
          savedCount: feed.status === 'fulfilled' ? feed.value.count : null,
        };
      })
    );
    res.json({ canRun: Boolean(config.github.token), collectors });
  } catch (err) {
    next(err);
  }
});

// POST /api/schedules/:id/run — start a GitHub collector now.
router.post('/:id/run', async (req, res, next) => {
  try {
    const collector = COLLECTORS.find((c) => c.id === req.params.id && c.workflow);
    if (!collector) return res.status(404).json({ error: 'This collector cannot be started from the website.' });
    if (!config.github.token) {
      return res.status(503).json({ error: 'Run now is not set up yet (GITHUB_ACTIONS_TOKEN is missing).' });
    }
    const run = await latestRun(collector.workflow);
    if (run?.running) return res.status(409).json({ error: `${collector.label} is already running.` });
    await startWorkflow(collector.workflow);
    res.status(202).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
