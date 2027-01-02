import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { JobRow } from './sheets';

// Scoring providers, tried in order. Both are Anthropic-compatible (POST /v1/messages).
// A provider without an API key is left out.
interface Provider {
  name: string;
  baseUrl: string;
  apiKey?: string;
  models: string[];
  extraBody?: Record<string, unknown>;
}

const modelList = (value: string | undefined, defaults: string[]): string[] => {
  const models = (value ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  return models.length ? models : defaults;
};

const PROVIDERS: Provider[] = [
  {
    // GLM Coding Plan endpoint, NOT the pay-as-you-go /paas API. Newest model first.
    name: 'Z.AI',
    baseUrl: process.env.ZAI_BASE_URL || 'https://api.z.ai/api/anthropic',
    apiKey: process.env.ZAI_API_KEY,
    models: modelList(process.env.ZAI_MODELS, ['glm-5.4', 'glm-5.3', 'glm-5.2']),
    extraBody: { thinking: { type: 'disabled' } },
  },
  {
    // The Pass allowance is SHARED by all paid models, so once it is spent they all
    // fail together until the weekly reset. The ":free" models have a separate
    // allowance but are left out on purpose: their prompts (which include profile.md)
    // may be read by staff and used for training by providers.
    name: 'Token Harbor',
    baseUrl: process.env.TOKENHARBOR_BASE_URL || 'https://tokenharbor.ai',
    apiKey: process.env.TOKENHARBOR_API_KEY,
    models: modelList(process.env.TOKENHARBOR_MODELS, [
      'gpt-6-luna',
      'claude-haiku-5.5',
      'deepseek-v4.1-flash-1214',
      'qwen4-35b-a3b',
      'subq-savant-1.5',
      'muse-ember-1.1',
      'glm-5.3-flash',
    ]),
  },
].filter((p) => p.apiKey);

const SCORE_TIMEOUT_MS = 15_000;

const __dirname = dirname(fileURLToPath(import.meta.url));

/** The candidate profile, loaded once from profile.md. */
let cachedProfile: string | null = null;
export function loadProfile(): string {
  if (cachedProfile === null) {
    cachedProfile = readFileSync(resolve(__dirname, '../profile.md'), 'utf8');
  }
  return cachedProfile;
}

export interface MatchResult {
  score: number; // 0–100
  reason: string;
}

const SYSTEM_PROMPT =
  'You are a recruiter assistant. Given a candidate profile and a job posting, ' +
  'rate how well the job matches the candidate from 0 to 100, where 100 is a ' +
  'perfect fit. Consider role/skills overlap, seniority, location/work ' +
  'authorization, and the candidate\'s stated preferences. ' +
  'You MUST respond with ONLY a raw JSON object — no markdown, no code fences, no extra text. ' +
  'Format: {"score": <integer 0-100>, "reason": "<one or two sentences>"}';

function buildUserPrompt(profile: string, job: JobRow): string {
  return [
    '=== CANDIDATE PROFILE ===',
    profile.trim(),
    '',
    '=== JOB POSTING ===',
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    `Location: ${job.location}`,
    `Workplace: ${job.workplace}`,
    `Employment type: ${job.employmentType}`,
    `Salary: ${job.salary}`,
    `Description: ${(job.description || '').slice(0, 4000)}`,
    '',
    'Respond with the JSON object only.',
  ].join('\n');
}

function parseResult(content: string): MatchResult {
  // Strip markdown code fences if the model wraps the JSON despite instructions.
  const stripped = content.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
  const json = stripped.match(/\{[\s\S]*\}/)?.[0] ?? stripped;
  const obj = JSON.parse(json);
  const score = Math.max(0, Math.min(100, Math.round(Number(obj.score))));
  return { score: Number.isFinite(score) ? score : 0, reason: String(obj.reason ?? '').trim() };
}

type ContentBlock = { type: string; text?: string; thinking?: string };

/**
 * Extract the scoring text from an Anthropic-format response.
 * GLM-5 extended-thinking models sometimes emit only a "thinking" block with no
 * "text" block when max_tokens is tight. We prefer the text block; if absent,
 * we try to extract a JSON object from the thinking content as a fallback.
 */
function extractContent(data: unknown): string {
  const blocks = (data as { content?: ContentBlock[] })?.content;
  if (!Array.isArray(blocks)) return String((data as { content?: string })?.content ?? '');
  const textBlock = blocks.find((b) => b.type === 'text' && b.text);
  if (textBlock?.text) return textBlock.text;
  // Fallback: look for a JSON score object embedded inside the thinking block.
  const thinkingBlock = blocks.find((b) => b.type === 'thinking' && b.thinking);
  if (thinkingBlock?.thinking) {
    const match = thinkingBlock.thinking.match(/\{[^{}]*"score"[^{}]*\}/s);
    if (match) return match[0];
  }
  return '';
}

/** "provider/model" entries skipped for the rest of this run. */
const skipped = new Set<string>();
const failures = new Map<string, number>();
const MAX_CONSECUTIVE_FAILURES = 2;

class ApiError extends Error {
  constructor(provider: string, readonly status: number, body: string) {
    super(`${provider} ${status}: ${body.slice(0, 300)}`);
  }
}

async function scoreWith(provider: Provider, model: string, userPrompt: string): Promise<MatchResult> {
  const res = await fetch(`${provider.baseUrl}/v1/messages`, {
    method: 'POST',
    signal: AbortSignal.timeout(SCORE_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    // max_tokens must be large enough for thinking + response.
    body: JSON.stringify({
      model,
      max_tokens: 1500,
      temperature: 0,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt }],
      ...provider.extraBody,
    }),
  });
  if (!res.ok) throw new ApiError(provider.name, res.status, await res.text().catch(() => ''));
  const data = await res.json();
  const content = extractContent(data);
  if (!content) throw new Error(`Empty response: ${JSON.stringify(data).slice(0, 200)}`);
  return parseResult(content);
}

/**
 * Score a job against the candidate profile.
 * Tries every model of each provider in PROVIDERS until one answers. A model that is
 * out of allowance or unavailable (402/403/404) is skipped for the rest of the run, as
 * is one that fails twice in a row; a rejected key (401) skips that whole provider.
 * If none answers, returns score 0 so the run continues.
 */
export async function scoreJob(job: JobRow, profile = loadProfile()): Promise<MatchResult> {
  if (!PROVIDERS.length) throw new Error('Missing ZAI_API_KEY or TOKENHARBOR_API_KEY in environment/.env');

  const userPrompt = buildUserPrompt(profile, job);
  let lastError = 'every model has been skipped this run';
  for (const provider of PROVIDERS) {
    for (const model of provider.models) {
      const id = `${provider.name}/${model}`;
      if (skipped.has(id)) continue;
      try {
        const result = await scoreWith(provider, model, userPrompt);
        failures.delete(id);
        return result;
      } catch (err) {
        lastError = (err as Error).message ?? String(err);
        console.log(`    [${id} failed, trying next] ${lastError}`);
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 401) {
          provider.models.forEach((m) => skipped.add(`${provider.name}/${m}`));
          console.log(`    [${provider.name} rejected the key, skipped for the rest of this run]`);
          break;
        }
        const count = (failures.get(id) ?? 0) + 1;
        failures.set(id, count);
        if ([402, 403, 404].includes(status) || count >= MAX_CONSECUTIVE_FAILURES) {
          skipped.add(id);
          console.log(`    [${id} skipped for the rest of this run]`);
        }
      }
    }
  }
  return { score: 0, reason: `scoring failed: ${lastError}` };
}
