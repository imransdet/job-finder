import { google } from 'googleapis';
import { createHash } from 'node:crypto';
import { config, SHEETS, RAW_PLATFORM, LEGACY_APPLIED_PLATFORM, DEFAULT_PROFILE, assertGoogleConfig } from '../config.js';

let sheetsClientPromise = null;

function getSheetsClient() {
  if (!sheetsClientPromise) {
    assertGoogleConfig();
    const auth = new google.auth.JWT({
      email: config.google.serviceAccountEmail,
      key: config.google.privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    sheetsClientPromise = Promise.resolve(google.sheets({ version: 'v4', auth }));
  }
  return sheetsClientPromise;
}

// Convert a 0-based column index to an A1 column letter (0 -> A, 26 -> AA).
function colLetter(index) {
  let n = index;
  let letter = '';
  do {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return letter;
}

async function readValues(tab) {
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.google.sheetId,
    range: `${tab}`,
  });
  return res.data.values || [];
}

async function updateRange(range, values) {
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId: config.google.sheetId,
    range,
    valueInputOption: 'RAW',
    requestBody: { values },
  });
}

async function appendRow(tab, row) {
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.google.sheetId,
    range: `${tab}`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
}

async function listTabTitles() {
  const sheets = await getSheetsClient();
  const meta = await sheets.spreadsheets.get({ spreadsheetId: config.google.sheetId });
  return meta.data.sheets.map((s) => s.properties.title);
}

// Create a tab with the given header row if it doesn't already exist.
async function ensureSheet(tab, header) {
  const titles = await listTabTitles();
  if (titles.includes(tab)) return false;
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: config.google.sheetId,
    requestBody: { requests: [{ addSheet: { properties: { title: tab } } }] },
  });
  if (header && header.length) {
    await updateRange(`${tab}!A1:${colLetter(header.length - 1)}1`, [header]);
  }
  return true;
}

// Tolerant read: returns [] if the tab doesn't exist yet.
async function readValuesSafe(tab) {
  try {
    return await readValues(tab);
  } catch (err) {
    if (/Unable to parse range|not found/i.test(err.message)) return [];
    throw err;
  }
}

// ---- Jobs ---------------------------------------------------------------

// Canonical job field -> sheet header label.
const JOB_FIELDS = {
  id: 'Job ID',
  title: 'Job Title',
  company: 'Company',
  platform: 'Platform',
  location: 'Location',
  url: 'Job URL',
  description: 'Job Description',
  dateFound: 'Date Found',
  score: 'Match Score',
  reasons: 'Match Reasons',
  mismatches: 'Mismatches',
  status: 'Status',
  dateApplied: 'Date Applied',
  coverLetter: 'Cover Letter',
  notes: 'Notes',
  requiredSkills: 'Required Skills',
  skillsGap: 'Skills Gap',
  posted: 'Posted', // absolute posting datetime (ISO), derived from raw Posted + Scraped At
  workplace: 'Workplace', // Remote / Hybrid / On-site
  employmentType: 'Employment Type', // Full-time / Part-time / ...
  salary: 'Salary',
};

function buildHeaderIndex(header) {
  const map = {};
  header.forEach((label, i) => {
    map[String(label).trim().toLowerCase()] = i;
  });
  return map;
}

