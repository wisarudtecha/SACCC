// src/cms/case-escalation/utils/caseEscalationMapper.ts
/**
 * The one place a Case Escalation payload becomes a domain model, and back.
 *
 * Three boundaries live here so no component ever parses a GraphQL response:
 *
 *   API row(s)      -> CaseEscalationRuleRecord   `mapCaseEscalationResponse`
 *   records         -> CaseEscalationGroup[]      `groupCaseEscalationRules`
 *   group / records -> editable draft             `mapCaseEscalationToDraft`
 *   draft           -> Save payload               `mapCaseEscalationDraftToPayload`
 *
 * WHY THE READS ARE TOLERANT AND THE WRITE IS EXACT
 * -------------------------------------------------
 * `data` is the generic `JSON` scalar, so the schema says nothing about the record
 * shape (see the types file). The reads therefore normalise every form the wire
 * could plausibly carry instead of rejecting rows - a strict shape check that
 * silently drops rows is indistinguishable from success, which is exactly how the
 * workload-cases defect happened. Nothing is invented either: an absent value
 * becomes `""` / `[]` / `null`, never a plausible default.
 *
 * The write is the opposite: `CaseEscalationRuleLevelInput` is strict at every
 * level, so the payload builder PICKS the nine fields the input type defines rather
 * than spreading the draft. An extra key would fail the whole mutation with
 * `BAD_USER_INPUT`, and with `VITE_USE_GRAPHQL` on there is no REST fallback. The
 * schema was introspected (2026-12-14), so a pick list is safe here and cannot leak
 * a field the server would reject.
 */
import {
  isCaseEscalationType,
  type CaseEscalationGroup,
  type CaseEscalationLevel,
  type CaseEscalationRuleRecord,
  type CaseEscalationSaveInput,
  type CaseEscalationSaveLevel,
  type CaseEscalationScope
} from "@/cms/types/caseEscalation";
import { renumberCaseEscalationLevels } from "./caseEscalationLevel";

const readText = (value: unknown): string => (typeof value === "string" ? value : "");

/** An id that may arrive as a number (`id: 19`) or a string (`groupId: "bdc2…"`). */
const readId = (value: unknown): string => {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return "";
};

/**
 * A recipient list.
 *
 * Arrays are the documented form. A single delimited string is accepted as well
 * because the field is `JSON` on the wire: normalising it keeps the recipients
 * reachable instead of turning a whole rule's addresses into an empty list.
 * Entries are trimmed; blanks are dropped. An entry that is not a valid address is
 * KEPT - the validator reports it and the field shows it, because a reader has to
 * see what the record holds.
 */
const readStringList = (value: unknown): string[] => {
  const entries = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,;]/)
      : [];
  return entries
    .map(entry => (typeof entry === "string" ? entry.trim() : ""))
    .filter(entry => entry !== "");
};

/** Minutes. Integers only; a non-integer or non-finite value means "not supplied". */
const readMinutes = (value: unknown): number | null => {
  const numeric = typeof value === "number" ? value : Number(value);
  if (typeof value === "boolean" || value === "" || value === null || value === undefined) {
    return null;
  }
  return Number.isFinite(numeric) ? numeric : null;
};

/** Level number. A stored 0 is meaningful, so `0` must survive. */
const readLevelNumber = (value: unknown): number => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric) : 0;
};

/**
 * One API row -> `CaseEscalationRuleRecord`, or `null` when the row carries no
 * `groupId` (without it the Configuration cannot be identified or deleted, so the
 * row has nowhere to belong).
 */
export const mapCaseEscalationRule = (raw: unknown): CaseEscalationRuleRecord | null => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const groupId = readText(record.groupId);
  if (!groupId) {
    return null;
  }

  return {
    id: readId(record.id),
    groupId,
    typeId: readText(record.typeId),
    sTypeId: readText(record.sTypeId),
    level: readLevelNumber(record.level),
    // Kept raw: an unsupported stored type must stay visible and be reported,
    // never silently rewritten to a supported one.
    type: readText(record.type),
    subject: readText(record.subject),
    to: readStringList(record.to),
    cc: readStringList(record.cc),
    bcc: readStringList(record.bcc),
    sla: readMinutes(record.sla),
    msgId: readText(record.msgId) || null,
    // Strict: the BFF returns a real Boolean (see the MessageTemplate precedent).
    active: record.active === true,
    // Audit fields, kept as strings and left `null` when absent so the list can show
    // "never edited" instead of inventing a date. `createdAt` is the fallback the list
    // uses when the server never stamped `updatedAt`.
    createdAt: readText(record.createdAt) || null,
    updatedAt: readText(record.updatedAt) || null,
    updatedBy: readText(record.updatedBy) || null
  };
};

/**
 * The payload of `GetListCaseEscalationRule` / `GetCaseEscalationRuleById` -> rows.
 *
 * Non-rows are dropped and never invented. A payload that is not an array (the
 * `JSON` scalar's null/absent case, which `normalizeToApiResponse` turns into `[]`)
 * yields no rows.
 */
export const mapCaseEscalationResponse = (raw: unknown): CaseEscalationRuleRecord[] => {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map(row => mapCaseEscalationRule(row))
    .filter((rule): rule is CaseEscalationRuleRecord => rule !== null);
};

/**
 * Rows -> Configuration Groups.
 *
 * The list returns ONE ROW PER CONFIGURATION (that group's level-0 row). The grouping
 * below is still the right shape rather than a plain `map`: it keys every group on
 * `groupId` - never on a rule's `id` - so the list cannot show the same configuration
 * twice, and it stays correct if the server ever returns more than one row per group.
 *
 * A group built from the LIST is NOT a complete group: only `GetCaseEscalationRuleById`
 * returns every level. That is why the list summary describes the row it has instead
 * of counting levels - see `CaseEscalationList`.
 */
