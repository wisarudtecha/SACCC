// src/cms/utils/orgAssignmentMode.ts
/**
 * The `assignmentMode[]` half of the org settings document: decode, normalize, edit
 * and validate.
 *
 * Shape (contract 2026-11-19): an array of `{ type, mode, caseSubTypes[] }` where
 * `type` names the CHOSEN assignment mode of those sub-types - `pic` (the step that
 * decides who the responsible person is) or `assignment` (the step that assigns the
 * case itself) - and `mode` is `"auto" | "manual"`. It replaced the org-wide
 * `assignmentRules.mode`, so "not set" is expressed by the ABSENCE of an entry rather
 * than by a third token (decision U2).
 *
 * TARGET EXCLUSIVITY (decision T1, 2026-11-25): the two `type` values are a CHOICE,
 * not two independent stages. A sub-type picks ONE of them and then its auto/manual
 * status - the wire shape did not change, but the invariant "a sub-type appears in at
 * most one entry, ever" is enforced here. Documents written before the rule can hold
 * the same sub-type under both types (a real staging record did); `pic` wins on read
 * (T2), so such a document resolves deterministically and the next save leaves one
 * entry behind.
 *
 * Two storage rules shaped this module:
 *
 *   1. The adapter's `deepMerge` REPLACES arrays wholesale, so an edit has to rebuild
 *      the whole array - including entries this client cannot represent - or a Save
 *      would delete them. `readUnknownEntries` is the other half of that contract.
 *   2. One sub-type must never appear twice, in ANY entry. The last occurrence wins
 *      within a target, `pic` wins across targets, and every write goes through
 *      `setAssignmentChoiceForSubType`, so the array this module returns is always
 *      already normalized.
 *
 * Pure module: no React, no SDK. The table component and the adapter both read here.
 */
import {
  ASSIGNMENT_MODE_TARGETS,
  ASSIGNMENT_MODE_TOKENS,
  type AssignmentModeChoice,
  type AssignmentModeEntry,
  type AssignmentModeTarget,
  type AssignmentModeToken,
  type RoutingModes,
} from "@/core/types/organization";
import { hasRoutingCriterion } from "./orgAssignmentRules";

/** Local to this module on purpose: importing it from the adapter would create a cycle. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isAssignmentModeTarget = (value: unknown): value is AssignmentModeTarget =>
  typeof value === "string" && (ASSIGNMENT_MODE_TARGETS as readonly string[]).includes(value);

export const isAssignmentModeToken = (value: unknown): value is AssignmentModeToken =>
  typeof value === "string" && (ASSIGNMENT_MODE_TOKENS as readonly string[]).includes(value);

/** Read an entry's sub-type ids, dropping anything that is not a non-empty string. */
function readSubTypeIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is string => typeof item === "string" && item.length > 0
  );
}

/**
 * Decode the stored array into the model the UI edits: at most one entry per
 * (target, mode) pair, no duplicate sub-type anywhere, stable order.
 *
 * Read in TWO PASSES over `ASSIGNMENT_MODE_TARGETS` order (`pic` first): a sub-type
 * already claimed by an earlier target is skipped, which is what makes `pic` win over
 * `assignment` on a document written under the pre-2026-11-25 rule regardless of the
 * order the raw array happens to have (decision T2). Within one target the last
 * occurrence still wins, which is the older, narrower rule.
 *
 * A missing array, a non-array, or entries with an unknown `type`/`mode` are skipped
 * here - they stay in the raw document and survive a Save via
 * `readUnknownAssignmentModeEntries`.
 */
export function decodeOrgAssignmentMode(raw: unknown): AssignmentModeEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const groups = new Map<
    string,
    { type: AssignmentModeTarget; mode: AssignmentModeToken; caseSubTypes: string[] }
  >();
  // subType -> `${type}|${mode}` it currently belongs to, so a repeat can be taken
  // away from its earlier group instead of appearing twice.
  const claimed = new Map<string, string>();

  const claim = (
    type: AssignmentModeTarget,
    mode: AssignmentModeToken,
    subTypeIds: readonly string[]
  ) => {
    for (const subType of subTypeIds) {
      const previousGroupKey = claimed.get(subType);
      if (previousGroupKey !== undefined) {
        const previousGroup = groups.get(previousGroupKey);
        if (previousGroup) {
          previousGroup.caseSubTypes = previousGroup.caseSubTypes.filter(
            (id) => id !== subType
          );
        }
      }

      const groupKey = `${type}|${mode}`;
      claimed.set(subType, groupKey);

      const group = groups.get(groupKey) ?? { type, mode, caseSubTypes: [] };
      if (!group.caseSubTypes.includes(subType)) {
        group.caseSubTypes.push(subType);
      }
      groups.set(groupKey, group);
    }
  };

  const records = raw.filter(isRecord);
  for (const type of ASSIGNMENT_MODE_TARGETS) {
    for (const item of records) {
      if (item.type !== type || !isAssignmentModeToken(item.mode)) {
        continue;
      }
      // A sub-type already claimed by an EARLIER target stays there (pic wins).
      const ownTarget = `${type}|`;
      const subTypeIds = readSubTypeIds(item.caseSubTypes).filter((id) => {
        const owner = claimed.get(id);
        return owner === undefined || owner.startsWith(ownTarget);
      });
      claim(type, item.mode, subTypeIds);
    }
  }

  // Stable order (target order, then mode order) so the array does not churn between
  // saves and produce a diff the backend has to reconcile for no reason.
  const entries: AssignmentModeEntry[] = [];
  for (const type of ASSIGNMENT_MODE_TARGETS) {
    for (const mode of ASSIGNMENT_MODE_TOKENS) {
      const group = groups.get(`${type}|${mode}`);
      if (group && group.caseSubTypes.length > 0) {
        entries.push({ type, mode, caseSubTypes: group.caseSubTypes });
      }
    }
  }
  return entries;
}

