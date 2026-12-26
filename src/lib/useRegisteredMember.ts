import { useEffect } from 'react';
import type { DataPayload, MemberRecord } from './data';
import { clearRememberedHandle, useRememberedHandle } from './onboarding';
import { useCohortData } from './useCohortData';

export interface CohortDataSnapshot {
  data: DataPayload | null;
  loading: boolean;
  error: string | null;
}

export interface RegisteredMemberState {
  loading: boolean;
  isPendingCheck: boolean;
  isRegisteredHere: boolean;
  member: MemberRecord | null;
  forget: () => void;
}

/**
 * Resolve whether the current browser holds a valid, unexpired remembered handle
 * that belongs to a verified member in a successfully loaded data.json.
 * Optionally accepts an existing cohort data snapshot to avoid duplicate fetches.
 */
export function useRegisteredMember(cohortSnapshot?: CohortDataSnapshot): RegisteredMemberState {
  // Ignore same-tab set events so /join and /start keep StatusCheck & welcome dialog mounted cleanly.
  const [rememberedHandle, forget] = useRememberedHandle(false);
  const fetched = useCohortData(!cohortSnapshot);
  const { data, loading, error } = cohortSnapshot ?? fetched;

  const hasLoadedMembers = Boolean(!loading && !error && data && data.members.length > 0);
  const member =
    hasLoadedMembers && rememberedHandle
      ? data!.members.find(
          (m) => m.verified === true && m.handle.toLowerCase() === rememberedHandle,
        ) ?? null
      : null;

  useEffect(() => {
    if (!loading && !error && data && data.members.length > 0 && rememberedHandle && !member) {
      clearRememberedHandle();
    }
  }, [loading, error, data, rememberedHandle, member]);

  return {
    loading,
    isPendingCheck: Boolean(rememberedHandle && loading),
    isRegisteredHere: Boolean(hasLoadedMembers && member),
    member,
    forget,
  };
}
