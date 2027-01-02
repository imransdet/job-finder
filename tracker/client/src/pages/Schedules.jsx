import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { ErrorState, Notice, Spinner } from '../components/States.jsx';
import { useToast } from '../components/Toast.jsx';

const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;

// Daily run time in the viewer's timezone.
function runTime(c) {
  if (c.macTime) return c.macTime;
  const d = new Date();
  d.setUTCHours(c.utcHour, 0, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function StatusBadge({ collector, starting }) {
  const run = collector.lastRun;
  let [text, style] = ['Unknown', 'bg-slate-100 text-slate-600'];
  if (starting) [text, style] = ['Starting…', 'bg-sky-100 text-sky-700'];
  else if (run?.running) [text, style] = ['Running', 'bg-sky-100 text-sky-700'];
  else if (run?.conclusion === 'success') [text, style] = ['Succeeded', 'bg-emerald-100 text-emerald-700'];
  else if (run?.conclusion === 'cancelled') [text, style] = ['Cancelled', 'bg-amber-100 text-amber-700'];
  else if (run) [text, style] = ['Failed', 'bg-rose-100 text-rose-700'];
  else if (collector.runsOn === 'mac') [text, style] = ['On your Mac', 'bg-slate-100 text-slate-600'];
  return <span className={`badge ${style}`}>{text}</span>;
}

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-800">{children}</dd>
    </div>
  );
}

// GitHub takes a few seconds to list a run it has just been asked to start.
const STARTING_MS = 60_000;

export default function Schedules() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [started, setStarted] = useState({}); // id -> { at, previous run url }

  const isStarting = (c) => {
    const s = started[c.id];
    return Boolean(s && Date.now() - s.at < STARTING_MS && (c.lastRun?.url ?? null) === s.previousUrl);
  };

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['schedules'],
    queryFn: api.getSchedules,
    staleTime: 0,
    refetchInterval: (query) => {
      const list = query.state.data?.collectors ?? [];
      if (list.some(isStarting)) return 5_000;
      return list.some((c) => c.lastRun?.running) ? 30_000 : false;
    },
  });

  // Re-render once the "Starting…" window has passed, even if nothing else changes.
  useEffect(() => {
    if (!Object.keys(started).length) return undefined;
    const t = setTimeout(() => setStarted({}), STARTING_MS);
    return () => clearTimeout(t);
  }, [started]);

  const run = useMutation({
    mutationFn: (c) => api.runCollector(c.id),
    onSuccess: (_, c) => {
      setStarted((s) => ({ ...s, [c.id]: { at: Date.now(), previousUrl: c.lastRun?.url ?? null } }));
      toast.success(`${c.label} is starting`);
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <Spinner label="Loading schedules…" />;
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Schedules</h1>
          <p className="text-sm text-slate-500">When each job collector runs, and how its last run went.</p>
        </div>
        <button className="btn-secondary shrink-0 whitespace-nowrap" onClick={() => refetch()} disabled={isFetching}>
          ↻ Refresh
        </button>
      </div>
      {!data.canRun && <Notice>Run now is off until a GitHub token is added in Netlify.</Notice>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.collectors.map((c) => {
          const starting = isStarting(c);
          const sending = run.isPending && run.variables?.id === c.id;
          return (
            <section key={c.id} className="card flex flex-col p-4" aria-label={c.label}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">{c.label}</h2>
                <StatusBadge collector={c} starting={starting} />
              </div>
              <dl className="mt-3 space-y-1.5 text-sm">
                <Row label="Runs daily at">{runTime(c)}{c.runsOn === 'mac' ? ' (Mac time)' : ''}</Row>
                {c.runsOn === 'github' && <Row label="Last run">{dateTime(c.lastRun?.startedAt) ?? 'Not known'}</Row>}
                <Row label="Jobs last saved">
                  {c.savedAt ? `${dateTime(c.savedAt)} (${c.savedCount})` : 'Not known'}
                </Row>
              </dl>
              {c.error && <p className="mt-2 text-sm text-rose-600">{c.error}</p>}
              <div className="mt-4 flex items-center gap-2">
                {c.runsOn === 'github' ? (
                  <>
                    <button
                      className="btn-primary !px-2.5 !py-1.5 !text-xs"
                      disabled={!data.canRun || starting || sending || c.lastRun?.running}
                      onClick={() => run.mutate(c)}
                    >
                      Run now
                    </button>
                    {c.lastRun?.url && (
                      <a className="btn-secondary !px-2.5 !py-1.5 !text-xs" href={c.lastRun.url} target="_blank" rel="noreferrer">
                        View log ↗
                      </a>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-500">Starts by itself when your Mac is on. It can’t be started from here.</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-slate-500">GitHub often starts scheduled runs a few hours late.</p>
    </div>
  );
}
