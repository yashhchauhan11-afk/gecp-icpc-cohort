import { useCallback, useEffect, useState } from 'react';
import { fetchCohortData, type DataPayload } from './data';

interface CohortDataState {
  data: DataPayload | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

export function useCohortData(enabled = true): CohortDataState {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: DataPayload | null;
    loading: boolean;
    error: string | null;
  }>({
    data: null,
    loading: enabled,
    error: null,
  });

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    let active = true;
    fetchCohortData()
      .then((payload) => {
        if (active) {
          setState({ data: payload, loading: false, error: null });
        }
      })
      .catch(() => {
        if (active) {
          setState({
            data: null,
            loading: false,
            error: 'Could not load the scoreboard. Try again in a minute.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [attempt, enabled]);

  return { ...state, retry };
}
