// Client-side mirror of the backend German-language filter. The backend already
// filters top-5 scoring, but this is used for client-side filtering in list views.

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

const NON_QA_TITLE_KEYWORDS = ['Buchhalter', 'Fahrer', 'Verkäufer', 'Mechaniker'];

export function requiresGerman(job) {
  const haystack = `${job.title || ''} ${job.description || ''}`.toLowerCase();
  return GERMAN_KEYWORDS.some((kw) => haystack.includes(kw.toLowerCase()));
}

export function isNonQaRole(job) {
  const title = (job.title || '').toLowerCase();
  return NON_QA_TITLE_KEYWORDS.some((kw) => title.includes(kw.toLowerCase()));
}
