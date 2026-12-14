// src/cms/case-escalation/hooks/useCaseEscalation.ts
/**
 * The Case Escalation screen's state machine.
 *
 * Three kinds of state are kept apart on purpose (the save operation replaces the
 * whole group, so mixing them loses work):
 *
 *   SERVER  the group list and the selected group's stored rules. Owned by RTK
 *           Query; never written to directly.
 *   DRAFT   `levels` (what the admin is editing) plus `original` (what the server
 *           last confirmed). Dirty state is DERIVED by comparing their
 *           save-relevant content, never stored as a flag that can drift.
 *   UI      expansion, dialogs, pending actions. That lives in the screen
 *           component, not here.
 *
 * Two non-obvious behaviours, both deliberate:
 *
 *   - The draft is seeded ONCE per group. A background refetch that returns the
 *     same group therefore never overwrites what the admin is typing; only an
 *     explicit action (open another group, a successful save) seeds again.
 *   - After a successful save the draft is rebuilt from the SERVER's answer, not
 *     from what was submitted. Save replaces the group, so the confirmed response
 *     is the only truthful description of what is now stored.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useDeleteCaseEscalationRuleMutation,
  useGetCaseEscalationRulesByGroupIdQuery,
  useLazyGetCaseEscalationRulesQuery,
  useSaveCaseEscalationRuleMutation
} from "@/cms/store/api/caseEscalationApi";
import type {
  CaseEscalationGroup,
  CaseEscalationLevel,
  CaseEscalationRuleRecord,
  CaseEscalationScope
} from "@/cms/case-escalation/types/caseEscalation.types";
import {
  addCaseEscalationLevel,
  canAddCaseEscalationLevel,
  createInitialCaseEscalationLevels,
  removeCaseEscalationLevel,
  updateCaseEscalationLevel
} from "@/cms/case-escalation/utils/caseEscalationLevel";
import {
  groupCaseEscalationRules,
  hasCaseEscalationDraftChanges,
  mapCaseEscalationDraftToPayload,
  mapCaseEscalationResponse,
  mapCaseEscalationToDraft
} from "@/cms/case-escalation/utils/caseEscalationMapper";
import {
  validateCaseEscalationConfiguration,
  type CaseEscalationValidationResult
} from "@/cms/case-escalation/utils/caseEscalationValidator";
import { hasCaseEscalationEnvelopeFailure, readCaseEscalationFailureMessage } from "@/cms/case-escalation/utils/caseEscalationEnvelope";
import { readMutationError } from "@/core/utils/apiResponseStatus";

/**
 * How many rows the group list asks for.
 *
 * The list returns ONE ROW PER LEVEL, so one configuration of 10 levels is 10 rows.
 * `GetListCaseEscalationRule` PAGES (one row per CONFIGURATION, measured 2026-12-14),
 * so a single request answers at most one page of configurations and a scope with more
 * than a page of them would silently lose the rest. The list is therefore built by
 * walking pages until one comes back short - the sweep `useCustomerContacts` uses for
 * the same reason - and `totalRecords` counts configurations, not levels.
 *
 * The sizes below are the sweep's, not a display limit: hitting the page cap is
 * reported as `isListPartial` rather than presented as a complete list.
 */
export const GROUP_LIST_PAGE_SIZE = 100;

/** How far the sweep goes before it stops claiming to be complete. 10 x 100 rows. */
export const GROUP_LIST_MAX_PAGES = 10;

/**
 * Why a write was refused, so the screen can say the right thing.
 *
 *   "invalid"  the configuration failed validation and nothing was sent
 *   "request"  a request was made and did not succeed; `message` is the server's own
 *              wording when it gave one, else `""` and the screen uses its own
 *              sentence
 *
 * `message` is extracted here rather than handed on as a raw error object because
 * two different shapes can refuse a write - an RTK rejection and an HTTP 200 whose
 * envelope carries a non-zero status - and only one of them fits `readMutationError`.
 */
export type CaseEscalationWriteResult =
  | { ok: true }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "request"; message: string };

export interface UseCaseEscalationResult {
  /** Every group under the current scope, assembled from the swept pages. */
  groups: CaseEscalationGroup[];
  /** How many configurations the server reports for this scope (`totalRecords`). */
  groupTotal: number;
  isListLoading: boolean;
  isListError: boolean;
  /** The sweep hit its page cap: the list is bounded, not complete. */
  isListPartial: boolean;
  refetchList: () => void;

  /** The group currently open, or `null` when a brand-new Configuration is being drafted. */
  selectedGroupId: string | null;
  isDetailLoading: boolean;
  isDetailError: boolean;
  refetchDetail: () => void;

