const LOCATION_OPTIONS = ['All', 'Germany', 'Remote', 'Hybrid', 'Berlin', 'Hamburg', 'Munich', 'Frankfurt', 'Other'];
const DATE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: '3', label: 'Last 3 days' },
  { value: '7', label: 'Last 7 days' },
];
const STATUS_OPTIONS = ['All', 'New', 'Applied', 'Ignored'];
const PLATFORM_OPTIONS = ['All', 'LinkedIn', 'Xing', 'StepStone', 'Arbeitnow', 'Other'];

export const DEFAULT_FILTERS = {
  search: '',
  location: 'All',
  minScore: 1,
  date: 'all',
  status: 'All',
  platform: 'All',
};

export default function FilterBar({ filters, onChange, showPlatform = false }) {
  const set = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <div className="card mb-4 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-500">Search</label>
        <input
          className="input"
          placeholder="Title, company, or description…"
          value={filters.search}
          onChange={(e) => set('search', e.target.value)}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Location</label>
        <select className="input" value={filters.location} onChange={(e) => set('location', e.target.value)}>
          {LOCATION_OPTIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">
          Min Score: <span className="font-semibold text-slate-700">{filters.minScore}</span>
        </label>
        <input
          type="range"
          min="1"
          max="10"
          className="w-full accent-brand-600"
          value={filters.minScore}
          onChange={(e) => set('minScore', Number(e.target.value))}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Date</label>
        <select className="input" value={filters.date} onChange={(e) => set('date', e.target.value)}>
          {DATE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
        <select className="input" value={filters.status} onChange={(e) => set('status', e.target.value)}>
          {STATUS_OPTIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </div>

      {showPlatform && (
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Platform</label>
          <select className="input" value={filters.platform} onChange={(e) => set('platform', e.target.value)}>
            {PLATFORM_OPTIONS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-end">
        <button className="btn-secondary w-full" onClick={() => onChange({ ...DEFAULT_FILTERS })}>
          Reset Filters
        </button>
      </div>
    </div>
  );
}

// Pure filtering used by list pages.
export function applyFilters(jobs, filters) {
  const now = new Date();
  return jobs.filter((job) => {
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hay = `${job.title} ${job.company} ${job.description} ${job.location}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.location && filters.location !== 'All') {
      const loc = `${job.location} ${job.description}`.toLowerCase();
      if (!loc.includes(filters.location.toLowerCase())) return false;
    }
    if (filters.minScore > 1 && (job.score == null || job.score < filters.minScore)) return false;
    if (filters.status && filters.status !== 'All') {
      if ((job.status || 'New') !== filters.status) return false;
    }
    if (filters.platform && filters.platform !== 'All') {
      if ((job.platform || '').toLowerCase() !== filters.platform.toLowerCase()) return false;
    }
    if (filters.date && filters.date !== 'all' && job.dateFound) {
      const found = new Date(job.dateFound);
      if (!isNaN(found)) {
        const days = (now - found) / (1000 * 60 * 60 * 24);
        if (filters.date === 'today' && days >= 1) return false;
        if (filters.date === '3' && days > 3) return false;
        if (filters.date === '7' && days > 7) return false;
      }
    }
    return true;
  });
}