export const groupCaseEscalationRules = (
  records: readonly CaseEscalationRuleRecord[]
): CaseEscalationGroup[] => {
  const groups = new Map<string, CaseEscalationGroup>();

  for (const record of records) {
    const existing = groups.get(record.groupId);
    if (existing) {
      existing.levels.push(record);
      continue;
    }
    groups.set(record.groupId, {
      groupId: record.groupId,
      typeId: record.typeId,
      sTypeId: record.sTypeId,
      levels: [record]
    });
  }

  return [...groups.values()].map(group => ({
    ...group,
    levels: [...group.levels].sort((left, right) => left.level - right.level)
  }));
};

/**
 * Stored rules -> the editable draft.
 *
 * Sorted by level number before it is presented, and that is ALL that happens to
 * the numbering: levels are not renumbered on read. Renumbering here would rewrite
 * stored data the moment the admin pressed Save, so a configuration the backend
 * holds with a numbering defect stays visible as that defect and is reported by the
 * validator instead.
 *
 * Every field the record carries is preserved, including an unsupported `type`,
 * so nothing is silently discarded.
 */
export const mapCaseEscalationToDraft = (
  rules: readonly CaseEscalationRuleRecord[]
): CaseEscalationLevel[] =>
  [...rules]
    .sort((left, right) => left.level - right.level)
    .map(rule => ({
      level: rule.level,
      type: rule.type,
      subject: rule.subject,
      to: [...rule.to],
      cc: [...rule.cc],
      bcc: [...rule.bcc],
      sla: rule.sla,
      msgId: rule.msgId,
      active: rule.active
    }));

/** One draft Level -> the exact shape `CaseEscalationRuleLevelInput` defines. */
const toSaveLevel = (level: CaseEscalationLevel, index: number): CaseEscalationSaveLevel => {
  const payload: CaseEscalationSaveLevel = {
    // Assign from the draft ORDER: the frontend owns level numbering.
    level: index,
    type: level.type,
    subject: level.subject,
    to: [...level.to],
    cc: [...level.cc],
    bcc: [...level.bcc],
    // ALWAYS a number. The product treats "the admin left it empty" as 0 (no delay),
    // so a cleared field is stored as 0 instead of being omitted - which would leave
    // whatever the server already held and make the screen and the record disagree.
    sla: level.sla === null || !Number.isFinite(level.sla) ? 0 : level.sla,
    // Always sent: the field is a boolean the UI shows, so omitting it would let
    // the screen and the stored record disagree.
    active: level.active
  };

  // `msgId` is optional in the input type, but the server rejects a save without it
  // ("msgId must be a valid uuid for every level"), so the validator blocks an empty
  // one and this only omits the key rather than sending null.
  if (level.msgId) {
    payload.msgId = level.msgId;
  }

  return payload;
};

/**
 * Draft -> Save payload.
 *
 * The levels array is ALWAYS present and never empty-shaped by the caller's
 * omission: `SaveCaseEscalationRule` replaces the whole group, so the array is the
 * complete desired configuration. `groupId` and per-rule `id` are deliberately not
 * sent - `SaveCaseEscalationRuleInput` defines neither, and `typeId + sTypeId` is
 * what identifies the group.
 *
 * The caller is responsible for validating first; this function does not refuse
 * (a validator that also mutates is two responsibilities in one place).
 */
export const mapCaseEscalationDraftToPayload = (
  scope: CaseEscalationScope,
  levels: readonly CaseEscalationLevel[]
): CaseEscalationSaveInput => ({
  typeId: scope.typeId,
  sTypeId: scope.sTypeId,
  levels: renumberCaseEscalationLevels(levels).map(toSaveLevel)
});

/**
 * A comparable form of the draft, for unsaved-change detection.
 *
 * Compares the SAVE-RELEVANT content only (the same fields the payload carries, in
 * draft order), so reordering work that lands on an identical payload does not
 * count as a change, and a change the payload would not express cannot claim to be
 * one.
 */
export const serializeCaseEscalationDraft = (
  levels: readonly CaseEscalationLevel[]
): string =>
  JSON.stringify(
    renumberCaseEscalationLevels(levels).map(toSaveLevel)
  );

/** True when the draft differs from the configuration it was loaded from. */
export const hasCaseEscalationDraftChanges = (
  levels: readonly CaseEscalationLevel[],
  original: readonly CaseEscalationLevel[]
): boolean => serializeCaseEscalationDraft(levels) !== serializeCaseEscalationDraft(original);

/**
 * True when at least one rule is an Assign rule.
 *
 * `active` is deliberately NOT part of this test: an inactive Assign rule still
 * satisfies the requirement, and excluding it would block a configuration the
 * business rules call valid.
 */
export const hasCaseEscalationAssignRule = (levels: readonly CaseEscalationLevel[]): boolean =>
  levels.some(level => level.type === "assign");

/**
 * True when at least one ACTIVE Assign rule exists. Drives the non-blocking warning
 * (a configuration whose only Assign rule is inactive may still be saved).
 */
export const hasActiveCaseEscalationAssignRule = (
  levels: readonly CaseEscalationLevel[]
): boolean => levels.some(level => level.type === "assign" && level.active);

/** Re-exported so callers do not need a second import for the type guard. */
export { isCaseEscalationType };