function splitList(value) {
  if (!value) return [];
  return String(value)
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function getJobs() {
  const rows = await readValues(SHEETS.JOBS);
  if (rows.length < 2) return [];
  const header = rows[0];
  const idx = buildHeaderIndex(header);

  return rows.slice(1).map((row, i) => {
    const get = (field) => {
      const col = idx[JOB_FIELDS[field].toLowerCase()];
      return col != null ? row[col] ?? '' : '';
    };
    const scoreRaw = get('score');
    return {
      __empty: !get('title') && !get('company') && !get('url'),
      id: get('id') || `row-${i + 2}`,
      title: get('title'),
      company: get('company'),
      platform: get('platform'),
      location: get('location'),
      url: get('url'),
      dateFound: get('dateFound'),
      score: scoreRaw === '' ? null : Number(scoreRaw),
      reasons: splitList(get('reasons')),
      mismatches: splitList(get('mismatches')),
      status: get('status') || 'New',
      dateApplied: get('dateApplied'),
      coverLetter: get('coverLetter'),
      notes: get('notes'),
      requiredSkills: splitList(get('requiredSkills')),
      skillsGap: splitList(get('skillsGap')),
      posted: get('posted'),
      workplace: get('workplace'),
      employmentType: get('employmentType'),
      salary: get('salary'),
      // Strip the legacy "— Hybrid · Full-time · €…" meta line older rows have appended.
      description: String(get('description')).replace(/\s*\n+—\s[^\n]*$/, '').trim(),
      __rowNumber: i + 2, // 1-based sheet row (header is row 1)
    };
  }).filter((j) => !j.__empty); // drop placeholder rows with no title/company/url
}

export async function getJobById(id) {
  const jobs = await getJobs();
  return jobs.find((j) => String(j.id) === String(id)) || null;
}

// Update specific fields on the job row identified by Job ID.
// `fields` keys are canonical job fields (see JOB_FIELDS). Array values are joined with ", ".
export async function updateJobFields(id, fields) {
  const rows = await readValues(SHEETS.JOBS);
  if (rows.length < 2) throw new Error('Jobs sheet is empty');
  const header = rows[0];
  const idx = buildHeaderIndex(header);
  const idCol = idx[JOB_FIELDS.id.toLowerCase()];

  const rowOffset = rows.slice(1).findIndex((r) => String(r[idCol] ?? '').trim() === String(id).trim());
  if (rowOffset === -1) throw new Error(`Job ${id} not found in Jobs sheet`);
  const rowNumber = rowOffset + 2;

  const updates = [];
  for (const [field, value] of Object.entries(fields)) {
    const label = JOB_FIELDS[field];
    if (!label) continue;
    const col = idx[label.toLowerCase()];
    if (col == null) continue;
    const cell = `${SHEETS.JOBS}!${colLetter(col)}${rowNumber}`;
    const out = Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value);
    updates.push({ range: cell, value: out });
  }

  for (const u of updates) {
    await updateRange(u.range, [[u.value]]);
  }
  return updates.length;
}

// Clear all AI-generated scoring columns so jobs get re-scored (e.g. after a profile
// or prompt change). Done in one batched clear call.
export async function clearScores() {
  const rows = await readValues(SHEETS.JOBS);
  if (rows.length < 2) return { cleared: 0 };
  const header = rows[0];
  const idx = buildHeaderIndex(header);
  const lastRow = rows.length;

  const fields = ['score', 'reasons', 'mismatches', 'requiredSkills', 'skillsGap'];
  const ranges = [];
  for (const f of fields) {
    const col = idx[JOB_FIELDS[f].toLowerCase()];
    if (col != null) ranges.push(`${SHEETS.JOBS}!${colLetter(col)}2:${colLetter(col)}${lastRow}`);
  }
  if (ranges.length === 0) return { cleared: 0 };

  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.batchClear({
    spreadsheetId: config.google.sheetId,
    requestBody: { ranges },
  });
  return { cleared: lastRow - 1 };
}

// ---- Raw scraper ingestion ---------------------------------------------

// Canonical raw field -> raw sheet header label.
const RAW_FIELDS = {
  title: 'Title',
  company: 'Company',
  location: 'Location',
  workplace: 'Workplace',
  employmentType: 'Employment Type',
  salary: 'Salary',
  posted: 'Posted',
  url: 'URL',
  description: 'Description',
  scrapedAt: 'Scraped At',
};

// Stable, deterministic Job ID derived from the URL (or title+company fallback).
function makeJobId(url, title, company) {
  const basis = (url && url.trim()) || `${title}|${company}`;
  const hash = createHash('sha1').update(basis).digest('hex').slice(0, 10);
  return `xing-${hash}`;
}

function isoDateOnly(value) {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toISOString().slice(0, 10);
}

// Convert a relative "Posted" string ("18 hours ago", "2 days ago", "yesterday") into an
// absolute ISO datetime, anchored to the Scraped At timestamp.
const RELATIVE_UNIT_MS = {
  minute: 60_000,
  min: 60_000,
  hour: 3_600_000,
  hr: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 2_592_000_000,
  year: 31_536_000_000,
};

