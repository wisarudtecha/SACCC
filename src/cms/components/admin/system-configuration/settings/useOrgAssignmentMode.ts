// The runtime reader for "which assignment mode did this org choose for this case
// sub-type?" (Plan 2, decisions A1/A3).
//
// A PROJECTION over `useOrgConfigProperties`, not a hook with a request of its own: the
// backend stores every org setting in ONE document, RTK already caches it per orgId, and
// a second endpoint or tag would only create a second source of truth for the same
// bytes. `enabled` is forwarded so a surface that is mounted but closed (the
// assign-officer modal on every case page) does not fetch before anyone opens it.
//
// WHY `resolve` TAKES AN ID AND NOT A CASE: the caller has the case and knows which id
// it could resolve; this hook only answers for an id. An EMPTY id resolves to `null`
// and not to "not set" - "the org has not configured this" and "we do not know which
// sub-type this is" are different answers, and a notice drawn on the second one would
// be a guess (decision A3).
//
// Configuration only: nothing here routes or assigns a case. The engine is the backend's
// (see BDR-11) and `CaseSop.assignmentType/assignmentMode` is what the case reports as
// actually applied.
import { useCallback } from "react";
import type {
  AssignmentModeChoice,
  AssignmentModeEntry,
} from "@/core/types/organization";
import { getAssignmentChoiceForSubType } from "@/cms/utils/orgAssignmentMode";
import {
  useOrgConfigProperties,
  type OrgConfigLoadState,
} from "./useOrgConfigProperties";

export interface UseOrgAssignmentModeResult {
  /** The whole normalized array, for a caller that needs more than one sub-type. */
  entries: AssignmentModeEntry[];
  /** null = not configured for this sub-type, or no usable id was given. */
  resolve: (subTypeId: string) => AssignmentModeChoice | null;
  loadState: OrgConfigLoadState;
  /** First fetch of the real document only. Mock mode never loads. */
  isLoading: boolean;
  isMock: boolean;
}

export function useOrgAssignmentMode(
  options: {
    /** Whether the document may be fetched yet. Defaults to true. */
    enabled?: boolean;
  } = {}
): UseOrgAssignmentModeResult {
  const { loaded, loadState, isLoading, isMock } = useOrgConfigProperties({
    enabled: options.enabled ?? true,
  });

  const entries = loaded.assignmentMode;

  // Stable per document: the modal resolves on every render and must not rebuild the
  // callback (and restart anything downstream that depends on its identity).
  const resolve = useCallback(
    (subTypeId: string): AssignmentModeChoice | null =>
      subTypeId ? getAssignmentChoiceForSubType(entries, subTypeId) : null,
    [entries]
  );

  return { entries, resolve, loadState, isLoading, isMock };
}
