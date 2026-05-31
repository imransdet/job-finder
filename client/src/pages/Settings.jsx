import { useState, useEffect } from 'react';
import { useProfile, useUpdateProfile } from '../hooks/useProfile.js';
import { Spinner, ErrorState, Notice } from '../components/States.jsx';
import { useToast } from '../components/Toast.jsx';

const TEXT_FIELDS = [
  { key: 'name', label: 'Full Name' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
  { key: 'linkedin', label: 'LinkedIn URL' },
  { key: 'location', label: 'Location' },
  { key: 'noticePeriod', label: 'Notice Period' },
];

const LIST_FIELDS = [
  { key: 'targetRoles', label: 'Target Roles (comma separated)' },
  { key: 'targetLocations', label: 'Target Locations (comma separated)' },
  { key: 'keySkills', label: 'Key Skills (comma separated)' },
  { key: 'certifications', label: 'Certifications (comma separated)' },
  { key: 'languages', label: 'Languages (comma separated)' },
  { key: 'avoid', label: 'Avoid (comma separated — used for filtering)' },
];

function toInput(value) {
  return Array.isArray(value) ? value.join(', ') : value ?? '';
}

export default function Settings() {
  const toast = useToast();
  const { data: profile, isLoading, isError, error, refetch } = useProfile();
  const updateMut = useUpdateProfile();
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (profile && !form) {
      const init = {};
      [...TEXT_FIELDS, ...LIST_FIELDS].forEach((f) => {
        init[f.key] = toInput(profile[f.key]);
      });
      init.resumeSummary = profile.resumeSummary || '';
      setForm(init);
    }
  }, [profile, form]);

  if (isLoading || !form) return <Spinner label="Loading profile…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = () => {
    const payload = { ...form };
    LIST_FIELDS.forEach((f) => {
      payload[f.key] = String(form[f.key] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    });
    updateMut.mutate(payload, {
      onSuccess: () => toast.success('Profile saved'),
      onError: (e) => toast.error(e.message),
    });
  };

  return (
    <div className="max-w-3xl">
      <h2 className="mb-1 text-xl font-bold">Candidate Profile</h2>
      <p className="mb-4 text-sm text-slate-500">Used for AI scoring and cover letter generation.</p>

      {profile?.__source === 'default' && (
        <Notice>
          Showing built-in defaults — the "My Profile" sheet appears empty. Saving will write these values back to it.
        </Notice>
      )}

      <div className="card space-y-4 p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map((f) => (
            <div key={f.key}>
              <label className="mb-1 block text-xs font-medium text-slate-500">{f.label}</label>
              <input className="input" value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} />
            </div>
          ))}
        </div>

        {LIST_FIELDS.map((f) => (
          <div key={f.key}>
            <label className="mb-1 block text-xs font-medium text-slate-500">{f.label}</label>
            <input className="input" value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} />
          </div>
        ))}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Resume Summary</label>
          <textarea
            className="input min-h-[120px]"
            value={form.resumeSummary}
            onChange={(e) => set('resumeSummary', e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <button className="btn-primary" onClick={save} disabled={updateMut.isPending}>
            {updateMut.isPending ? 'Saving…' : 'Save Profile'}
          </button>
        </div>
      </div>
    </div>
  );
}
