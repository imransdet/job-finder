import { Page } from '@playwright/test';

export interface GlassdoorJobCard {
  jobId: string;
  url: string;
  title: string;
  company: string;
  location: string;
  posted: string;
  salary: string;
  workplace: string;
  employmentType: string;
}

/** Glassdoor's security page was shown. Retrying would only add to the traffic it objects to. */
export class GlassdoorBlockedError extends Error {
  constructor() {
    super('Glassdoor showed its "Humans only" security page');
  }
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Page Object for Glassdoor Germany job search (glassdoor.de).
 * No bot protection — accessible from headless Chromium and CI runners.
 * Selectors verified against www.glassdoor.de (July 2026).
 */
export class GlassdoorJobSearchPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  private sincePeriodToFromAge(sincePeriod: string): string {
    const map: Record<string, string> = {
      LAST_24_HOURS: '1',
      LAST_WEEK: '7',
      LAST_MONTH: '30',
    };
    return map[sincePeriod] ?? '1';
  }

  buildSearchUrl(keyword: string, location = 'Deutschland', sincePeriod = 'LAST_24_HOURS'): string {
    const u = new URL('https://www.glassdoor.de/Job/jobs.htm');
    u.searchParams.set('sc.keyword', keyword);
    u.searchParams.set('locT', 'N');
    u.searchParams.set('locId', '96'); // Germany nation ID
    u.searchParams.set('locKeyword', location);
    u.searchParams.set('fromAge', this.sincePeriodToFromAge(sincePeriod));
    return u.toString();
  }

  /** Best-effort cookie consent acceptance. */
  async acceptCookies() {
    await this.page.waitForTimeout(1500);
    const labels = ['Accept all', 'Accept All', 'Alle akzeptieren', 'Akzeptieren', 'Accept'];
    for (const label of labels) {
      const btn = this.page.getByRole('button', { name: label, exact: false });
      if (await btn.count().catch(() => 0)) {
        if (await btn.first().isVisible({ timeout: 1000 }).catch(() => false)) {
          await btn.first().click({ timeout: 5000 }).catch(() => {});
          await this.page.waitForTimeout(800);
          return;
        }
      }
    }
  }

  /**
   * Click the "Gepostet" date filter and select the matching option.
   * Glassdoor drops the `fromAge` URL param on redirect, so we apply it via UI.
   */
  async applyDateFilter(sincePeriod = 'LAST_24_HOURS') {
    const optionMap: Record<string, RegExp> = {
      LAST_24_HOURS: /letzte 24 stunden|last 24 hours/i,
      LAST_WEEK: /letzte 7 tage|last week/i,
      LAST_MONTH: /letzter monat|last month/i,
    };
    const optionRe = optionMap[sincePeriod];
    if (!optionRe) return;

    const gepostetBtn = this.page.getByRole('button', { name: /^Gepostet$/i });
    if (!(await gepostetBtn.count().catch(() => 0))) return;

    await gepostetBtn.first().click().catch(() => {});
    await this.page.waitForTimeout(800);

    const option = this.page.getByText(optionRe).first();
    if (await option.isVisible({ timeout: 2000 }).catch(() => false)) {
      await option.click().catch(() => {});
      await this.page.waitForTimeout(1500);
    } else {
      // Close the dropdown if option wasn't found
      await this.page.keyboard.press('Escape').catch(() => {});
    }
  }

  /** The visible "no results" text, or '' if there is none. */
  async noResultsText(): Promise<string> {
    // The count must be exactly 0: "30 Jobs" and "1.200 Jobs" are real results.
    const patterns = [/keine (jobs|treffer|ergebnisse)/i, /(?<![\d.,])0 (jobs|ergebnisse)/i, /no jobs found/i];
    for (const re of patterns) {
      const loc = this.page.getByText(re).first();
      if (await loc.isVisible().catch(() => false)) {
        return clean(await loc.innerText({ timeout: 2000 }).catch(() => 'no results')).slice(0, 120);
      }
    }
    return '';
  }

  /** True when Glassdoor shows its "Humans only" security page instead of results. */
  async isBlocked(): Promise<boolean> {
    if (/just a moment/i.test(await this.page.title().catch(() => ''))) return true;
    return this.page.getByText(/^humans only$/i).first().isVisible().catch(() => false);
  }

