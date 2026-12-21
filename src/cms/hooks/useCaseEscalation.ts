// src/cms/case-escalation/hooks/useCaseEscalation.ts
/**
 * The Case Escalation screen's state machine.
 *
 * Three kinds of state are kept apart on purpose (the save operation replaces the
 * whole group, so mixing them loses work):
 *
 *   SERVER  every configuration in the organisation, read in page-sized chunks. Owned
 *           by RTK Query; never written to directly.
 *   DRAFT   `levels` (what the admin is editing), `original` (what the server last
 *           confirmed) and `draftScope` (the Type/Sub-Type pair the draft belongs to).
 *           Dirty state is DERIVED by comparing save-relevant content, never stored as
 *           a flag that can drift.
 *   UI      expansion, dialogs, pending actions. That lives in the components.
 *
 * TWO THINGS THIS HOOK NO LONGER DOES, and why:
 *
 *   - It does not require a scope to read the list. `GetListCaseEscalationRule` does
 *     not require `typeId`/`sTypeId` (both are nullable in
 *     `CaseEscalationRuleListInput`), so the screen lists EVERY configuration and the
 *     filters narrow it afterwards - CLIENT-SIDE, over the groups already fetched, so
 *     changing a filter never re-runs the sweep.
 *   - It does not receive the scope from outside. The pair belongs to the DRAFT, so the
 *     Create dialog can pick it and the Edit dialog can show the pair it is bound to.
 *     `SaveCaseEscalationRule` identifies the group by that pair.
 *
 * Non-obvious behaviours, all deliberate:
 *
 *   - The draft is seeded ONCE per group. A background refetch that returns the same
 *     group never overwrites what the admin is typing; only an explicit action (open
 *     another group, a successful save, `discardDraft`) seeds again.
 *   - After a successful save the draft is rebuilt from the SERVER's answer, not from
 *     what was submitted.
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
} from "@/cms/types/caseEscalation";
import {
  addCaseEscalationLevel,
  canAddCaseEscalationLevel,
  createInitialCaseEscalationLevels,
  removeCaseEscalationLevel,
  updateCaseEscalationLevel
} from "@/cms/utils/caseEscalationLevel";
import {
  groupCaseEscalationRules,
  hasCaseEscalationDraftChanges,
  mapCaseEscalationDraftToPayload,
  mapCaseEscalationResponse,
  mapCaseEscalationToDraft
} from "@/cms/utils/caseEscalationMapper";
import {
  isCaseEscalationScopeComplete,
  matchesCaseEscalationScope,
  type CaseEscalationScopeSelection
} from "@/cms/utils/caseEscalationScope";
import {
  validateCaseEscalationConfiguration,
  type CaseEscalationValidationResult
} from "@/cms/utils/caseEscalationValidator";
import {
  hasCaseEscalationEnvelopeFailure,
  readCaseEscalationFailureMessage
} from "@/cms/utils/caseEscalationEnvelope";
import { readMutationError } from "@/core/utils/apiResponseStatus";

/**
 * How many rows one list request asks for.
 *
 * `GetListCaseEscalationRule` pages, and it returns ONE ROW PER CONFIGURATION (measured
 * 2026-12-14), so one request answers at most one page of configurations. The list is
 * built by walking pages until one comes back short - the sweep `useCustomerContacts`
 * uses for the same reason - and `totalRecords` counts configurations.
 */
export const GROUP_LIST_PAGE_SIZE = 100;

/** How far the sweep goes before it stops claiming to be complete. 10 x 100 rows. */
export const GROUP_LIST_MAX_PAGES = 10;

/**
 * Why a write was refused, so the screen can say the right thing.
 *
 *   "invalid"  the draft failed validation (or has no complete pair) and nothing was sent
 *   "request"  a request was made and did not succeed; `message` is the server's own
 *              wording when it gave one, else `""` and the screen uses its own sentence
 */
export type CaseEscalationWriteResult =
  | { ok: true }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "request"; message: string };

export interface UseCaseEscalationResult {
  /** Every configuration matching the current filters. */
  groups: CaseEscalationGroup[];
  /**
   * Configurations the server reports for the ORGANISATION (`totalRecords`), not for the
   * filtered view: the filters are applied here, so they cannot change this number.
   */
  groupTotal: number;
  isListLoading: boolean;
  isListError: boolean;
  /** The sweep hit its page cap: the list is bounded, not complete. */
  isListPartial: boolean;
  refetchList: () => void;

  /** The pair the draft belongs to; `null` until the Create dialog picks one. */
  draftScope: CaseEscalationScope | null;
  /** Set by the Create dialog's pickers. Ignored by an Edit-bound draft. */
  setDraftScope: (selection: CaseEscalationScopeSelection) => void;

  /** The group being edited, or `null` for a new Configuration. */
  selectedGroupId: string | null;
  isDetailLoading: boolean;
  isDetailError: boolean;
  refetchDetail: () => void;

