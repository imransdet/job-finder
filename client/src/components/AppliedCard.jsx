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

  return (
    <div className="card p-4">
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
              <span className="badge bg-rose-100 text-rose-700">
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
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-500">Notes</label>
              <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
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