function computePostedAt(relative, scrapedAtIso) {
  const base = scrapedAtIso ? new Date(scrapedAtIso) : new Date();
  if (isNaN(base)) return '';
  const s = String(relative || '').trim().toLowerCase();
  if (!s || /just now|moments?\s+ago|today/.test(s)) return base.toISOString();
  if (/yesterday/.test(s)) return new Date(base.getTime() - RELATIVE_UNIT_MS.day).toISOString();
  const m = s.match(/(\d+)\s*\+?\s*(minute|min|hour|hr|day|week|month|year)s?\s*ago/);
  if (!m) return base.toISOString();
  const offset = Number(m[1]) * (RELATIVE_UNIT_MS[m[2]] || 0);
  return new Date(base.getTime() - offset).toISOString();
}

// Read + normalize the raw scraper tab into spec-shaped job objects.
export async function getRawJobs() {
  const rows = await readValuesSafe(SHEETS.RAW);
  if (rows.length < 2) return [];
  const idx = buildHeaderIndex(rows[0]);
  const get = (row, field) => {
    const col = idx[RAW_FIELDS[field].toLowerCase()];
    return col != null ? row[col] ?? '' : '';
  };

  return rows.slice(1).map((row) => {
    const url = get(row, 'url');
    const title = get(row, 'title');
    const company = get(row, 'company');
    const scrapedAt = get(row, 'scrapedAt');
    return {
      id: makeJobId(url, title, company),
      title,
      company,
      platform: RAW_PLATFORM,
      location: get(row, 'location'),
      url,
      description: get(row, 'description'),
      workplace: get(row, 'workplace'),
      employmentType: get(row, 'employmentType'),
      salary: get(row, 'salary'),
      dateFound: isoDateOnly(scrapedAt),
      posted: computePostedAt(get(row, 'posted'), scrapedAt),
      status: 'New',
    };
  });
}

// Build a Jobs-sheet row array in the order of the existing Jobs header.
function buildJobRow(header, job) {
  const idx = buildHeaderIndex(header);
  const row = new Array(header.length).fill('');
  const put = (field, value) => {
    const col = idx[JOB_FIELDS[field].toLowerCase()];
    if (col != null) row[col] = Array.isArray(value) ? value.join(', ') : value ?? '';
  };
  put('id', job.id);
  put('title', job.title);
  put('company', job.company);
  put('platform', job.platform);
  put('location', job.location);
  put('url', job.url);
  put('description', job.description);
  put('dateFound', job.dateFound);
  put('posted', job.posted);
  put('workplace', job.workplace);
  put('employmentType', job.employmentType);
  put('salary', job.salary);
  put('status', job.status || 'New');
  return row;
}

// Ensure the Jobs tab has a "Posted" column; append it to the header if missing.
// Returns the (possibly extended) header array.
async function ensureJobsColumn(header, label) {
  if (header.map((h) => String(h).trim().toLowerCase()).includes(label.toLowerCase())) {
    return header;
  }
  const newHeader = [...header, label];
  await updateRange(`${SHEETS.JOBS}!${colLetter(header.length)}1`, [[label]]);
  return newHeader;
}

// Pull new rows from the RAW tab into the JOBS tab (deduped). Returns # appended.
export async function ingestRawJobs() {
  const [rawJobs, existing] = await Promise.all([getRawJobs(), getJobs()]);
  if (rawJobs.length === 0) return { appended: 0, totalRaw: 0 };

  const seenIds = new Set(existing.map((j) => String(j.id).trim()));
  const seenUrls = new Set(existing.map((j) => String(j.url || '').trim()).filter(Boolean));
  const seenTC = new Set(
    existing.map((j) => `${(j.title || '').trim().toLowerCase()}::${(j.company || '').trim().toLowerCase()}`)
  );

  let header = (await readValues(SHEETS.JOBS))[0];
  if (!header) throw new Error(`${SHEETS.JOBS} tab has no header row`);
  for (const col of ['Posted', 'Workplace', 'Employment Type', 'Salary']) {
    header = await ensureJobsColumn(header, col);
  }

  const newRows = [];
  for (const job of rawJobs) {
    const tc = `${(job.title || '').trim().toLowerCase()}::${(job.company || '').trim().toLowerCase()}`;
    if (seenIds.has(job.id)) continue;
    if (job.url && seenUrls.has(job.url.trim())) continue;
    if (job.title && job.company && seenTC.has(tc)) continue;
    seenIds.add(job.id);
    if (job.url) seenUrls.add(job.url.trim());
    seenTC.add(tc);
    newRows.push(buildJobRow(header, job));
  }

  if (newRows.length === 0) return { appended: 0, totalRaw: rawJobs.length };

  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.google.sheetId,
    range: `${SHEETS.JOBS}`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: newRows },
  });

  return { appended: newRows.length, totalRaw: rawJobs.length };
}

