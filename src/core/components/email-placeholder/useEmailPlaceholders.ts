// src/core/components/email-placeholder/useEmailPlaceholders.ts
//
// The one read of the placeholder definitions. Everything that offers
// placeholders (the three escalation subjects now, the email body editor later)
// consumes the SAME source, so the definitions are fetched once and stay in RTK
// Query's cache rather than being re-requested per field.
//
// `data` (not `currentData`) is correct here: the query takes no argument, so
// there is exactly one cache entry and no "previous arg's payload" to leak into
// a different record — the stale-`data` trap only applies to arg-driven reads.
import { useMemo } from "react";
import { useGetEmailPlaceholdersQuery } from "@/core/store/api/emailPlaceholderApi";
import { toEmailPlaceholderList } from "@/core/utils/emailPlaceholder";
import type { EmailPlaceholder } from "@/core/types/emailPlaceholder";

/**
 * A placeholder collection plus its read state.
 *
 * Passed as one prop so a component can render the selector without knowing how
 * the data was fetched, and so all three escalation levels provably share one
 * fetch.
 */
export interface EmailPlaceholderSource {
  /** Placeholders in backend order; empty while loading or when the read failed. */
  placeholders: EmailPlaceholder[];
  /** First load only — a refetch after an error does not flip this back on. */
  isLoading: boolean;
  /** A conclusive backend/transport failure; `hybridBaseQuery` already rejected it. */
  isError: boolean;
  /** Re-runs the read. Stable identity (RTK's `refetch`), safe in a dependency list. */
  refetch: () => void;
}

export function useEmailPlaceholders(): EmailPlaceholderSource {
  const { data, isLoading, isError, refetch } = useGetEmailPlaceholdersQuery();

  // Memoised on the envelope: the selector groups and filters off this list, so a
  // fresh array on every render would redo that work for no reason.
  const placeholders = useMemo(() => toEmailPlaceholderList(data?.data), [data]);

  return { placeholders, isLoading, isError, refetch };
}
