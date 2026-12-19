import { useEffect, useState } from 'react';
import { fetchCohortData, type DataPayload } from './data';

interface CohortDataState {
  data: DataPayload | null;
  loading: boolean;
  error: string | null;
}

export function useCohortData(): CohortDataState {
  const [state, setState] = useState<CohortDataState>({
    data: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;
    fetchCohortData()
      .then((payload) => {
        if (active) {
          setState({ data: payload, loading: false, error: null });
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message =
            err instanceof Error
              ? err.message
              : 'Could not load cohort data. Refresh the page to try again.';
          setState({ data: null, loading: false, error: message });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return state;
}
