import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: process.env.PORT || 3001,
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  google: {
    sheetId: process.env.GOOGLE_SHEET_ID,
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    // Private keys are stored with literal "\n" in env files — convert back to real newlines.
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  },
  zai: {
    apiKey: process.env.ZAI_API_KEY,
    apiUrl: process.env.ZAI_API_URL || 'https://api.z.ai/api/paas/v4/chat/completions',
    model: process.env.ZAI_MODEL || 'glm-4.7-flash',
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'dev-insecure-secret',
    username: process.env.APP_USERNAME || '',
    password: process.env.APP_PASSWORD || '',
  },
  // Static API key for external systems posting to /api/ingest/*.
  ingest: {
    apiKey: process.env.INGEST_API_KEY || '',
  },
  applied: {
    // How long an already-applied company stays hidden from Dashboard matches before it
    // can resurface, by outcome.
    cooldownNoReplyDays: Number(process.env.COOLDOWN_NO_REPLY_DAYS || 60),
    cooldownRejectedDays: Number(process.env.COOLDOWN_REJECTED_DAYS || 90),
  },
  scheduler: {
    // Default: every day at 03:00 in the configured timezone.
    enabled: (process.env.SCHEDULER_ENABLED ?? 'true') !== 'false',
    cron: process.env.CRON_SCHEDULE || '0 3 * * *',
    timezone: process.env.CRON_TIMEZONE || 'Europe/Berlin',
    // Cap how many jobs the nightly batch scores (controls z.ai cost / runtime).
    maxToScore: Number(process.env.SCHEDULER_MAX_TO_SCORE || 50),
  },
};

// Sheet/tab names inside the spreadsheet (override via .env).
// RAW is the scraper output (Make.com/Xing); JOBS is the enriched working store
// (spec schema) that the app reads/writes. New RAW rows are ingested into JOBS.
export const SHEETS = {
  RAW: process.env.SHEET_RAW || 'xing-raw-data-1',
  JOBS: process.env.SHEET_JOBS || 'Jobs',
  PROFILE: process.env.SHEET_PROFILE || 'My Profile',
  APPLIED: process.env.SHEET_APPLIED || 'Applied Log',
  // Pre-existing manually-maintained applied history (Company Name, Position, Application Data).
  LEGACY_APPLIED: process.env.SHEET_LEGACY_APPLIED || 'already-appled',
  // Simple key/value store for app state (e.g. the pushed Top Matches feed).
  APPSTATE: process.env.SHEET_APPSTATE || 'AppState',
  // AI-scored top matches written directly to the sheet by the pipeline.
  TOP_MATCHES: process.env.SHEET_TOP_MATCHES || 'xing-raw-data',
  // LinkedIn raw data sheet (same shape as TOP_MATCHES), shown in a separate sub-tab.
  LINKEDIN_RAW: process.env.SHEET_LINKEDIN_RAW || 'ln-raw-data',
  // Glassdoor raw data sheet (same shape as TOP_MATCHES/LINKEDIN_RAW), shown in its own sub-tab.
  // Sheet is expected to exist once the external scraping pipeline for Glassdoor is wired up.
  GLASSDOOR_RAW: process.env.SHEET_GLASSDOOR_RAW || 'gd-raw-data',
  // StepStone raw data sheet (same shape as the others), shown in its own sub-tab.
  STEPSTONE_RAW: process.env.SHEET_STEPSTONE_RAW || 'ss-raw-data',
};

// Platform label assigned to jobs ingested from the RAW scraper tab.
export const RAW_PLATFORM = process.env.RAW_PLATFORM || 'Xing';

// Platform/source label shown for imported (legacy) applied history.
export const LEGACY_APPLIED_PLATFORM = process.env.LEGACY_APPLIED_PLATFORM || 'LinkedIn';

// Candidate profile used as a fallback when the My Profile sheet is empty/unreachable.
export const DEFAULT_PROFILE = {
  name: 'Md Al Imran',
  phone: '+49 179 1560104',
  email: 'imranreee@gmail.com',
  linkedin: 'https://www.linkedin.com/in/imransdet/',
  location: 'Essen, Germany',
  targetRoles: ['Senior QA Engineer', 'SDET', 'Test Automation Engineer', 'Lead QA Engineer'],
  targetLocations: ['Germany', 'Remote', 'Hybrid'],
  keySkills: [
    // UI automation
    'Playwright',
    'Cypress',
    'Selenium',
    'Appium',
    // API automation
    'Postman',
    'REST Assured',
    'Newman',
    // Performance
    'Grafana k6',
    // Languages
    'TypeScript',
    'JavaScript',
    'Java',
    'Python (basic)',
    'SQL',
    // CI/CD & DevOps
    'GitHub Actions',
    'Jenkins',
    'GitLab CI',
    'Azure DevOps',
    'CI/CD pipelines',
    // Frameworks & tooling
    'TestNG',
    'JUnit',
    'Page Object Model',
    'Allure',
    'BrowserStack',
    'Testim',
    'testRigor',
    'AI-assisted testing',
    // Test management & process
    'Jira',
    'Zephyr',
    'TestRail',
    'Xray',
    'Qase',
    'Agile/Scrum',
    // Testing expertise
    'Functional Testing',
    'Regression Testing',
    'Test Case Design',
    'Defect Tracking',
    'Distributed Systems Testing',
    'Test Automation',
    'Test Management',
    'Automotive E/E testing',
    'ISTQB',
    'ISTQB certification',
    // German variants (help match German-language postings)
    'Testautomation',
    'Testmanagement',
  ],
  certifications: ['ISTQB'],
  languages: ['English (fluent)', 'German (basic)'],
  noticePeriod: '30 days',
  avoid: ['Junior', 'C2 German', 'C1 German', 'Buchhalter', 'hardware testing', 'manufacturing QA'],
  resumeSummary:
    'ISTQB-certified QA Automation Engineer with 12+ years across fintech, IoT, telecom and enterprise QA. ' +
    'UI automation with Playwright, Cypress, Selenium and Appium; API automation with Postman, REST Assured and Newman; ' +
    'performance testing with Grafana k6. Strong in TypeScript, Java, JavaScript, basic Python and SQL, with CI/CD ' +
    'across GitHub Actions, Jenkins, GitLab CI and Azure DevOps. Skilled in functional, regression, re-testing, ' +
    'test case design, defect tracking and test documentation, plus AI-assisted testing and distributed systems testing. ' +
    'Currently Lead QA Engineer at AD Group (Australia, remote). Based in Essen, Germany with a valid work visa; ' +
    'English fluent, German basic.',
};

export function assertGoogleConfig() {
  const missing = [];
  if (!config.google.sheetId) missing.push('GOOGLE_SHEET_ID');
  if (!config.google.serviceAccountEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  if (!config.google.privateKey) missing.push('GOOGLE_PRIVATE_KEY');
  if (missing.length) {
    throw new Error(`Missing Google config env vars: ${missing.join(', ')}`);
  }
}