  async getJobCards(): Promise<GlassdoorJobCard[]> {
    const list = this.page.locator('ul[aria-label="Jobs List"]').first();
    await list.waitFor({ timeout: 15_000 }).catch(() => {});
    if (!(await list.isVisible().catch(() => false))) return [];

    const items = list.locator('> li');
    const n = await items.count().catch(() => 0);
    if (n === 0) return [];

    const results: GlassdoorJobCard[] = [];
    for (let i = 0; i < n; i++) {
      const item = items.nth(i);

      // Title and URL from the direct job-listing link (not the partner redirect link)
      const titleLink = item.locator('a[href*="/job-listing/"]').first();
      const href = await titleLink.getAttribute('href').catch(() => '') ?? '';
      if (!href) continue;
      const url = href.startsWith('http') ? href : `https://www.glassdoor.de${href}`;
      const title = clean(await titleLink.textContent().catch(() => ''));
      if (!title) continue;

      // Job ID from the ?jl= query param (stable, not the slug)
      const jobId = url.match(/[?&]jl=(\d+)/)?.[1] ?? url;

      // Company from the logo img alt: "Logo von {company}"
      const altText = await item.locator('img[alt^="Logo von"]').first()
        .getAttribute('alt').catch(() => '') ?? '';
      const company = altText.replace(/^Logo von\s*/i, '').trim();

      // Posted date text ("30T+", "13T", "24Std") visible on the card
      const cardText = await item.innerText().catch(() => '');
      const posted = cardText.match(/\b(\d+\s*(?:Std|T\+?|T))\b/)?.[0]?.trim() ?? '';

      // Salary if shown on card
      const salary =
        cardText.match(/€\s?[\d.,]+\s*[–\-]\s*€?\s?[\d.,]+/)?.[0]?.replace(/\s+/g, ' ').trim() ?? '';

      // Workplace from card badges (Glassdoor shows "Remote", "Hybrid", "Vor Ort")
      const workplace = /\bremote\b/i.test(cardText)
        ? 'Remote'
        : /\bhybrid\b/i.test(cardText)
        ? 'Hybrid'
        : '';

      // Employment type if shown on card
      const employmentType =
        cardText.match(/\b(Vollzeit|Teilzeit|Freelance|Praktikum|Werkstudent|Full-time|Part-time|Contract)\b/i)?.[1] ?? '';

      // Location: first short line that looks like a city (not the title, not the company)
      const lines = cardText.split('\n').map(l => l.trim()).filter(Boolean);
      const location = lines.find(l =>
        l !== title && l !== company && l.length > 2 && l.length < 60 &&
        !/^\d/.test(l) && !/^(Std|T\+?|T|€|Remote|Hybrid|Vor Ort|Vollzeit|Teilzeit)/i.test(l) &&
        !/logo/i.test(l)
      ) ?? '';

      results.push({ jobId, url, title, company, location, posted, salary, workplace, employmentType });
    }
    return results.filter((c) => c.jobId && c.title);
  }

  /**
   * Collect the job cards for one search. An empty or failed page is retried after
   * a pause. A security block is not retried: it throws GlassdoorBlockedError so the
   * caller can stop the run.
   */
  async collectCardsForKeyword(
    keyword: string,
    location = 'Deutschland',
    sincePeriod = 'LAST_24_HOURS',
    retryDelaysMs = [5_000, 15_000],
  ): Promise<GlassdoorJobCard[]> {
    for (let attempt = 0; ; attempt++) {
      const { cards, problem } = await this.searchOnce(keyword, location, sincePeriod);
      if (cards.length > 0) return cards;
      if (attempt >= retryDelaysMs.length) {
        console.log(`    no results for "${keyword}" after ${attempt + 1} attempts — ${problem}`);
        return [];
      }
      console.log(`    nothing for "${keyword}" (${problem}) — retrying in ${retryDelaysMs[attempt] / 1000}s`);
      await this.page.waitForTimeout(retryDelaysMs[attempt]);
    }
  }

  private async searchOnce(
    keyword: string,
    location: string,
    sincePeriod: string,
  ): Promise<{ cards: GlassdoorJobCard[]; problem: string }> {
    try {
      await this.page.goto(this.buildSearchUrl(keyword, location, sincePeriod), {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      });
    } catch (err) {
      return { cards: [], problem: `navigation failed: ${(err as Error).message.split('\n')[0]}` };
    }

    await this.page.waitForTimeout(2000);
    if (await this.isBlocked()) throw new GlassdoorBlockedError();

    const noResults = await this.noResultsText();
    if (noResults) return { cards: [], problem: `page says "${noResults}"` };

    await this.applyDateFilter(sincePeriod);
    const cards = await this.getJobCards();
    if (cards.length === 0 && (await this.isBlocked())) throw new GlassdoorBlockedError();
    const title = cards.length ? '' : await this.page.title().catch(() => '');
    return { cards, problem: `no job cards, title="${title}"` };
  }
}
