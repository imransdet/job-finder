import { scoreJob } from './zaiService.js';
import { updateJobFields } from './googleSheets.js';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export function sortByScore(jobs) {
  return [...jobs].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

// Max jobs to send to z.ai per run, to stay within the time budget
// (calls are sequential with a 2s delay between them).
const MAX_TO_SCORE_PER_RUN = 8;
const DELAY_BETWEEN_CALLS_MS = 3000;

// Score the filtered jobs and return the top N. Already-scored jobs reuse their
// stored score; up to MAX_TO_SCORE_PER_RUN unscored jobs are scored via z.ai and
// persisted back to the sheet so subsequent runs are fast.
export async function scoreAndRankJobs(
  filteredJobs,
  profile,
  { topN = 5, persist = true, maxToScore = MAX_TO_SCORE_PER_RUN } = {}
) {
  const result = {
    scored: [],
    scoringUnavailable: false,
    newlyScored: 0,
  };

  const needsScore = filteredJobs.filter((j) => j.score == null || Number.isNaN(j.score));
  const toScore = needsScore.slice(0, maxToScore);

  for (let i = 0; i < toScore.length; i++) {
    const job = toScore[i];
    try {
      const s = await scoreJob(job, profile);
      job.score = s.score;
      job.reasons = s.reasons;
      job.skillsGap = s.skillsGap;
      job.requiredSkills = s.requiredSkills;
      job.applyRecommended = s.applyRecommended;
      result.newlyScored++;

      if (persist && job.__rowNumber) {
        try {
          await updateJobFields(job.id, {
            score: s.score,
            reasons: s.reasons,
            skillsGap: s.skillsGap,
            requiredSkills: s.requiredSkills,
          });
        } catch (e) {
          // Persisting is best-effort; don't fail the whole run.
          console.error(`Failed to persist score for job ${job.id}:`, e.message);
        }
      }
    } catch (err) {
      console.error(`Scoring failed for job ${job.id}:`, err.message);
      if (['ZAI_NOT_CONFIGURED', 'ZAI_API_ERROR', 'ZAI_RATE_LIMIT'].includes(err.code)) {
        result.scoringUnavailable = true;
        break; // stop hammering a broken / rate-limited / unconfigured API
      }
    }
    if (i < toScore.length - 1) await delay(DELAY_BETWEEN_CALLS_MS);
  }

  const ranked = [...filteredJobs]
    .filter((j) => j.score != null && !Number.isNaN(j.score))
    .sort((a, b) => b.score - a.score);

  result.scored = ranked.slice(0, topN);
  result.totalRanked = ranked.length;
  return result;
}
