import { useState } from 'react';
import Modal from './Modal.jsx';
import { generateCoverLetterPDF } from '../utils/pdfGenerator.js';
import { useToast } from './Toast.jsx';

export default function CoverLetterModal({ open, onClose, job, letter, profile, loading, error, onRetry }) {
  const toast = useToast();
  const [edited, setEdited] = useState(null);
  const text = edited != null ? edited : letter || '';

  const handleDownload = () => {
    if (!profile) {
      toast.error('Profile not loaded — cannot build PDF');
      return;
    }
    try {
      const name = generateCoverLetterPDF({ profile, job, coverLetter: text });
      toast.success(`Downloaded ${name}`);
    } catch (e) {
      toast.error('PDF generation failed');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={`Cover Letter — ${job?.title || ''}${job?.company ? ` @ ${job.company}` : ''}`}
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
          <button className="btn-primary" onClick={handleDownload} disabled={loading || !text}>
            Download PDF
          </button>
        </div>
      }
    >
      {loading && (
        <div className="flex flex-col items-center justify-center py-12 text-slate-500">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
          <p className="mt-3 text-sm">Generating cover letter…</p>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p className="font-medium">Cover letter generation failed</p>
          <p className="mt-1">{error.message}</p>
          {onRetry && (
            <button className="btn-secondary mt-3" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}

      {!loading && !error && (
        <textarea
          className="input min-h-[420px] font-mono text-[13px] leading-relaxed"
          value={text}
          onChange={(e) => setEdited(e.target.value)}
        />
      )}
    </Modal>
  );
}
