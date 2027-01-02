import { useState } from 'react';
import Modal from './Modal.jsx';
import { useAddApplied } from '../hooks/useApplied.js';
import { useToast } from './Toast.jsx';

const SOURCES = ['LinkedIn', 'Xing', 'Stepstone', 'Glassdoor', 'Company Website', 'Other'];

export default function AddAppliedModal({ open, onClose }) {
  const toast = useToast();
  const addMut = useAddApplied();

  const today = new Date().toISOString().slice(0, 10);

  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('LinkedIn');
  const [dateApplied, setDateApplied] = useState(today);

  const reset = () => {
    setCompany('');
    setTitle('');
    setPlatform('LinkedIn');
    setDateApplied(today);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!company.trim() || !title.trim()) return;

    addMut.mutate(
      { company: company.trim(), title: title.trim(), platform, dateApplied },
      {
        onSuccess: () => {
          toast.success('Application added!');
          handleClose();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const footer = (
    <div className="flex justify-end gap-3">
      <button className="btn" onClick={handleClose} type="button">
        Cancel
      </button>
      <button
        className="btn-primary"
        onClick={handleSubmit}
        disabled={!company.trim() || !title.trim() || addMut.isPending}
        type="button"
      >
        {addMut.isPending ? 'Adding…' : 'Add Application'}
      </button>
    </div>
  );

  return (
    <Modal open={open} onClose={handleClose} title="Add Application" footer={footer}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Company Name *</label>
          <input
            className="input"
            placeholder="e.g. Google"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Position Name *</label>
          <input
            className="input"
            placeholder="e.g. Senior QA Engineer"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Source</label>
          <select className="input" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Applied Date</label>
          <input
            type="date"
            className="input"
            value={dateApplied}
            onChange={(e) => setDateApplied(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}