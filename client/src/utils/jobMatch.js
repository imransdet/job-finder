// Decides when two postings are the same job, and whether a job was already applied to.
// Sources spell companies and titles differently ("Autodesk" vs "Autodesk GmbH").

const LEGAL_WORDS = new Set([
  'gmbh', 'mbh', 'ag', 'se', 'kg', 'kgaa', 'ohg', 'ug', 'ev', 'co', 'inc', 'ltd', 'llc', 'plc', 'bv', 'sa',
  'group', 'gruppe', 'holding', 'germany', 'deutschland',
]);

// Too generic to identify a company when they are all that two names share.
const GENERIC_WORDS = new Set([
  'the', 'die', 'der', 'das', 'deutsche', 'german', 'european', 'global', 'international', 'digital',
  'software', 'data', 'it', 'tech', 'smart', 'new', 'first', 'one', 'peak', 'my', 'swiss', 'bank',
]);

const GENDER_RE =
  /\(?\s*\b(?:[mwfdxi]|div|gn)(?:\s*[/|:*]+\s*(?:[mwfdxi]|div|gn))+\b\s*\)?|\(?\ball genders?\b\)?|[([]gn[)\]]|\(default\)/gi;
// "... in Dresden" / "... in Frankfurt (Main)", but not "... Engineer in Test".
const CITY_SUFFIX_RE = /\s+in\s+(?!test\b)[A-ZÄÖÜ][\p{L}.-]+(?:\s*\([^)]*\)|\s+[A-ZÄÖÜ][\p{L}.-]+)?\s*$/u;

function tokens(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function companyTokens(name) {
  const words = tokens(String(name || '').replace(/\([^)]*\)/g, ' '));
  const core = words.filter((w) => !LEGAL_WORDS.has(w));
  return core.length ? core : words;
}

/** Same company, ignoring legal forms and trailing words ("Edeka" = "EDEKA IT Stiftung & Co. OHG"). */
export function sameCompany(a, b) {
  const x = companyTokens(a);
  const y = companyTokens(b);
  if (!x.length || !y.length) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (!short.every((w, i) => w === long[i])) return false;
  if (short.length === long.length) return true;
  return short.some((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
}

function titleTokens(title) {
  const cleaned = String(title || '').replace(GENDER_RE, ' ').trim().replace(CITY_SUFFIX_RE, '');
  return [...new Set(tokens(cleaned))].sort();
}

const titleKey = (title) => titleTokens(title).join(' ');

function similarity(a, b) {
  const x = titleTokens(a);
  const y = new Set(titleTokens(b));
  const shared = x.filter((w) => y.has(w)).length;
  return shared / (new Set([...x, ...y]).size || 1);
}

/**
 * 'exact'   – same company and same position
 * 'company' – same company, different position (reports the closest one)
 * 'none'
 */
export function findApplied(job, applied) {
  const entries = applied.filter((a) => sameCompany(a.company, job.company));
  if (!entries.length) return { matchType: 'none' };
  const newestFirst = [...entries].sort((a, b) => (b.dateApplied || '').localeCompare(a.dateApplied || ''));
  const key = titleKey(job.title);
  const exact = key && newestFirst.find((a) => titleKey(a.title) === key);
  if (exact) return { matchType: 'exact', date: exact.dateApplied, title: exact.title };
  const closest = newestFirst.reduce((best, a) =>
    similarity(a.title, job.title) > similarity(best.title, job.title) ? a : best
  );
  return { matchType: 'company', date: closest.dateApplied, title: closest.title };
}

/** Collapse repeats of one job (e.g. one ad per city). The best-scored stays, the rest go in `similar`. */
export function mergeDuplicates(jobs) {
  const byKey = new Map();
  const ranked = [...jobs].sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  for (const job of ranked) {
    const company = companyTokens(job.company).join(' ');
    const title = titleKey(job.title);
    const key = company && title ? `${company}::${title}` : `id::${job.id}`;
    if (byKey.has(key)) byKey.get(key).similar.push(job);
    else byKey.set(key, { ...job, similar: [] });
  }
  return [...byKey.values()];
}