  levels: CaseEscalationLevel[];
  isDirty: boolean;
  canAddLevel: boolean;
  validation: CaseEscalationValidationResult;

  /** Load one stored configuration into the draft, bound to its own pair. */
  openGroup: (group: Pick<CaseEscalationGroup, "groupId" | "typeId" | "sTypeId">) => void;
  startNewConfiguration: (scope?: CaseEscalationScopeSelection | null) => void;
  /** Throw the draft away: re-read the open group, or reset a new configuration. */
  discardDraft: () => Promise<void>;
  updateLevel: (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  addLevel: () => void;
  removeLevel: (index: number) => void;

  saveConfiguration: () => Promise<CaseEscalationWriteResult>;
  deleteConfiguration: (groupId: string) => Promise<CaseEscalationWriteResult>;
  isSaving: boolean;
  isDeleting: boolean;
}

export interface UseCaseEscalationOptions {
  /**
   * Optional filters. Either half may be empty, and an empty half means "every one" -
   * which is what lets the screen open on the full list.
   */
  filters: CaseEscalationScopeSelection;
}

export const useCaseEscalation = ({
  filters
}: UseCaseEscalationOptions): UseCaseEscalationResult => {
  // ------------------------------------------------------------------ draft state
  const [draftScope, setDraftScopeState] = useState<CaseEscalationScope | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [levels, setLevels] = useState<CaseEscalationLevel[]>([]);
  const [original, setOriginal] = useState<CaseEscalationLevel[]>([]);

  // ------------------------------------------------------------------ list state
  const [triggerList] = useLazyGetCaseEscalationRulesQuery();
  const [allGroups, setAllGroups] = useState<CaseEscalationGroup[]>([]);
  const [isListLoading, setIsListLoading] = useState(false);
  const [isListError, setIsListError] = useState(false);
  const [isListPartial, setIsListPartial] = useState(false);
  const [groupTotal, setGroupTotal] = useState(0);

  /** Guards a slow sweep from overwriting a newer one. */
  const sweepIdRef = useRef(0);

  const loadGroups = useCallback(async (): Promise<CaseEscalationGroup[]> => {
    const requestId = sweepIdRef.current + 1;
    sweepIdRef.current = requestId;

    setIsListLoading(true);
    setIsListError(false);

    const rows: CaseEscalationRuleRecord[] = [];
    let start = 0;
    let partial = false;
    /** `totalRecords` counts CONFIGURATIONS, not rows: the list is one row per group. */
    let reportedTotal = 0;

    // No `typeId` / `sTypeId`: the organisation's whole list, filtered in the view.
    for (let page = 0; page < GROUP_LIST_MAX_PAGES; page += 1) {
      let response: unknown;
      try {
        response = await triggerList({
          start,
          length: GROUP_LIST_PAGE_SIZE
        }).unwrap();
      } catch {
        // A lost page means the list would be silently short, so the whole sweep fails
        // loudly instead of showing what it managed to collect.
        if (sweepIdRef.current === requestId) {
          setIsListLoading(false);
          setIsListError(true);
          setAllGroups([]);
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
          setAllGroups([]);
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

    setAllGroups(swept);
    setGroupTotal(reportedTotal > 0 ? reportedTotal : swept.length);
    setIsListLoading(false);
    setIsListPartial(partial);
    return swept;
  }, [triggerList]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  // The filter is applied here, on the PRIMITIVES, so a fresh selection object does not
  // re-derive anything (see the "object literal is not a dependency" lesson).
  const filterTypeId = filters.typeId;
  const filterSubTypeId = filters.sTypeId;
  const groups = useMemo(
    () =>
      allGroups.filter(group =>
        matchesCaseEscalationScope(group, {
          typeId: filterTypeId,
          sTypeId: filterSubTypeId
        })
      ),
    [allGroups, filterTypeId, filterSubTypeId]
  );

  // -------------------------------------------------------------- server: detail
  // `currentData` (not `data`): an arg change must never hand back the PREVIOUS group's
  // rules. RTK Query keeps serving the last successful payload for the old arg.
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

  // ---------------------------------------------------------------------- actions
  const setDraftScope = useCallback((selection: CaseEscalationScopeSelection) => {
    // An Edit-bound draft has its pair fixed: changing it would aim the next Save at a
    // different group. The dialog disables the pickers in that case, and this guard is
    // the second line of defence.
    if (selectedGroupId) {
      return;
    }
    setDraftScopeState(
      selection.typeId || selection.sTypeId
        ? { typeId: selection.typeId, sTypeId: selection.sTypeId }
        : null
    );
  }, [selectedGroupId]);

  const openGroup = useCallback(
    (group: Pick<CaseEscalationGroup, "groupId" | "typeId" | "sTypeId">) => {
      // Opening a DIFFERENT group clears the draft first. Without this, the previous
      // group's rules stay on screen for the whole of the new group's detail read - so
      // the editor would show group A's levels under group B's identity, and a Save
      // pressed in that window would write them over B.
      if (seededGroupIdRef.current !== group.groupId) {
        setLevels([]);
        setOriginal([]);
        seededGroupIdRef.current = null;
      }
      setDraftScopeState({ typeId: group.typeId, sTypeId: group.sTypeId });
      setSelectedGroupId(group.groupId);
    },
    []
  );

  const startNewConfiguration = useCallback(
    (scope?: CaseEscalationScopeSelection | null) => {
      const initial = createInitialCaseEscalationLevels();
      setSelectedGroupId(null);
      setLevels(initial);
      // A brand-new draft starts clean: there is nothing stored to differ from.
      setOriginal(initial);
      seededGroupIdRef.current = null;
      setDraftScopeState(
        scope && (scope.typeId || scope.sTypeId)
          ? { typeId: scope.typeId, sTypeId: scope.sTypeId }
          : null
      );
    },
    []
  );

  const discardDraft = useCallback(async (): Promise<void> => {
    if (!selectedGroupId) {
      // Nothing stored to go back to: a fresh draft is the "original" state.
      startNewConfiguration(draftScope);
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
  }, [detailQuery, draftScope, selectedGroupId, startNewConfiguration]);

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
    // Local draft removal only - never a delete request. Save replaces the group, so
    // the omitted level is what removes it on the server.
    setLevels(previous => removeCaseEscalationLevel(previous, index));
  }, []);

  // ------------------------------------------------------------------- mutations
  const [saveMutation, saveState] = useSaveCaseEscalationRuleMutation();
  const [deleteMutation, deleteState] = useDeleteCaseEscalationRuleMutation();

  const validation = useMemo(() => validateCaseEscalationConfiguration(levels), [levels]);

  const saveConfiguration = useCallback(async (): Promise<CaseEscalationWriteResult> => {
    // The pair identifies the group, so a draft without a complete pair cannot be saved.
    // A half-picked pair is still a legitimate draft state (see `setDraftScope`).
    if (!draftScope || !isCaseEscalationScopeComplete(draftScope) || !validation.isValid) {
      return { ok: false, reason: "invalid" };
    }

    const writeScope: CaseEscalationScope = {
      typeId: draftScope.typeId,
      sTypeId: draftScope.sTypeId
    };

    let response: unknown;
    try {
      response = await saveMutation(mapCaseEscalationDraftToPayload(writeScope, levels)).unwrap();
    } catch (error) {
      // The draft is intentionally untouched: a failed save must not cost the work.
      return { ok: false, reason: "request", message: readMutationError(error) };
    }

    // A transport failure arrives as a rejection above; a BFF BUSINESS failure can still
    // arrive as HTTP 200 with a non-zero status the shared classifier calls "unknown"
    // (an unauthenticated call answers `status: "401"`). Reporting that as "saved" would
    // be the worst possible lie, so it is checked here.
    if (hasCaseEscalationEnvelopeFailure(response)) {
      return {
        ok: false,
        reason: "request",
        message: readCaseEscalationFailureMessage(response)
      };
    }

    // Replace the draft with the SERVER's confirmed state. For an existing group that is
    // one refetch of the same group; for a new one the group id is only known once the
    // list refreshes, so the list is re-read and that group opened.
    if (selectedGroupId) {
      const refreshed = await detailQuery.refetch();
      const seeded = mapCaseEscalationToDraft(mapCaseEscalationResponse(refreshed.data?.data));
      setLevels(seeded);
      setOriginal(seeded);
    } else {
      const saved = (await loadGroups()).find(
        group => group.typeId === writeScope.typeId && group.sTypeId === writeScope.sTypeId
      );

      if (saved) {
        openGroup(saved);
      } else {
        // The server accepted the write but the list does not describe it yet. Keep the
        // draft and treat it as confirmed rather than clearing the screen.
        setOriginal(levels);
      }
    }

    return { ok: true };
  }, [
    detailQuery,
    draftScope,
    levels,
    loadGroups,
    openGroup,
    saveMutation,
    selectedGroupId,
    validation.isValid
  ]);

  const deleteConfiguration = useCallback(
    async (groupId: string): Promise<CaseEscalationWriteResult> => {
      try {
        // Group-level delete by groupId. Never optimistic: the group leaves the visible
        // list only when the mutation resolves.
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
      // Re-read so a deleted row cannot linger: the sweep is an imperative call, not a
      // mounted query, so there is no tag invalidation to refresh it.
      await loadGroups();
      return { ok: true };
    },
    [deleteMutation, loadGroups, selectedGroupId]
  );

  return {
    groups,
    groupTotal,
    isListLoading,
    isListError,
    isListPartial,
    refetchList: () => void loadGroups(),

    draftScope,
    setDraftScope,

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