// One-time backfill: populate Posted / Workplace / Employment Type / Salary for existing
// Jobs rows from the raw scraper data (matched by Job ID).
export async function backfillPosted() {
  let header = (await readValues(SHEETS.JOBS))[0];
  if (!header) return { updated: 0 };
  for (const col of ['Posted', 'Workplace', 'Employment Type', 'Salary']) {
    header = await ensureJobsColumn(header, col);
  }

  const [existing, raw] = await Promise.all([getJobs(), getRawJobs()]);
  const rawById = new Map(raw.map((r) => [r.id, r]));

  let updated = 0;
  for (const job of existing) {
    const r = rawById.get(job.id);
    if (!r) continue;
    const fields = {};
    if (!job.posted && r.posted) fields.posted = r.posted;
    if (!job.workplace && r.workplace) fields.workplace = r.workplace;
    if (!job.employmentType && r.employmentType) fields.employmentType = r.employmentType;
    if (!job.salary && r.salary) fields.salary = r.salary;
    if (Object.keys(fields).length === 0) continue;
    await updateJobFields(job.id, fields);
    updated++;
  }
  return { updated };
}

// ---- Profile ------------------------------------------------------------

// Canonical profile field -> sheet "Label" value. Array fields are comma-separated in the sheet.
const PROFILE_FIELDS = [
  { key: 'name', label: 'Full Name', list: false },
  { key: 'phone', label: 'Phone', list: false },
  { key: 'email', label: 'Email', list: false },
  { key: 'linkedin', label: 'LinkedIn', list: false },
  { key: 'location', label: 'Location', list: false },
  { key: 'targetRoles', label: 'Target Roles', list: true },
  { key: 'targetLocations', label: 'Target Locations', list: true },
  { key: 'keySkills', label: 'Key Skills', list: true },
  { key: 'certifications', label: 'Certifications', list: true },
  { key: 'languages', label: 'Languages', list: true },
  { key: 'noticePeriod', label: 'Notice Period', list: false },
  { key: 'resumeSummary', label: 'Resume Summary', list: false },
  { key: 'avoid', label: 'Avoid', list: true },
];

export async function getProfile() {
  let rows = [];
  try {
    rows = await readValues(SHEETS.PROFILE);
  } catch {
    return { ...DEFAULT_PROFILE, __source: 'default' };
  }

  // Build label -> value map (skip header row if present).
  const byLabel = {};
  for (const row of rows) {
    const label = String(row[0] ?? '').trim().toLowerCase();
    if (!label || label === 'label') continue;
    byLabel[label] = row[1] ?? '';
  }

  const profile = {};
  let found = 0;
  for (const f of PROFILE_FIELDS) {
    const raw = byLabel[f.label.toLowerCase()];
    if (raw != null && String(raw).trim() !== '') {
      found++;
      profile[f.key] = f.list ? splitList(raw) : String(raw);
    } else {
      profile[f.key] = DEFAULT_PROFILE[f.key];
    }
  }
  profile.__source = found > 0 ? 'sheet' : 'default';
  return profile;
}

