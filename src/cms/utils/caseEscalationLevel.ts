// src/cms/case-escalation/utils/caseEscalationLevel.ts
/**
 * Level ordering for Case Escalation configurations.
 *
 * The frontend owns level numbering (confirmed requirement): levels are continuous
 * from 0, they are assigned by draft ORDER, and nothing else may change them.
 * Changing a rule's type or its active flag must never renumber anything - which is
 * why the two mutators below are pure list operations that leave every other
 * property untouched.
 *
 * Pure and React-free so the tests read them directly.
 */
import {
  CASE_ESCALATION_DEFAULT_TYPE,
  CASE_ESCALATION_INITIAL_TYPE,
  MAX_CASE_ESCALATION_LEVELS,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";

/**
 * Assign `level` from the array position: 0, 1, 2, ...
 *
 * Every other property is preserved by spread, so a removed level's neighbours keep
 * their type, subject, recipients, SLA, template and active flag exactly as they
 * were. Call this after ANY structural change (add, remove) and before building the
 * Save payload - never on type/active edits, which must not renumber.
 */
export const renumberCaseEscalationLevels = (
  levels: readonly CaseEscalationLevel[]
): CaseEscalationLevel[] =>
  levels.map((level, index) => (level.level === index ? level : { ...level, level: index }));

/**
 * A Level with the stated type and empty configuration.
 *
 * Only `type` and `active` carry a value, and each is deliberate:
 *   - `type` is the caller's choice (the first level added to an empty
 *     configuration is `assign` so the required Assign rule exists; later ones
 *     default to `escalate`);
 *   - `sla` starts as `null` (blank): SLA is optional, and the payload builder
 *     turns an unspecified SLA into `0` ("no delay");
 *   - `active` is `true` because that is what every captured payload stores for a
 *     configured rule, so the UI shows what will actually be sent. The field is
 *     optional in `CaseEscalationRuleLevelInput`, so a value here is ours to state;
 *     omitting it and letting the server pick would let the screen say "Active"
 *     while the server may have stored the opposite.
 * `subject` is empty (the validator refuses to save it that way) and `msgId` is
 * `null` = "not chosen yet", which the payload omits.
 */
export const createCaseEscalationLevel = (
  type: string = CASE_ESCALATION_DEFAULT_TYPE
): CaseEscalationLevel => ({
  level: 0,
  type,
  subject: "",
  to: [],
  cc: [],
  bcc: [],
  sla: null,
  msgId: null,
  active: true
});

/**
 * The draft a Configuration with no stored rules starts from: no levels at all.
 *
 * A new configuration does not get a default Level 0; the admin adds the first
 * level themselves (the instruction note in the editor says so).
 */
export const createInitialCaseEscalationLevels = (): CaseEscalationLevel[] => [];

/** True when another Level may be appended (the limit counts Assign and Escalate alike). */
export const canAddCaseEscalationLevel = (levels: readonly CaseEscalationLevel[]): boolean =>
  levels.length < MAX_CASE_ESCALATION_LEVELS;

/**
 * Append one Level, renumbered.
 *
 * The default type follows the single-Assign rule: while the draft has no Assign
 * rule the new level starts as `assign` (so a configuration always has one), and
 * once an Assign exists new levels default to `escalate`. The caller may still
 * override `type` explicitly. Returns the SAME array when the limit is reached, so
 * a disabled button and this guard cannot disagree about whether the add happened.
 */
export const addCaseEscalationLevel = (
  levels: readonly CaseEscalationLevel[],
  type?: string
): CaseEscalationLevel[] => {
  if (!canAddCaseEscalationLevel(levels)) {
    return levels as CaseEscalationLevel[];
  }
  const hasAssign = levels.some(level => level.type === "assign");
  const nextType =
    type ?? (hasAssign ? CASE_ESCALATION_DEFAULT_TYPE : CASE_ESCALATION_INITIAL_TYPE);
  return renumberCaseEscalationLevels([...levels, createCaseEscalationLevel(nextType)]);
};

/**
 * Remove the Level at `index`, renumbered.
 *
 * This is a LOCAL draft operation: no delete request is made. `SaveCaseEscalationRule`
 * replaces the whole group, so an omitted level is what removes it on the server.
 * An out-of-range index returns a new array with the same contents (never the input
 * reference) so callers can persist unconditionally.
 */
export const removeCaseEscalationLevel = (
  levels: readonly CaseEscalationLevel[],
  index: number
): CaseEscalationLevel[] => {
  if (index < 0 || index >= levels.length) {
    return [...levels];
  }
  return renumberCaseEscalationLevels(levels.filter((_, position) => position !== index));
};

/** Replace one Level by index, leaving its `level` and every other Level untouched. */
export const updateCaseEscalationLevel = (
  levels: readonly CaseEscalationLevel[],
  index: number,
  patch: Partial<Omit<CaseEscalationLevel, "level">>
): CaseEscalationLevel[] => {
  if (index < 0 || index >= levels.length) {
    return [...levels];
  }
  return levels.map((level, position) => (position === index ? { ...level, ...patch } : level));
};
