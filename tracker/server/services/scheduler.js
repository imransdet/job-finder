import cron from 'node-cron';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from '../config.js';
import { getJobs, getProfile, getAppliedJobIds, getCombinedApplied, ingestRawJobs } from './googleSheets.js';
import { applyPreScoringFilters, buildCooldownCompanies } from './filters.js';
import { scoreAndRankJobs } from './scoring.js';
import { invalidate } from '../middleware/cache.js';

let __dirname;
try {
  __dirname = dirname(fileURLToPath(import.meta.url));
} catch {
  __dirname = process.cwd();
}
const STATE_FILE = join(__dirname, '..', '.scheduler-state.json');

// Persisted across restarts so we can detect *new* sheet rows between runs.
async function readState() {
  try {
    return JSON.parse(await readFile(STATE_FILE, 'utf8'));
  } catch {
    return { seenIds: [], lastRun: null, lastResult: null, running: false };
  }
}

async function writeState(state) {
  try {
    await writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (e) {
    console.error('[scheduler] failed to persist state:', e.message);
  }
}

let inFlight = false;

export function isMatchingInProgress() {
  return inFlight;
}

// Fire-and-forget: start a matching run in the background if one isn't already running.
// Used by the on-demand Dashboard refresh so the HTTP request returns immediately
// (z.ai free-tier rate limits make synchronous bulk scoring impractical).
export function triggerBackgroundMatching(opts = {}) {
  if (inFlight) return false;
  runMatchingJob({ trigger: 'on-demand', force: true, ...opts }).catch((e) =>
    console.error('[scheduler] background matching error:', e.message)
  );
  return true;
}

// The daily matching job: detect new rows, then score the new/unscored jobs.
// `force: true` (manual trigger) scores even when no new rows are detected.
export async function runMatchingJob({ trigger = 'cron', force = false } = {}) {
  if (inFlight) {
    return { skipped: true, reason: 'A matching run is already in progress' };
  }
  if (!config.google.sheetId || !config.google.serviceAccountEmail || !config.google.privateKey) {
    return { skipped: true, reason: 'Google Sheets is not configured' };
  }

  inFlight = true;
  const startedAt = new Date().toISOString();
  console.log(`[scheduler] matching run started (trigger=${trigger}) at ${startedAt}`);

  try {
    const state = await readState();
    const seen = new Set(state.seenIds || []);

    // 1. Ingest fresh scraper rows into the Jobs tab.
    const ingest = await ingestRawJobs();

    // Always read fresh from the sheet for the nightly run.
    invalidate('jobs:all');
    const [jobs, profile, appliedIds, appliedEntries] = await Promise.all([
      getJobs(),
      getProfile(),
      getAppliedJobIds(),
      getCombinedApplied(),
    ]);
    const cooldownCompanies = buildCooldownCompanies(appliedEntries, config.applied);

    const currentIds = jobs.map((j) => String(j.id).trim()).filter(Boolean);
    const newIds = currentIds.filter((id) => !seen.has(id));

    if (newIds.length === 0 && !force) {
      const result = {
        startedAt,
        finishedAt: new Date().toISOString(),
        trigger,
        ingested: ingest.appended,
        newRows: 0,
        scored: 0,
        message: 'No new jobs in the sheet — nothing to match.',
      };
      await writeState({ ...state, seenIds: currentIds, lastRun: result.finishedAt, lastResult: result });
      console.log('[scheduler]', result.message);
      return result;
    }

    const filtered = applyPreScoringFilters(jobs, { appliedIds, cooldownCompanies });
    // Nightly batch: score more jobs than the on-demand top5 path.
    const { newlyScored, totalRanked, scoringUnavailable, scored } = await scoreAndRankJobs(filtered, profile, {
      topN: 5,
      persist: true,
      maxToScore: config.scheduler.maxToScore,
    });

    if (newlyScored > 0) invalidate('jobs:all');

    const result = {
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger,
      ingested: ingest.appended,
      newRows: newIds.length,
      scored: newlyScored,
      totalRanked,
      scoringUnavailable,
      topMatches: scored.map((j) => ({ id: j.id, title: j.title, company: j.company, score: j.score })),
      message: scoringUnavailable
        ? `Found ${newIds.length} new job(s) but scoring was unavailable (check ZAI_API_KEY).`
        : `Matched ${newlyScored} job(s) from ${newIds.length} new row(s). Top score: ${scored[0]?.score ?? '—'}/10.`,
    };

    await writeState({ ...state, seenIds: currentIds, lastRun: result.finishedAt, lastResult: result });
    console.log('[scheduler]', result.message);
    return result;
  } catch (err) {
    console.error('[scheduler] matching run failed:', err.message);
    const result = {
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger,
      error: err.message,
      message: `Matching run failed: ${err.message}`,
    };
    const state = await readState();
    await writeState({ ...state, lastRun: result.finishedAt, lastResult: result });
    return result;
  } finally {
    inFlight = false;
  }
}

export async function getSchedulerStatus() {
  const state = await readState();
  return {
    enabled: config.scheduler.enabled,
    schedule: config.scheduler.cron,
    timezone: config.scheduler.timezone,
    running: inFlight,
    lastRun: state.lastRun,
    lastResult: state.lastResult,
    trackedJobs: (state.seenIds || []).length,
  };
}

let task = null;

export function startScheduler() {
  if (!config.scheduler.enabled) {
    console.log('[scheduler] disabled (SCHEDULER_ENABLED=false)');
    return;
  }
  if (!cron.validate(config.scheduler.cron)) {
    console.error(`[scheduler] invalid CRON_SCHEDULE "${config.scheduler.cron}" — scheduler not started`);
    return;
  }
  task = cron.schedule(config.scheduler.cron, () => runMatchingJob({ trigger: 'cron' }), {
    timezone: config.scheduler.timezone,
  });
  console.log(
    `[scheduler] daily matching scheduled: "${config.scheduler.cron}" (${config.scheduler.timezone})`
  );
  return task;
}
