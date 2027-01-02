import { useEffect, useRef, type DependencyList } from "react";

/**
 * Runs `save` shortly after `deps` stop changing. If the page is left while a
 * save is still waiting, it runs right away instead of being dropped.
 */
export function useDebouncedSave(save: (() => void) | null, deps: DependencyList, delay = 600) {
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    pending.current = save;
    if (!save) return;
    const t = setTimeout(() => {
      pending.current = null;
      save();
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => () => pending.current?.(), []);
}
