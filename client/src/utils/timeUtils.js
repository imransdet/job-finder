/**
 * Parse a relative "Posted" string (e.g. "18 hours ago", "2 days ago", "yesterday")
 * anchored to the scrapedAt date, and return a dynamic relative time label
 * relative to *now*.
 *
 * @param {string} postedRaw  – raw Posted value from the sheet (e.g. "3 days ago")
 * @param {string} scrapedAt  – ISO date string or YYYY-MM-DD of when the row was scraped
 * @returns {string} – human-readable dynamic label, e.g. "5 days ago", "3 weeks ago"
 */

const UNIT_MS = {
  minute: 60_000,
  min: 60_000,
  hour: 3_600_000,
  hr: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
};

function parseRelativeToAbsolute(relative, scrapedAtIso) {
  const base = scrapedAtIso ? new Date(scrapedAtIso) : new Date();
  if (isNaN(base)) return null;

  const s = String(relative || '').trim().toLowerCase();
  if (!s || /just now|moments?\s+ago|today/.test(s)) return base;
  if (/yesterday/.test(s)) return new Date(base.getTime() - UNIT_MS.day);

  const m = s.match(/(\d+)\s*\+?\s*(minute|min|hour|hr|day|week|month|year)s?\s*ago/);
  if (!m) return base;
  const offset = Number(m[1]) * (UNIT_MS[m[2]] || 0);
  return new Date(base.getTime() - offset);
}

function toRelativeString(diffMs) {
  const abs = Math.abs(diffMs);
  const isPast = diffMs >= 0;

  if (abs < UNIT_MS.hour) {
    const n = Math.max(1, Math.round(abs / UNIT_MS.minute));
    return `${n} minute${n > 1 ? 's' : ''} ago`;
  }
  if (abs < UNIT_MS.day) {
    const n = Math.max(1, Math.round(abs / UNIT_MS.hour));
    return `${n} hour${n > 1 ? 's' : ''} ago`;
  }
  if (abs < UNIT_MS.week) {
    const n = Math.max(1, Math.round(abs / UNIT_MS.day));
    return `${n} day${n > 1 ? 's' : ''} ago`;
  }
  if (abs < UNIT_MS.month) {
    const n = Math.max(1, Math.round(abs / UNIT_MS.week));
    return `${n} week${n > 1 ? 's' : ''} ago`;
  }
  if (abs < UNIT_MS.year) {
    const n = Math.max(1, Math.round(abs / UNIT_MS.month));
    return `${n} month${n > 1 ? 's' : ''} ago`;
  }
  const n = Math.max(1, Math.round(abs / UNIT_MS.year));
  return `${n} year${n > 1 ? 's' : ''} ago`;
}

export function dynamicPostedLabel(postedRaw, scrapedAt) {
  if (!postedRaw) return '';

  // If postedRaw is already an ISO date string, use it directly
  const isoMatch = String(postedRaw).match(/^\d{4}-\d{2}-\d{2}(T|\s)/);
  let absoluteDate;
  if (isoMatch) {
    absoluteDate = new Date(postedRaw);
  } else {
    absoluteDate = parseRelativeToAbsolute(postedRaw, scrapedAt);
  }

  if (!absoluteDate || isNaN(absoluteDate)) return postedRaw;

  const diffMs = Date.now() - absoluteDate.getTime();
  return toRelativeString(diffMs);
}