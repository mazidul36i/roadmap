import { useCallback, useState } from "react";

/**
 * Per-device UI preference (sidebar collapsed, last tab…). Never use it for
 * data that must sync; that belongs in AppState. Pass sessionStorage for
 * state that should last only for this tab, like list filters.
 */
export function useLocalStorage<T>(key: string, initial: T, storage: Storage = localStorage): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = storage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue(prev => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          storage.setItem(key, JSON.stringify(resolved));
        } catch {
          /* ignore quota / privacy mode */
        }
        return resolved;
      });
    },
    [key, storage],
  );

  return [value, set];
}
