// Thin fetch wrapper around the backend API. Token (if any) is stored in localStorage.
const TOKEN_KEY = 'jt_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    // An expired/invalid token on an authenticated request → clear it and bounce to
    // login (a full reload lets App re-run its auth check and show the login screen).
    if (res.status === 401 && token) {
      clearToken();
      if (typeof window !== 'undefined') window.location.reload();
    }
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  login: (username, password) => request('/login', { method: 'POST', body: { username, password } }),

  getJobs: () => request('/jobs'),
  getTop5: () => request('/jobs/top5'),
  getJob: (id) => request(`/jobs/${encodeURIComponent(id)}`),
  applyJob: (id, payload) => request(`/jobs/${encodeURIComponent(id)}/apply`, { method: 'POST', body: payload }),
  ignoreJob: (id) => request(`/jobs/${encodeURIComponent(id)}/ignore`, { method: 'POST' }),

  getProfile: () => request('/profile'),
  updateProfile: (profile) => request('/profile', { method: 'PUT', body: profile }),

  getApplied: () => request('/applied'),
  addApplied: (payload) => request('/applied', { method: 'POST', body: payload }),
  updateApplied: (id, payload) => request(`/applied/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),

  getTopMatches: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', params.page);
    if (params.search) qs.set('search', params.search);
    if (params.location) qs.set('location', params.location);
    if (params.remote) qs.set('remote', 'true');
    if (params.source) qs.set('source', params.source);
    const query = qs.toString();
    return request(`/top-matches${query ? `?${query}` : ''}`);
  },
  applyTopMatch: (id, payload) => request(`/top-matches/${encodeURIComponent(id)}/apply`, { method: 'POST', body: payload }),

  getSchedules: () => request('/schedules'),
  runCollector: (id) => request(`/schedules/${encodeURIComponent(id)}/run`, { method: 'POST' }),

  generateCoverLetter: (payload) => request('/cover-letter', { method: 'POST', body: payload }),
  translate: (text) => request('/translate', { method: 'POST', body: { text } }),
};