export async function updateProfile(updates) {
  const rows = await readValues(SHEETS.PROFILE);
  // Find existing label rows; default to writing the standard layout if empty.
  const hasHeader = rows.length && String(rows[0][0] ?? '').trim().toLowerCase() === 'label';
  const labelRowIndex = {}; // lowercased label -> sheet row number
  rows.forEach((row, i) => {
    const label = String(row[0] ?? '').trim().toLowerCase();
    if (label && label !== 'label') labelRowIndex[label] = i + 1;
  });

  let nextRow = rows.length + 1;

  for (const f of PROFILE_FIELDS) {
    if (!(f.key in updates)) continue;
    const value = f.list
      ? (Array.isArray(updates[f.key]) ? updates[f.key].join(', ') : String(updates[f.key]))
      : String(updates[f.key] ?? '');

    const existing = labelRowIndex[f.label.toLowerCase()];
    if (existing) {
      await updateRange(`${SHEETS.PROFILE}!B${existing}`, [[value]]);
    } else {
      const targetRow = hasHeader || rows.length ? nextRow : nextRow;
      await updateRange(`${SHEETS.PROFILE}!A${targetRow}:B${targetRow}`, [[f.label, value]]);
      labelRowIndex[f.label.toLowerCase()] = targetRow;
      nextRow++;
    }
  }
  return getProfile();
}

// ---- Applied Log --------------------------------------------------------

const APPLIED_FIELDS = {
  id: 'Job ID',
  title: 'Job Title',
  company: 'Company',
  platform: 'Platform',
  dateApplied: 'Date Applied',
  coverLetter: 'Cover Letter Used',
  outcome: 'Outcome',
  notes: 'Notes',
  interviewed: 'Interviewed', // "Yes" if this application reached an interview
};

const truthy = (v) => ['yes', 'true', '1', 'x', 'y'].includes(String(v ?? '').trim().toLowerCase());

// Ensure a tab has a column with the given header label; append it if missing.
async function ensureColumn(tab, label) {
  const rows = await readValuesSafe(tab);
  const header = rows[0] || [];
  if (header.map((h) => String(h).trim().toLowerCase()).includes(label.toLowerCase())) return header;
  await updateRange(`${tab}!${colLetter(header.length)}1`, [[label]]);
  return [...header, label];
}

const APPLIED_COLUMN_ORDER = ['id', 'title', 'company', 'platform', 'dateApplied', 'coverLetter', 'outcome', 'notes'];

export async function getAppliedLog() {
  const rows = await readValuesSafe(SHEETS.APPLIED);
  if (rows.length < 2) return [];
  const header = rows[0];
  const idx = buildHeaderIndex(header);
  return rows.slice(1).map((row, i) => {
    const get = (field) => {
      const col = idx[APPLIED_FIELDS[field].toLowerCase()];
      return col != null ? row[col] ?? '' : '';
    };
    return {
      id: get('id'),
      title: get('title'),
      company: get('company'),
      platform: get('platform'),
      dateApplied: get('dateApplied'),
      coverLetter: get('coverLetter'),
      outcome: get('outcome') || 'Pending',
      notes: get('notes'),
      interviewed: truthy(get('interviewed')),
      __rowNumber: i + 2,
    };
  });
}

export async function appendApplied(entry) {
  // Create the Applied Log tab (with header) if it doesn't exist yet.
  const header = APPLIED_COLUMN_ORDER.map((k) => APPLIED_FIELDS[k]);
  const created = await ensureSheet(SHEETS.APPLIED, header);
  if (!created) {
    const rows = await readValuesSafe(SHEETS.APPLIED);
    if (rows.length === 0) await appendRow(SHEETS.APPLIED, header);
  }
  const row = APPLIED_COLUMN_ORDER.map((k) => entry[k] ?? '');
  await appendRow(SHEETS.APPLIED, row);
}

export async function updateApplied(id, { outcome, notes, interviewed }) {
  // Ensure the Interviewed column exists before we read the header, if we're setting it.
  if (interviewed !== undefined) await ensureColumn(SHEETS.APPLIED, APPLIED_FIELDS.interviewed);

  const rows = await readValues(SHEETS.APPLIED);
  if (rows.length < 2) throw new Error('Applied Log is empty');
  const header = rows[0];
  const idx = buildHeaderIndex(header);
  const idCol = idx[APPLIED_FIELDS.id.toLowerCase()];

  const rowOffset = rows.slice(1).findIndex((r) => String(r[idCol] ?? '').trim() === String(id).trim());
  if (rowOffset === -1) throw new Error(`Applied entry ${id} not found`);
  const rowNumber = rowOffset + 2;

  if (outcome != null && idx[APPLIED_FIELDS.outcome.toLowerCase()] != null) {
    await updateRange(`${SHEETS.APPLIED}!${colLetter(idx[APPLIED_FIELDS.outcome.toLowerCase()])}${rowNumber}`, [[outcome]]);
  }
  if (notes != null && idx[APPLIED_FIELDS.notes.toLowerCase()] != null) {
    await updateRange(`${SHEETS.APPLIED}!${colLetter(idx[APPLIED_FIELDS.notes.toLowerCase()])}${rowNumber}`, [[notes]]);
  }
  if (interviewed !== undefined && idx[APPLIED_FIELDS.interviewed.toLowerCase()] != null) {
    await updateRange(
      `${SHEETS.APPLIED}!${colLetter(idx[APPLIED_FIELDS.interviewed.toLowerCase()])}${rowNumber}`,
      [[interviewed ? 'Yes' : '']]
    );
  }
}

