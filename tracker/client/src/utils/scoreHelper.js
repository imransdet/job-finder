// Helpers for displaying and working with match scores.

export function scoreColor(score) {
  if (score == null) return 'bg-slate-100 text-slate-500';
  if (score >= 8) return 'bg-emerald-100 text-emerald-700';
  if (score >= 6) return 'bg-amber-100 text-amber-700';
  if (score >= 4) return 'bg-orange-100 text-orange-700';
  return 'bg-rose-100 text-rose-700';
}

export function scoreLabel(score) {
  return score == null ? '—' : `${score}/10`;
}

export function platformColor(platform) {
  const p = (platform || '').toLowerCase();
  if (p.includes('linkedin')) return 'bg-[#0a66c2] text-white';
  if (p.includes('xing')) return 'bg-[#0698a0] text-white';
  if (p.includes('glassdoor')) return 'bg-[#0caa41] text-white';
  if (p.includes('stepstone')) return 'bg-[#005274] text-white';
  if (p.includes('arbeitnow')) return 'bg-indigo-600 text-white';
  return 'bg-slate-600 text-white';
}

// Infer Remote / Hybrid / On-site from location/description text.
export function workMode(job) {
  const text = `${job.location || ''} ${job.description || ''}`.toLowerCase();
  if (text.includes('remote')) return 'Remote';
  if (text.includes('hybrid')) return 'Hybrid';
  if (text.includes('on-site') || text.includes('onsite') || text.includes('vor ort')) return 'On-site';
  return null;
}

export function sortByScoreDesc(jobs) {
  return [...jobs].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

// Normalize a skill for fuzzy comparison ("REST Assured" ~ "RestAssured", "Grafana k6" ~ "k6").
function normSkill(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function skillsOverlap(a, b) {
  const x = normSkill(a);
  const y = normSkill(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

// Keep only short, tag-like items (drop sentence-y fragments from older scoring runs).
function isTagLike(s) {
  const str = String(s || '').trim();
  return str.length > 0 && str.length <= 30 && str.split(/\s+/).length <= 4;
}

// Generic words stripped when deriving a skill's distinctive search form.
const GENERIC_TOKENS = new Set([
  'testing', 'test', 'frameworks', 'framework', 'tools', 'tool', 'pipelines', 'pipeline',
  'level', 'domain', 'applications', 'application', 'automation', 'basic', 'engineer', 'engineering',
]);

// Derive search forms for a candidate skill: the full phrase, a generic-stripped form,
// and any distinctive numeric token (e.g. "k6" from "Grafana k6").
function skillForms(skill) {
  const core = String(skill || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // drop parentheticals e.g. "Python (basic)"
    .replace(/\s+/g, ' ')
    .trim();
  if (!core) return [];
  const forms = new Set([core]);
  const tokens = core.split(/[\s/\-]+/).filter(Boolean);
  const sig = tokens.filter((t) => !GENERIC_TOKENS.has(t));
  if (sig.length && sig.length < tokens.length) forms.add(sig.join(' '));
  tokens.forEach((t) => {
    if (/\d/.test(t) && t.length >= 2) forms.add(t);
  });
  return [...forms].filter((f) => f.length >= 2);
}

// Does a candidate skill appear in the job text? Uses word boundaries so "Java" does not
// match "JavaScript", and flexible separators so "REST Assured" matches "RestAssured".
function skillInText(skill, haystack) {
  for (const form of skillForms(skill)) {
    const esc = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s/\-]+/g, '[\\s/\\-]*');
    const re = new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i');
    if (re.test(haystack)) return true;
  }
  return false;
}

// Classify a job's skills relative to the candidate:
//  - matched (green): the CANDIDATE's own skills found anywhere in the job (title, required
//    skills, or full description) — not just z.ai's extracted keyword list.
//  - gap (orange): required skills the candidate lacks, as short tags.
export function classifySkills(job, candidateSkills = []) {
  const required = job.requiredSkills || [];
  const haystack = `${job.title || ''}\n${required.join(' , ')}\n${job.description || ''}`.toLowerCase();

  const matched = candidateSkills.filter((c) => skillInText(c, haystack));
  const matchedSet = new Set(matched.map(normSkill));

  const gapMap = new Map();
  for (const g of [...(job.skillsGap || []), ...required]) {
    if (!isTagLike(g)) continue;
    if (matchedSet.has(normSkill(g))) continue;
    if (candidateSkills.some((c) => skillsOverlap(c, g))) continue; // candidate actually has it
    gapMap.set(normSkill(g), g);
  }

  return { matched, gap: [...gapMap.values()] };
}

// Format an absolute posting datetime into { abs, rel } display strings.
// abs e.g. "30 May 2026, 19:45"; rel e.g. "18h ago".
export function formatPosted(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;

  const abs = d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  let rel;
  if (mins < 1) rel = 'just now';
  else if (mins < 60) rel = `${mins}m ago`;
  else if (mins < 60 * 24) rel = `${Math.round(mins / 60)}h ago`;
  else if (mins < 60 * 24 * 30) rel = `${Math.round(mins / (60 * 24))}d ago`;
  else rel = `${Math.round(mins / (60 * 24 * 30))}mo ago`;

  return { abs, rel };
}
