import { config } from '../config.js';

// By id, not owner/name, so it keeps working when the repo is renamed.
const API = `https://api.github.com/repositories/${config.github.repoId}`;

async function github(path, { method = 'GET', body } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'job-tracker',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (config.github.token) headers.Authorization = `Bearer ${config.github.token}`;
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error(`[GitHub] ${method} ${path} ${res.status}: ${text.slice(0, 300)}`);
    const err = new Error(
      res.status === 401
        ? 'GitHub rejected the token. It may have expired.'
        : res.status === 403 || res.status === 404
          ? 'GitHub refused the request. Check the token can read and write Actions on this repo.'
          : `GitHub returned an error (${res.status}).`
    );
    // Never pass GitHub's 401 through: the client treats 401 as "log in again".
    err.status = 502;
    throw err;
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

/** Most recent run of a workflow file, or null if it has never run. */
export async function latestRun(workflow) {
  const data = await github(`/actions/workflows/${workflow}/runs?per_page=1`);
  const run = data?.workflow_runs?.[0];
  if (!run) return null;
  return {
    running: run.status !== 'completed',
    conclusion: run.conclusion,
    startedAt: run.run_started_at,
    finishedAt: run.status === 'completed' ? run.updated_at : null,
    url: run.html_url,
  };
}

export async function startWorkflow(workflow) {
  await github(`/actions/workflows/${workflow}/dispatches`, { method: 'POST', body: { ref: 'main' } });
}