  levels: CaseEscalationLevel[];
  isDirty: boolean;
  canAddLevel: boolean;
  validation: CaseEscalationValidationResult;

  openGroup: (groupId: string) => void;
  startNewConfiguration: () => void;
  /**
   * Throw the draft away: re-read the open group from the server (or reset a new
   * configuration to its single initial rule). A plain `refetchDetail()` cannot do this
   * - the seed guard sees the group as already seeded and would leave the edits on
   * screen.
   */
  discardDraft: () => Promise<void>;
  updateLevel: (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  addLevel: () => void;
  removeLevel: (index: number) => void;

  saveConfiguration: () => Promise<CaseEscalationWriteResult>;
  deleteConfiguration: (groupId: string) => Promise<CaseEscalationWriteResult>;
  isSaving: boolean;
  isDeleting: boolean;
}

/**
 * @param scope the selected Case Type + Sub-Type, or `null` while the admin is
 *   still choosing. No list request is made without it: `GetListCaseEscalationRule`
 *   would answer every group in the organisation.
 */
export const useCaseEscalation = (
  scope: CaseEscalationScope | null
): UseCaseEscalationResult => {
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [levels, setLevels] = useState<CaseEscalationLevel[]>([]);
  const [original, setOriginal] = useState<CaseEscalationLevel[]>([]);

  // ---------------------------------------------------------------- server: list
  //
  // A LAZY query plus an explicit sweep, not a single hook call: the list is paginated
  // and returns one row per level, so "one request" can neither see every group nor be
  // sure a group arrived whole. The sweep result is the only list state the screen
  // reads, which also makes the post-save reload a plain `await` instead of a race
  // against an effect.
  const [triggerList] = useLazyGetCaseEscalationRulesQuery();
  const [groups, setGroups] = useState<CaseEscalationGroup[]>([]);
  const [isListLoading, setIsListLoading] = useState(false);
  const [isListError, setIsListError] = useState(false);
  const [isListPartial, setIsListPartial] = useState(false);
  /** How many configurations the server says the scope holds (`totalRecords`). */
  const [groupTotal, setGroupTotal] = useState(0);

  /**
   * The scope as two PRIMITIVES.
   *
   * `scope` is an object literal built by the caller on every render, so keying an
   * effect (or a `useCallback` that an effect depends on) on it re-fires on every
   * render. That is not theoretical: it made this hook sweep the list in an endless
   * loop until the tab died. Strings compare by value, so they are a safe dependency.
   */
  const scopeTypeId = scope?.typeId ?? "";
  const scopeSubTypeId = scope?.sTypeId ?? "";

  /** Guards a slow sweep from overwriting a newer one (scope changed while in flight). */
  const sweepIdRef = useRef(0);

  const loadGroups = useCallback(async (): Promise<CaseEscalationGroup[]> => {
    const requestId = sweepIdRef.current + 1;
    sweepIdRef.current = requestId;

    if (!scopeTypeId || !scopeSubTypeId) {
      setGroups([]);
      setIsListLoading(false);
      setIsListError(false);
      setIsListPartial(false);
      setGroupTotal(0);
      return [];
    }

    setIsListLoading(true);
    setIsListError(false);

    const rows: CaseEscalationRuleRecord[] = [];
    let start = 0;
    let partial = false;
    /** `totalRecords` counts CONFIGURATIONS, not rows: the list is one row per group. */
    let reportedTotal = 0;

    for (let page = 0; page < GROUP_LIST_MAX_PAGES; page += 1) {
      let response: unknown;
      try {
        response = await triggerList({
          typeId: scopeTypeId,
          sTypeId: scopeSubTypeId,
          start,
          length: GROUP_LIST_PAGE_SIZE
        }).unwrap();
      } catch {
        // A lost page means the list would be silently short, so the whole sweep
        // fails loudly instead of showing what it managed to collect.
        if (sweepIdRef.current === requestId) {
          setIsListLoading(false);
          setIsListError(true);
          setGroups([]);
        }
        return [];
      }

      const envelope = response as
        | { data?: unknown; status?: unknown; totalRecords?: unknown }
        | null;
      // A rejected read can arrive as HTTP 200 with a non-zero status (see
      // `caseEscalationEnvelope`); that is an error, not an empty list.
      if (hasCaseEscalationEnvelopeFailure(envelope)) {
        if (sweepIdRef.current === requestId) {
          setIsListLoading(false);
          setIsListError(true);
          setGroups([]);
        }
        return [];
      }

      const reported = Number(envelope?.totalRecords ?? 0);
      if (Number.isFinite(reported) && reported >= 0) {
        reportedTotal = reported;
      }

      const pageRows = mapCaseEscalationResponse(envelope?.data);
      rows.push(...pageRows);

      if (pageRows.length < GROUP_LIST_PAGE_SIZE) {
        break;
      }
      start += GROUP_LIST_PAGE_SIZE;

      if (page + 1 === GROUP_LIST_MAX_PAGES) {
        partial = true;
      }
    }

    const swept = groupCaseEscalationRules(rows);

    // A newer sweep already started: its result is the truth, drop this one.
    if (sweepIdRef.current !== requestId) {
      return swept;
    }

    setGroups(swept);
    setGroupTotal(reportedTotal > 0 ? reportedTotal : swept.length);
    setIsListLoading(false);
    setIsListPartial(partial);
    return swept;
  }, [scopeTypeId, scopeSubTypeId, triggerList]);

  // Load on mount and whenever the scope (the pair, not the object identity) changes.
  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  // -------------------------------------------------------------- server: detail
  // `currentData` (not `data`): an arg change must never hand back the PREVIOUS
  // group's rules. RTK Query keeps serving the last successful payload for the old
  // arg until the new one succeeds - and for a group whose read is empty that is
  // reported as a failure here, so the old payload would otherwise stay forever.
  const detailQuery = useGetCaseEscalationRulesByGroupIdQuery(selectedGroupId ?? "", {
    skip: !selectedGroupId
  });
  const detailData = detailQuery.currentData;

  // ------------------------------------------------------------------ draft seed
  const seededGroupIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedGroupId || !detailData) {
      return;
    }
    if (seededGroupIdRef.current === selectedGroupId) {
      // Already seeded for this group: a refetch must not overwrite the draft.
      return;
    }
    seededGroupIdRef.current = selectedGroupId;

