import { useCallback, useRef, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY = 250;

export function useHistory<T>(initialPresent: T) {
  const [history, setHistory] = useState<HistoryState<T>>({
    past: [],
    present: initialPresent,
    future: [],
  });

  const presentRef = useRef(initialPresent);
  presentRef.current = history.present;

  const set = useCallback((updater: T | ((prev: T) => T), recordHistory = true) => {
    setHistory((curr) => {
      const nextPresent =
        typeof updater === 'function'
          ? (updater as (prev: T) => T)(curr.present)
          : updater;

      if (Object.is(nextPresent, curr.present)) {
        return curr;
      }

      if (!recordHistory) {
        return {
          ...curr,
          present: nextPresent,
        };
      }

      const nextPast =
        curr.past.length >= MAX_HISTORY
          ? [...curr.past.slice(curr.past.length - MAX_HISTORY + 1), curr.present]
          : [...curr.past, curr.present];

      return {
        past: nextPast,
        present: nextPresent,
        future: [],
      };
    });
  }, []);

  const reset = useCallback((newPresent: T) => {
    setHistory({
      past: [],
      present: newPresent,
      future: [],
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const nextPast = curr.past.slice(0, -1);
      return {
        past: nextPast,
        present: previous,
        future: [curr.present, ...curr.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      const nextFuture = curr.future.slice(1);
      return {
        past: [...curr.past, curr.present],
        present: next,
        future: nextFuture,
      };
    });
  }, []);

  return {
    state: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    set,
    reset,
    undo,
    redo,
  };
}
