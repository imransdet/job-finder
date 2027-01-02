import { useState, useCallback } from 'react';

const KEY = 'jt_archived_topmatches';

function read() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {
    return new Set();
  }
}

// Local archive of dismissed top-match jobs (the feed itself is read-only).
export function useArchive() {
  const [archived, setArchived] = useState(read);

  const persist = (set) => {
    localStorage.setItem(KEY, JSON.stringify([...set]));
    setArchived(new Set(set));
  };

  const archive = useCallback((id) => {
    const s = read();
    s.add(id);
    persist(s);
  }, []);

  const unarchive = useCallback((id) => {
    const s = read();
    s.delete(id);
    persist(s);
  }, []);

  const isArchived = useCallback((id) => archived.has(id), [archived]);

  return { archived, archive, unarchive, isArchived };
}
