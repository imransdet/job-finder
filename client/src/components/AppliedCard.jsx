import { useState } from 'react';
import { platformColor } from '../utils/scoreHelper.js';
import { useUpdateApplied } from '../hooks/useApplied.js';
import { useToast } from './Toast.jsx';

const OUTCOMES = ['Pending', 'Interview', 'Rejected', 'Offer', 'Ghosted'];

export default function AppliedCard({ entry }) {
  const toast = useToast();
  const updateMut = useUpdateApplied();
  const [outcome, setOutcome] = useState(entry.outcome || 'Pending');
  const [notes, setNotes] = useState(entry.notes || '');

  const isRejected = outcome === 'Rejected';
  const dirty = outcome !== (entry.outcome || 'Pending') || notes !== (entry.notes || '');

  const save = () => {
    updateMut.mutate(
      { id: entry.id, payload: { outcome, notes } },
      {
        onSuccess: () => toast.success('Updated'),
        onError: (e) => toast.error(e.message),
      }
    );
  };

  const NoData = () => <span className="text-slate-400">No data</span>;
  const isLegacy = entry.editable === false;

  // Rejected entries: compact list-row style with red tint
  if (isRejected && !dirty) {
    return (
      <div className="card border-l-4 border-l-red-400 bg-red-50/60 p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Colored thumbnail indicator */}
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md bg-red-200 text-red-700 text-xs font-bold">
              R
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-slate-900 text-sm">{entry.title || <NoData />}</h3>
              <p className="truncate text-xs text-slate-600">{entry.company}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {entry.platform ? (
              <span className={`badge text-xs ${platformColor(entry.platform)}`}>{entry.platform}</span>
            ) : (
              <span className="badge bg-slate-100 text-slate-400 text-xs">{isLegacy ? 'Imported' : 'Other'}</span>
            )}
            <span className="badge bg-red-100 text-red-700 text-xs">Rejected</span>
            <span className="text-xs text-slate-400">{entry.dateApplied || ''}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`card p-4 ${isRejected ? 'border-l-4 border-l-red-400 bg-red-50/40' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{entry.title || <NoData />}</h3>
          <p className="text-sm text-slate-600">{entry.company}</p>
        </div>
        {entry.platform ? (
          <span className={`badge ${platformColor(entry.platform)}`}>{entry.platform}</span>
        ) : (
          <span className="badge bg-slate-100 text-slate-400">{isLegacy ? 'Imported' : 'Other'}</span>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-400">Applied: {entry.dateApplied || <NoData />}</p>

      {isLegacy ? (
        // Legacy/imported rows: only company + date are known.
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-xs font-medium text-slate-500">Outcome</p>
            {entry.outcome ? (
              <span className={`badge ${isRejected ? 'bg-red-100 text-red-700' : 'bg-rose-100 text-rose-700'}`}>
                {entry.outcome}
                {entry.assumed ? ' (assumed)' : ''}
              </span>
            ) : (
              <p className="text-sm"><NoData /></p>
            )}
          </div>
          <div className="sm:col-span-2">
            <p className="mb-1 text-xs font-medium text-slate-500">Notes</p>
            <p className="text-sm"><NoData /></p>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Outcome</label>
              <select className="input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                {OUTCOMES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
            {/* Hide notes field when outcome is Rejected */}
            {!isRejected && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">Notes</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            )}
          </div>

          <div className="mt-3 flex justify-end">
            <button className="btn-primary" onClick={save} disabled={!dirty || updateMut.isPending}>
              {updateMut.isPending ? 'Saving…' : 'Update'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}