/**
 * Entries this client cannot represent (unknown stage or unknown mode), returned
 * verbatim so `encodeOrgConfigProperties` can append them back. A Save must not
 * delete data it does not understand - same rule as the rest of the document.
 *
 * Deliberately narrow: only OBJECTS with a recognisable shape-but-unknown `type` or
 * `mode` are preserved. A bare `null` or string in the array carries no information,
 * and an entry with a known stage/mode but no sub-types expresses nothing (it is the
 * "not set" state), so both are dropped rather than re-written.
 */
export function readUnknownAssignmentModeEntries(raw: unknown): unknown[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (item) =>
      isRecord(item) &&
      (!isAssignmentModeTarget(item.type) || !isAssignmentModeToken(item.mode))
  );
}

/** Wire form of the model, re-normalized so a caller cannot write duplicates. */
export function encodeOrgAssignmentMode(
  entries: readonly AssignmentModeEntry[]
): AssignmentModeEntry[] {
  return decodeOrgAssignmentMode(entries);
}

/**
 * The single choice of one sub-type: which target it was put under, and that
 * target's auto/manual status. `null` = not configured, which is the "Not set"
 * state the UI shows and the only way to express it (decision T3).
 */
export function getAssignmentChoiceForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string
): AssignmentModeChoice | null {
  for (const entry of entries) {
    if (entry.caseSubTypes.includes(subTypeId)) {
      return { target: entry.type, mode: entry.mode };
    }
  }
  return null;
}

/** The chosen target of one sub-type, or null when it has none. */
export function getAssignmentTargetForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string
): AssignmentModeTarget | null {
  return getAssignmentChoiceForSubType(entries, subTypeId)?.target ?? null;
}

/**
 * Set the single choice of one sub-type - moving it to `target` and `mode`, or
 * clearing it entirely when `mode === null`.
 *
 * Returns a NEW normalized array: the sub-type is removed from EVERY entry first, so
 * a sub-type can never end up under two targets (decision T1). `target` is ignored
 * when clearing, because there is nothing left to say where it belongs.
 */
export function setAssignmentChoiceForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string,
  target: AssignmentModeTarget,
  mode: AssignmentModeToken | null
): AssignmentModeEntry[] {
  const next: AssignmentModeEntry[] = [];

  for (const entry of entries) {
    const remaining = entry.caseSubTypes.filter((id) => id !== subTypeId);
    if (remaining.length > 0) {
      next.push({ ...entry, caseSubTypes: remaining });
    }
  }

  if (mode !== null) {
    next.push({ type: target, mode, caseSubTypes: [subTypeId] });
  }

  return decodeOrgAssignmentMode(next);
}

/**
 * Every sub-type id the array mentions, so the table can render a row for an id the
 * catalogue no longer returns. Hiding such a row would let a stale entry persist
 * with no way to clear it.
 */
export function collectAssignmentModeSubTypeIds(
  entries: readonly AssignmentModeEntry[]
): string[] {
  const ids = new Set<string>();
  for (const entry of entries) {
    for (const id of entry.caseSubTypes) {
      ids.add(id);
    }
  }
  return [...ids];
}

/**
 * The rule that had to move when `assignmentRules.mode` was retired: a sub-type
 * staged as automatic, in an organisation with no routing criterion selected, claims
 * the system will route and defines no way to. Manual-only configurations are fine -
 * that is the shipped default, and blocking them would make a first Save impossible.
 */
export function validateAssignmentMode(
  entries: readonly AssignmentModeEntry[],
  routingModes: RoutingModes
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (entries.some((entry) => entry.mode === "auto") && !hasRoutingCriterion(routingModes)) {
    errors["assignmentMode"] = "settings.assignment.validation.no_criteria_selected";
  }

  return errors;
}