// Set of Job IDs that already exist in the Applied Log (used to filter scoring).
export async function getAppliedJobIds() {
  const applied = await getAppliedLog();
  return new Set(applied.map((a) => String(a.id).trim()).filter(Boolean));
}

// ---- Key/value app state (e.g. pushed Top Matches feed) -----------------

export async function setAppState(key, value) {
  const tab = SHEETS.APPSTATE;
  await ensureSheet(tab, ['Key', 'Value']);
  const rows = await readValuesSafe(tab);
  const offset = rows.findIndex((r, i) => i > 0 && String(r[0] ?? '').trim() === key);
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (offset >= 0) {
    await updateRange(`${tab}!B${offset + 1}`, [[str]]);
  } else {
    await appendRow(tab, [key, str]);
  }
}

export async function getAppState(key) {
  const rows = await readValuesSafe(SHEETS.APPSTATE);
  const row = rows.find((r, i) => i > 0 && String(r[0] ?? '').trim() === key);
  return row ? row[1] ?? null : null;
}

const TOP_MATCHES_KEY = 'topMatches';

// Store the daily Top Matches feed (pushed by the external pipeline).
export async function saveTopMatches(feed) {
  const payload = {
    generatedAt: feed.generatedAt || new Date().toISOString(),
    location: feed.location || '',
    sincePeriod: feed.sincePeriod || '',
    count: Array.isArray(feed.jobs) ? feed.jobs.length : 0,
    jobs: feed.jobs || [],
  };
  await setAppState(TOP_MATCHES_KEY, JSON.stringify(payload));
  return payload;
}

export async function getTopMatchesFeed() {
  const raw = await getAppState(TOP_MATCHES_KEY);
  if (!raw) return { generatedAt: null, location: '', jobs: [] };
  try {
    return JSON.parse(raw);
  } catch {
    return { generatedAt: null, location: '', jobs: [] };
  }
}

// Read AI-scored top matches directly from the sheet (written by the pipeline).
const TOP_MATCH_FIELDS = {
  matchScore: 'Match Score',
  matchReason: 'Match Reason',
  title: 'Title',
  company: 'Company',
  location: 'Location',
  workplace: 'Workplace',
  employmentType: 'Employment Type',
  salary: 'Salary',
  posted: 'Posted',
  url: 'URL',
  description: 'Description',
  foundVia: 'Found Via (search terms)',
  scrapedAt: 'Scraped At',
};

export async function getTopMatchesFromSheet(sheetTab = SHEETS.TOP_MATCHES) {
  const rows = await readValuesSafe(sheetTab);
  if (rows.length < 2) return { generatedAt: null, location: '', count: 0, jobs: [] };
  const idx = buildHeaderIndex(rows[0]);
  const get = (row, f) => {
    const c = idx[TOP_MATCH_FIELDS[f].toLowerCase()];
    return c != null ? row[c] ?? '' : '';
  };

  let latest = 0;
  const jobs = rows
    .slice(1)
    .filter((r) => get(r, 'title') || get(r, 'company'))
    .map((row) => {
      const scrapedAt = get(row, 'scrapedAt');
      const t = Date.parse(scrapedAt);
      if (!isNaN(t)) latest = Math.max(latest, t);
      const scoreRaw = get(row, 'matchScore');
      return {
        matchScore: scoreRaw === '' ? null : Number(scoreRaw),
        matchReason: get(row, 'matchReason'),
        title: get(row, 'title'),
        company: get(row, 'company'),
        location: get(row, 'location'),
        workplace: get(row, 'workplace'),
        employmentType: get(row, 'employmentType'),
        salary: get(row, 'salary'),
        posted: get(row, 'posted'),
        url: get(row, 'url'),
        description: get(row, 'description'),
        foundVia: get(row, 'foundVia'),
        // Day the row was collected (used to group the UI by date).
        date: isoDateOnly(scrapedAt),
      };
    });

  // Rank by match score (highest first).
  jobs.sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  jobs.forEach((j, i) => {
    j.rank = i + 1;
  });

  return {
    generatedAt: latest ? new Date(latest).toISOString() : null,
    location: '',
    count: jobs.length,
    jobs,
  };
}

