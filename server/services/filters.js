// German-language requirement keywords — jobs containing any of these are filtered out.
export const GERMAN_KEYWORDS = [
  'Deutsch C1',
  'Deutsch C2',
  'Muttersprache Deutsch',
  'native German',
  'fließend Deutsch',
  'sehr gute Deutschkenntnisse',
  'Deutschkenntnisse C1',
  'Deutschkenntnisse C2',
  'German C1',
  'German C2',
  'verhandlungssicheres Deutsch',
];

// Job titles containing these (non-QA roles) are filtered out.
export const NON_QA_TITLE_KEYWORDS = ['Buchhalter', 'Fahrer', 'Verkäufer', 'Mechaniker'];

export function hasGermanRequirement(job) {
  const haystack = `${job.title || ''} ${job.description || ''}`.toLowerCase();
  return GERMAN_KEYWORDS.some((kw) => haystack.includes(kw.toLowerCase()));
}

export function isNonQaRole(job) {
  const title = (job.title || '').toLowerCase();
  return NON_QA_TITLE_KEYWORDS.some((kw) => title.includes(kw.toLowerCase()));
}

// A job is a duplicate if it shares a Job ID, Title+Company, or URL with an earlier job.
export function dedupeJobs(jobs) {
  const seenIds = new Set();
  const seenTitleCompany = new Set();
  const seenUrls = new Set();
  const out = [];

  for (const job of jobs) {
    const id = String(job.id || '').trim();
    const titleCompany = `${(job.title || '').trim().toLowerCase()}::${(job.company || '').trim().toLowerCase()}`;
    const url = String(job.url || '').trim();

    if (id && seenIds.has(id)) continue;
    if (job.title && job.company && seenTitleCompany.has(titleCompany)) continue;
    if (url && seenUrls.has(url)) continue;

    if (id) seenIds.add(id);
    if (job.title && job.company) seenTitleCompany.add(titleCompany);
    if (url) seenUrls.add(url);
    out.push(job);
  }
  return out;
}

const normCompany = (s) => String(s || '').toLowerCase().trim();

function daysSince(isoDate, now) {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (isNaN(d)) return null;
  return (now - d.getTime()) / (1000 * 60 * 60 * 24);
}

// Cooldown (in days) before an already-applied company can resurface, by outcome.
function cooldownDays(outcome, cfg) {
  const o = String(outcome || '').toLowerCase();
  if (o === 'rejected') return cfg.cooldownRejectedDays;
  if (o === 'interview' || o === 'offer') return Infinity; // still in play — don't re-recommend
  return cfg.cooldownNoReplyDays; // pending / ghosted / no reply
}

// From the combined applied history, build the set of companies currently within their
// re-apply cooldown (i.e. that should be hidden from matches right now).
export function buildCooldownCompanies(appliedEntries = [], cfg, now = Date.now()) {
  const inCooldown = new Set();
  for (const e of appliedEntries) {
    const company = normCompany(e.company);
    if (!company) continue;
    const cd = cooldownDays(e.outcome, cfg);
    const days = daysSince(e.dateApplied, now);
    // Unknown date → treat as still in cooldown (conservative: don't re-recommend).
    const hide = cd === Infinity || days == null || days < cd;
    if (hide) inCooldown.add(company);
  }
  return inCooldown;
}

// Apply the pre-scoring filters described in the spec.
//  - appliedIds: Set of Job IDs already in the Applied Log.
//  - cooldownCompanies: Set of normalized company names within their re-apply cooldown.
export function applyPreScoringFilters(jobs, { appliedIds = new Set(), cooldownCompanies = new Set() } = {}) {
  const deduped = dedupeJobs(jobs);
  return deduped.filter((job) => {
    if (appliedIds.has(String(job.id).trim())) return false;
    if (cooldownCompanies.has(normCompany(job.company))) return false;
    if (String(job.status).toLowerCase() === 'ignored') return false;
    if (String(job.status).toLowerCase() === 'applied') return false;
    if (hasGermanRequirement(job)) return false;
    if (isNonQaRole(job)) return false;
    return true;
  });
}
