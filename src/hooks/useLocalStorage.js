import { useState, useEffect, useRef } from 'react';

const PREFIX = 'matchquant.v1.';

export function readStorage(key, fallback) {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* quota or privacy mode: ignore */ }
}

/** useState that persists to localStorage. Initialiser may be a function. */
export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    const stored = readStorage(key, undefined);
    if (stored !== undefined) return stored;
    return typeof initial === 'function' ? initial() : initial;
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; }
    writeStorage(key, value);
  }, [key, value]);
  return [value, setValue];
}
