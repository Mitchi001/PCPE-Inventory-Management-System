import { useState } from 'react';

export default function useSavedReportField(key, initialValue) {
  const [value, setValue] = useState(() => {
    try { const stored = localStorage.getItem(`report-field:${key}`); return stored === null ? initialValue : JSON.parse(stored); }
    catch { return initialValue; }
  });
  const save = next => {
    setValue(current => {
      const result = typeof next === 'function' ? next(current) : next;
      try { localStorage.setItem(`report-field:${key}`, JSON.stringify(result)); } catch { /* Storage may be unavailable. */ }
      return result;
    });
  };
  return [value, save];
}