    const seeded = mapCaseEscalationToDraft(mapCaseEscalationResponse(detailData.data));
    setLevels(seeded);
    setOriginal(seeded);
  }, [selectedGroupId, detailData]);

  // Switching scope invalidates the open group: it belongs to the previous pair.
  useEffect(() => {
    setSelectedGroupId(null);
    setLevels([]);
    setOriginal([]);
    seededGroupIdRef.current = null;
  }, [scopeTypeId, scopeSubTypeId]);

  // ---------------------------------------------------------------------- actions
  const openGroup = useCallback((groupId: string) => {
    // Opening a DIFFERENT group clears the draft first. Without this, the previous
    // group's rules stay on screen for the whole of the new group's detail read - so
    // the editor would show group A's levels under group B's identity, and a Save
    // pressed in that window would write them over B. Clearing also makes the form
    // show its loading state instead, and leaves Save disabled by `no_levels`.
    if (seededGroupIdRef.current !== groupId) {
      setLevels([]);
      setOriginal([]);
      seededGroupIdRef.current = null;
    }
    setSelectedGroupId(groupId);
  }, []);

  const startNewConfiguration = useCallback(() => {
    const initial = createInitialCaseEscalationLevels();
    setSelectedGroupId(null);
    setLevels(initial);
    // A brand-new draft starts clean: there is nothing stored to differ from.
    setOriginal(initial);
    seededGroupIdRef.current = null;
  }, []);

  const discardDraft = useCallback(async (): Promise<void> => {
    if (!selectedGroupId) {
      // Nothing stored to go back to: a fresh draft is the "original" state.
      startNewConfiguration();
      return;
    }

    // Clear the seed marker FIRST, or the guard would treat the group as already
    // seeded and the refetched rules would never reach the draft - which is exactly
    // how "discard changes" silently did nothing before this existed.
    seededGroupIdRef.current = null;
    const refreshed = await detailQuery.refetch();
    const seeded = mapCaseEscalationToDraft(mapCaseEscalationResponse(refreshed.data?.data));
    setLevels(seeded);
    setOriginal(seeded);
    seededGroupIdRef.current = selectedGroupId;
  }, [detailQuery, selectedGroupId, startNewConfiguration]);

  const updateLevel = useCallback(
    (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => {
      // Deliberately not renumbered: changing a type or an active flag must never
      // move a Level's number.
      setLevels(previous => updateCaseEscalationLevel(previous, index, patch));
    },
    []
  );

  const addLevel = useCallback(() => {
    setLevels(previous => addCaseEscalationLevel(previous));
  }, []);

  const removeLevel = useCallback((index: number) => {
    // Local draft removal only - never a delete request. Save replaces the group,
    // so the omitted level is what removes it on the server.
    setLevels(previous => removeCaseEscalationLevel(previous, index));
  }, []);

  // ------------------------------------------------------------------- mutations
  const [saveMutation, saveState] = useSaveCaseEscalationRuleMutation();
  const [deleteMutation, deleteState] = useDeleteCaseEscalationRuleMutation();

  const validation = useMemo(() => validateCaseEscalationConfiguration(levels), [levels]);

  const saveConfiguration = useCallback(async (): Promise<CaseEscalationWriteResult> => {
    if (!scopeTypeId || !scopeSubTypeId || !validation.isValid) {
      return { ok: false, reason: "invalid" };
    }

    const writeScope: CaseEscalationScope = { typeId: scopeTypeId, sTypeId: scopeSubTypeId };

    let response: unknown;
    try {
      response = await saveMutation(mapCaseEscalationDraftToPayload(writeScope, levels)).unwrap();
    } catch (error) {
      // The draft is intentionally untouched: a failed save must not cost the work.
      return { ok: false, reason: "request", message: readMutationError(error) };
    }

    // A budget/transport failure arrives as a rejection above; a BFF BUSINESS failure
    // can still arrive as HTTP 200 with a non-zero status that the shared classifier
    // calls "unknown" (an unauthenticated call answers `status: "401"`). Reporting
    // that as "saved" would be the worst possible lie, so it is checked here.
    if (hasCaseEscalationEnvelopeFailure(response)) {
      return {
        ok: false,
        reason: "request",
        message: readCaseEscalationFailureMessage(response)
      };
    }

    // Replace the draft with the SERVER's confirmed state. For an existing group
    // that is one refetch of the same group; for a new one the group id is only
    // known once the list refreshes, so the list is re-read and that group opened
    // (which seeds the draft from `GetCaseEscalationRuleById`).
    if (selectedGroupId) {
      const refreshed = await detailQuery.refetch();
      const seeded = mapCaseEscalationToDraft(mapCaseEscalationResponse(refreshed.data?.data));
      setLevels(seeded);
      setOriginal(seeded);
    } else {
      // The group id of a configuration that did not exist a moment ago is only
      // known from the list, so sweep it again and open whatever now describes this
      // scope (opening seeds the draft from the server, per `GetCaseEscalationRuleById`).
      const saved = (await loadGroups()).find(
        group => group.typeId === scopeTypeId && group.sTypeId === scopeSubTypeId
      );

      if (saved) {
        setSelectedGroupId(saved.groupId);
      } else {
        // The server accepted the write but the list does not describe it yet. Keep
        // the draft and treat it as confirmed rather than clearing the screen.
        setOriginal(levels);
      }
    }

    return { ok: true };
  }, [
    detailQuery,
    levels,
    loadGroups,
    saveMutation,
    scopeSubTypeId,
    scopeTypeId,
    selectedGroupId,
    validation.isValid
  ]);

  const deleteConfiguration = useCallback(
    async (groupId: string): Promise<CaseEscalationWriteResult> => {
      try {
        // Group-level delete by groupId. Never optimistic: the group leaves the
        // visible list only when the mutation resolves and the tag refetches.
        const response = await deleteMutation(groupId).unwrap();
        // Same guard as Save: an HTTP 200 carrying a non-zero status is not a delete.
        if (hasCaseEscalationEnvelopeFailure(response)) {
          return {
            ok: false,
            reason: "request",
            message: readCaseEscalationFailureMessage(response)
          };
        }
      } catch (error) {
        return { ok: false, reason: "request", message: readMutationError(error) };
      }

      if (groupId === selectedGroupId) {
        setSelectedGroupId(null);
        setLevels([]);
        setOriginal([]);
        seededGroupIdRef.current = null;
      }
      return { ok: true };
    },
    [deleteMutation, selectedGroupId]
  );

  return {
    groups,
    groupTotal,
    // A rejected read (e.g. an expired session answering HTTP 200 with status
    // "401") must show as an ERROR, not as "no configuration exists yet" - the
    // latter invites the admin to overwrite a configuration that is really there.
    // The sweep already folds the envelope check into `isListError`.
    isListLoading,
    isListError,
    isListPartial,
    refetchList: () => void loadGroups(),

    selectedGroupId,
    isDetailLoading: detailQuery.isLoading,
    isDetailError: detailQuery.isError || hasCaseEscalationEnvelopeFailure(detailData),
    refetchDetail: detailQuery.refetch,

    levels,
    isDirty: hasCaseEscalationDraftChanges(levels, original),
    canAddLevel: canAddCaseEscalationLevel(levels),
    validation,

    openGroup,
    startNewConfiguration,
    discardDraft,
    updateLevel,
    addLevel,
    removeLevel,

    saveConfiguration,
    deleteConfiguration,
    isSaving: saveState.isLoading,
    isDeleting: deleteState.isLoading
  };
};
