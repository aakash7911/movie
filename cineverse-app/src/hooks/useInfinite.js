import { useCallback, useEffect, useRef, useState } from 'react';

const EMPTY = { items: [], page: 0, totalPages: 1, error: null, loading: true };

export function useInfinite(fetchPage, key) {
  const [state, setState] = useState(EMPTY);
  const request = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async (page) => {
    const id = request.current;
    busy.current = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetchPage(page);
      if (id !== request.current) return;
      setState((s) => {
        const seen = new Set(s.items.map((m) => m.id));
        return {
          items: [...s.items, ...data.results.filter((m) => !seen.has(m.id))],
          page, totalPages: data.totalPages, error: null, loading: false,
        };
      });
    } catch (error) {
      if (id === request.current) setState((s) => ({ ...s, error, loading: false }));
    }
    if (id === request.current) busy.current = false;
  }, [key]);

  useEffect(() => {
    request.current += 1;
    setState(EMPTY);
    load(1);
  }, [load]);

  const hasMore = state.page < state.totalPages;
  const loadMore = useCallback(() => {
    if (!busy.current && hasMore) load(state.page + 1);
  }, [load, hasMore, state.page]);

  return { ...state, hasMore, loadMore, retry: () => load(state.page + 1) };
}