// ---- Legacy applied history (already-appled tab) ------------------------

const LEGACY_FIELDS = { company: 'Company Name', position: 'Position', date: 'Application Data' };

// Parse the varied date formats in the legacy sheet (DD.MM.YY, DD-MM-YY, DD/MM/YYYY) into
// an ISO date (YYYY-MM-DD). European order (day first). Returns the raw string if unparseable.
function parseLegacyDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);
  if (m) {
    let [, d, mo, y] = m;
    d = +d;
    mo = +mo;
    y = +y;
    if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (!isNaN(dt)) return dt.toISOString().slice(0, 10);
  }
  const dt = new Date(s);
  return isNaN(dt) ? s : dt.toISOString().slice(0, 10);
}

export async function getLegacyApplied() {
  const rows = await readValuesSafe(SHEETS.LEGACY_APPLIED);
  if (rows.length < 2) return [];
  const idx = buildHeaderIndex(rows[0]);
  const get = (row, f) => {
    const c = idx[LEGACY_FIELDS[f].toLowerCase()];
    return c != null ? row[c] ?? '' : '';
  };
  return rows
    .slice(1)
    .map((row, i) => {
      const company = String(get(row, 'company')).replace(/\s+/g, ' ').trim();
      if (!company) return null;
      const position = String(get(row, 'position')).replace(/\s+/g, ' ').trim();
      return {
        id: `legacy-${i + 2}`,
        company,
        // Position is missing for most imported rows — default it.
        title: position || 'QA Engineer (Default)',
        platform: LEGACY_APPLIED_PLATFORM,
        dateApplied: parseLegacyDate(get(row, 'date')),
        coverLetter: '',
        // No outcome data was recorded for the imported history — treat as Rejected
        // (drives the 90-day re-surface cooldown).
        outcome: 'Rejected',
        notes: '',
        interviewed: false,
        source: 'legacy',
        assumed: true,
        editable: false,
      };
    })
    .filter(Boolean);
}

// Merge the app's Applied Log with the legacy history, de-duplicated by company+title
// (preferring the editable app entry for the same job).
export async function getCombinedApplied() {
  const [app, legacy] = await Promise.all([getAppliedLog(), getLegacyApplied()]);
  const appEntries = app.map((e) => ({ ...e, source: 'app', editable: true }));

  const norm = (s) => String(s || '').toLowerCase().trim();

  // Index app entries by company so legacy rows for the same job can be folded in.
  const appTitlesByCompany = new Map();
  for (const e of appEntries) {
    const c = norm(e.company);
    if (!appTitlesByCompany.has(c)) appTitlesByCompany.set(c, []);
    appTitlesByCompany.get(c).push(norm(e.title));
  }

  const out = [...appEntries];
  const seenLegacy = new Set();
  for (const e of legacy) {
    const c = norm(e.company);
    const t = norm(e.title);

    // Skip if the same company already has an app entry whose title matches (exact or
    // one contains the other — handles "QA Engineer" vs the full scraped job title).
    const appTitles = appTitlesByCompany.get(c);
    if (appTitles && appTitles.some((at) => at === t || at.includes(t) || t.includes(at))) continue;

    // Dedup legacy rows among themselves by company + title + date.
    const key = `${c}|${t}|${e.dateApplied}`;
    if (seenLegacy.has(key)) continue;
    seenLegacy.add(key);
    out.push(e);
  }
  return out;
}
