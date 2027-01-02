import { config } from '../config.js';

function assertZaiConfig() {
  if (!config.zai.apiKey) {
    const err = new Error('ZAI_API_KEY is not configured');
    err.code = 'ZAI_NOT_CONFIGURED';
    throw err;
  }
}

async function callZai(messages, { temperature = 0.3, maxTokens = 1200, thinking = true } = {}) {
  assertZaiConfig();
  const body = {
    model: config.zai.model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  // GLM models are reasoning models — without disabling "thinking" they spend the
  // entire token budget on hidden reasoning and return empty content. Disable it
  // for structured/short outputs.
  if (!thinking) body.thinking = { type: 'disabled' };

  // Retry transient rate-limit (429) / server (5xx) errors with exponential backoff.
  const maxRetries = 4;
  let res;
  for (let attempt = 0; ; attempt++) {
    res = await fetch(config.zai.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.zai.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) break;

    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= maxRetries) {
      const text = await res.text().catch(() => '');
      const err = new Error(`z.ai API error ${res.status}: ${text.slice(0, 500)}`);
      err.code = res.status === 429 ? 'ZAI_RATE_LIMIT' : 'ZAI_API_ERROR';
      err.status = res.status;
      throw err;
    }

    // Honor Retry-After if present, else exponential backoff (2s, 4s, 8s, 16s).
    const retryAfter = Number(res.headers.get('retry-after'));
    const waitMs = retryAfter ? retryAfter * 1000 : 2000 * 2 ** attempt;
    await new Promise((r) => setTimeout(r, waitMs));
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    const err = new Error('z.ai returned an empty response');
    err.code = 'ZAI_EMPTY';
    throw err;
  }
  return content;
}

// Strip markdown code fences and parse the first JSON object found.
function parseJsonResponse(text) {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error('Could not parse JSON from z.ai response');
  }
}

function profileSummary(profile) {
  return [
    `Name: ${profile.name}`,
    `Target Roles: ${(profile.targetRoles || []).join(', ')}`,
    `Target Locations: ${(profile.targetLocations || []).join(', ')}`,
    `Key Skills: ${(profile.keySkills || []).join(', ')}`,
    `Certifications: ${(profile.certifications || []).join(', ')}`,
    `Languages: ${(profile.languages || []).join(', ')}`,
    `Notice Period: ${profile.noticePeriod}`,
    `Avoid: ${(profile.avoid || []).join(', ')}`,
    `Summary: ${profile.resumeSummary}`,
  ].join('\n');
}

export async function scoreJob(job, profile) {
  const system =
    `You are a job matching assistant. Candidate profile:\n${profileSummary(profile)}\n\n` +
    'Respond ONLY in JSON with this exact shape: ' +
    '{ "score": number 1-10, "reasons": string[], "skills_gap": string[], ' +
    '"apply_recommended": boolean, "required_skills": string[] }. ' +
    'Rules: ' +
    '"required_skills" = the key skills/technologies the JOB requires, as SHORT keywords (1-3 words each, ' +
    'e.g. "Playwright", "Selenium", "CI/CD", "German C1", "Kubernetes") — never sentences. ' +
    '"skills_gap" = skills the JOB requires that the CANDIDATE lacks, also as SHORT keywords (1-3 words each) — never sentences. ' +
    '"reasons" = up to 4 short phrases explaining the score. ' +
    'Score reflects overall fit between the candidate and the job (1=poor, 10=excellent). ' +
    'Do not include any commas inside individual array items. Output only the JSON, no extra text.';

  const user =
    `Job Title: ${job.title}\n` +
    `Company: ${job.company}\n` +
    `Location: ${job.location}\n` +
    `Platform: ${job.platform}\n` +
    `Job Description:\n${(job.description || '').slice(0, 4000)}`;

  const content = await callZai(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.2, maxTokens: 900, thinking: false }
  );

  const parsed = parseJsonResponse(content);
  const clampScore = Math.max(1, Math.min(10, Math.round(Number(parsed.score) || 0)));
  return {
    score: clampScore,
    reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [],
    skillsGap: Array.isArray(parsed.skills_gap) ? parsed.skills_gap : [],
    applyRecommended: Boolean(parsed.apply_recommended),
    requiredSkills: Array.isArray(parsed.required_skills) ? parsed.required_skills : [],
  };
}

export async function translateToEnglish(text) {
  const system =
    'You are a professional translator. Translate the user-provided job description into clear, natural English. ' +
    'If it is already in English, return it essentially unchanged. Preserve paragraph and line breaks. ' +
    'Output ONLY the translated text — no preamble, notes, or quotation marks.';
  const content = await callZai(
    [
      { role: 'system', content: system },
      { role: 'user', content: String(text || '').slice(0, 8000) },
    ],
    { temperature: 0.2, maxTokens: 3000, thinking: false }
  );
  return content.trim();
}

export async function generateCoverLetter(job, profile) {
  const system =
    'You are an expert career writer. Produce a clean, professional, single-page cover letter. ' +
    'Return ONLY the letter body text (no markdown, no commentary). ' +
    'Do not include placeholder text like [Company Address]. Keep it concise enough to fit one A4 page.';

  const user =
    'Generate a professional single-page cover letter for:\n' +
    `Candidate: ${profile.name}, ${profile.phone}, ${profile.email}, ${profile.linkedin}, ${profile.location}\n` +
    `Job: ${job.title} at ${job.company}, ${job.location}\n` +
    `Job Description: ${(job.description || '').slice(0, 3000)}\n` +
    `Candidate Profile: ${profile.resumeSummary} Skills: ${(profile.keySkills || []).join(', ')}\n` +
    'Format: Professional letter with date, recipient (use the company name), salutation, ' +
    '3-4 paragraphs, and a closing. The candidate name/contact header will be added separately, ' +
    'so start from the date. End with "Yours sincerely," followed by the candidate name.';

  const content = await callZai(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.6, maxTokens: 1500, thinking: false }
  );

  return content.trim();
}
