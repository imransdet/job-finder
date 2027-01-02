import { useState, useEffect, useCallback } from 'react';
import Modal from './Modal.jsx';
import { isLikelyGerman } from '../utils/germanFilter.js';
import { formatPosted } from '../utils/scoreHelper.js';
import { useTranslate } from '../hooks/useTranslate.js';

function Field({ label, value, valueClass = 'text-slate-700' }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`text-sm ${valueClass}`}>{value}</dd>
    </div>
  );
}

// Render a plain-text JD with light structure: bold section headings (short lines ending
// in ":"), bullet lists, and spaced paragraphs.
function StructuredText({ text }) {
  const lines = String(text || '').split(/\n/);
  const blocks = [];
  let list = null;

  const flush = () => {
    if (list) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="my-1 ml-5 list-disc space-y-1 text-slate-700">
          {list.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      );
      list = null;
    }
  };

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) {
      flush();
      return;
    }
    if (/^[•\-*·]\s+/.test(line)) {
      (list ||= []).push(line.replace(/^[•\-*·]\s+/, ''));
      return;
    }
    flush();
    const isHeading = line.length <= 60 && /[:：]$/.test(line);
    if (isHeading) {
      blocks.push(
        <p key={`h-${i}`} className="mt-3 font-semibold text-slate-900">
          {line}
        </p>
      );
    } else {
      blocks.push(
        <p key={`p-${i}`} className="text-slate-700">
          {line}
        </p>
      );
    }
  });
  flush();

  return <div className="space-y-2 text-sm leading-relaxed">{blocks}</div>;
}

export default function JobDescriptionModal({ open, onClose, job }) {
  const description = job?.description || '';
  const german = isLikelyGerman(description);
  const translateMut = useTranslate();

  const [view, setView] = useState('original'); // 'original' | 'english'
  const [translated, setTranslated] = useState(null);

  const runTranslate = useCallback(() => {
    if (translated || translateMut.isPending) return;
    translateMut.mutate(description, { onSuccess: (data) => setTranslated(data.translated) });
  }, [description, translated, translateMut]);

  // On open: reset, and if the JD looks German, default to the English view + translate.
  useEffect(() => {
    if (!open) return;
    setTranslated(null);
    translateMut.reset();
    if (german) {
      setView('english');
      translateMut.mutate(description, { onSuccess: (data) => setTranslated(data.translated) });
    } else {
      setView('original');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job?.id]);

  const showEnglish = (v) => {
    setView(v);
    if (v === 'english') runTranslate();
  };

  const body =
    view === 'english'
      ? translateMut.isPending && !translated
        ? null
        : translated || description
      : description;

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={`${job?.title || 'Job Description'}${job?.company ? ` — ${job.company}` : ''}`}
    >
      {/* Structured details header */}
      <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
        <Field label="Company" value={job?.company} valueClass="font-semibold text-slate-800" />
        <Field label="Location" value={job?.location} valueClass="font-medium text-brand-600" />
        <Field label="Workplace" value={job?.workplace} />
        <Field label="Job Type" value={job?.employmentType} />
        <Field label="Salary" value={job?.salary} valueClass="font-medium text-emerald-700" />
        <Field label="Posted" value={formatPosted(job?.posted)?.abs} />
      </dl>

      <div className="mb-3 flex items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-sm">
          <button
            className={`px-3 py-1.5 ${view === 'english' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
            onClick={() => showEnglish('english')}
          >
            English {german ? '(Translated)' : ''}
          </button>
          <button
            className={`px-3 py-1.5 ${view === 'original' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
            onClick={() => setView('original')}
          >
            Original {german ? '(German)' : ''}
          </button>
        </div>
        {view === 'english' && translated && (
          <span className="text-xs text-slate-400">Translated by AI — may not be perfect</span>
        )}
      </div>

      {view === 'english' && translateMut.isPending && !translated && (
        <div className="flex flex-col items-center justify-center py-12 text-slate-500">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
          <p className="mt-3 text-sm">Translating to English…</p>
        </div>
      )}

      {view === 'english' && translateMut.isError && !translated && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>Translation failed: {translateMut.error?.message}</p>
          <button className="btn-secondary mt-3" onClick={runTranslate}>
            Retry
          </button>
          <p className="mt-3 text-slate-500">Showing the original below instead:</p>
          <p className="mt-2 whitespace-pre-wrap text-slate-700">{description}</p>
        </div>
      )}

      {body != null && <StructuredText text={body} />}
    </Modal>
  );
}
