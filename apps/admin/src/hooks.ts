import { useCallback, useEffect, useState } from 'react';
import { errorText, request, type Answer } from './api';

interface Loaded<T> {
  data: T | null;
  error: string | null;
  reload: () => void;
}

interface AnswerState<T> {
  answer: Answer<T> | null;
  error: string | null;
}

export function useLoad<T>(path: string): Loaded<T> {
  const { answer, error, reload } = useRequest<T>(path);
  return { data: answer?.data ?? null, error, reload };
}

/** Loads when the path changes and on demand. Old content stays visible while it loads and when loading fails. */
function useRequest<T>(path: string) {
  const [state, setState] = useState<AnswerState<T>>({ answer: null, error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let current = true;
    request<T>('GET', path).then(
      (answer) => current && setState({ answer, error: null }),
      (error: unknown) => current && setState((s) => ({ ...s, error: errorText(error) })),
    );
    return () => {
      current = false;
    };
  }, [path, round]);
  return { ...state, reload: useCallback(() => setRound((r) => r + 1), []) };
}

/** Lists that can be long: 50 entries at a time. */
export function usePages<T>(path: string): Loaded<T[]> & { more: (() => void) | null } {
  const first = useRequest<T[]>(path);
  const [rest, setRest] = useState<{ after: Answer<T[]> | null; items: T[]; cursor: string | null }>({
    after: null,
    items: [],
    cursor: null,
  });
  const [error, setError] = useState<string | null>(null);
  // Pages loaded after an older first page are dropped when the list is loaded again.
  const continued = rest.after !== null && rest.after === first.answer;
  const cursor = continued ? rest.cursor : first.answer?.meta?.nextCursor;
  const items = first.answer && [...first.answer.data, ...(continued ? rest.items : [])];

  const more = () => {
    request<T[]>('GET', `${path}?cursor=${cursor}`).then(
      ({ data, meta }) => {
        setRest({
          after: first.answer,
          items: [...(continued ? rest.items : []), ...data],
          cursor: meta?.nextCursor ?? null,
        });
        setError(null);
      },
      (e: unknown) => setError(errorText(e)),
    );
  };
  return { data: items, error: first.error ?? error, reload: first.reload, more: cursor ? more : null };
}

/** Runs one change at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}
