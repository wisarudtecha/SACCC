// src/cms/case-escalation/utils/caseEscalationValidator.ts
/**
 * The single validation authority for a Case Escalation Configuration.
 *
 * Pure, React-free and i18n-free: it reports CODES, and the UI turns them into
 * words. That keeps the rules testable without a translator, and keeps a message
 * wording decision out of the business logic.
 *
 * WHAT IT CHECKS, AND WHAT IT DELIBERATELY DOES NOT
 * -------------------------------------------------
 * Errors (block Save):
 *   - at least one Rule exists
 *   - at least one Rule has `type === "assign"` (Active is NOT part of the test -
 *     an inactive Assign rule still counts, per the confirmed requirement)
 *   - the frontend maximum is respected (a stored configuration above it is shown
 *     in full and must be reduced by the admin, never truncated silently)
 *   - level numbers are unique, start at 0 and are sequential
 *   - every `type` is one this application can submit
 *   - every `sla` is an integer >= 0 (checked only when a value is supplied)
 *   - every `subject` has content (a rule that sends an untitled email is not usable)
 *   - every `to` list has at least one address (an escalation with nobody to notify
 *     is not usable either)
 *   - every rule selects an Email Template (`msgId`) - the server requires it even
 *     though the input type marks it nullable; see the comment at the check
 *   - every recipient entry is a valid address
 *
 * Warnings (do NOT block Save):
 *   - no ACTIVE Assign rule exists
 *
 * `subject`, `to` and `msgId` are the three fields this module requires beyond the
 * schema's own nullability. The schema alone allows `""` / `[]` / null; the server and
 * the product do not - such a configuration either saves happily and then sends a
 * blank untitled email to nobody, or is rejected by the backend after a round trip.
 */
import {
  MAX_CASE_ESCALATION_LEVELS,
  isCaseEscalationType,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";
import {
  hasActiveCaseEscalationAssignRule
} from "./caseEscalationMapper";
import { isValidEmail } from "@/cms/utils/storeEmailList";

/** Every condition this validator can report. Used directly as an i18n key suffix. */
export type CaseEscalationIssueCode =
  | "no_levels"
  | "missing_assign"
  | "multiple_assign"
  | "too_many_levels"
  | "duplicate_level"
  | "level_start"
  | "level_sequential"
  | "invalid_type"
  | "invalid_sla"
  | "empty_subject"
  | "empty_to"
  | "empty_msgId"
  | "invalid_recipient"
  | "duplicate_recipient"
  | "no_active_assign";

/** Which recipient field an `invalid_recipient` issue refers to. */
export type CaseEscalationRecipientField = "to" | "cc" | "bcc";

export interface CaseEscalationIssue {
  code: CaseEscalationIssueCode;
  /** Index in the draft, for focusing/scrolling to the offending Level. */
  levelIndex?: number;
  /** The Level number as displayed, for messaging that names the Level. */
  level?: number;
  /** The offending control, so the form can mark it. */
  field?:
    | "type"
    | "subject"
    | "sla"
    | "msgId"
    | "active"
    | CaseEscalationRecipientField;
  /** Recipient fields involved in a duplicate address, for localized messaging. */
  fields?: CaseEscalationRecipientField[];
  /**
   * The values that failed, joined for display (invalid addresses, invalid type,
   * invalid SLA). Absent for group-level issues.
   */
  values?: string;
}

export interface CaseEscalationValidationResult {
  errors: CaseEscalationIssue[];
  warnings: CaseEscalationIssue[];
  /** True when and only when there are no blocking errors. */
  isValid: boolean;
}

/** Combined codes, for the "something is wrong above" summary. */
export const collectCaseEscalationIssueCodes = (
  result: CaseEscalationValidationResult
): CaseEscalationIssueCode[] => [
  ...new Set([...result.errors, ...result.warnings].map(issue => issue.code))
];

/**
 * SLA rule: an integer of at least 0. `0` is valid; a decimal, a negative number,
 * `NaN` and an empty value are not (an empty value is reported as "not a number"
 * only when the caller passed one - see `validateCaseEscalationConfiguration`,
 * which checks the rule only when `sla !== null`).
 */
export const isValidCaseEscalationSla = (value: unknown): boolean =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

/** The entries of one recipient field that are not valid addresses. */
export const findInvalidCaseEscalationRecipients = (recipients: readonly string[]): string[] =>
  recipients.filter(recipient => !isValidEmail(recipient));

/**
 * Validate the whole configuration.
 *
 * Group-level rules run first so the per-Level issues are only reported once the
 * structure they depend on makes sense.
 */
export const validateCaseEscalationConfiguration = (
  levels: readonly CaseEscalationLevel[]
): CaseEscalationValidationResult => {
  const errors: CaseEscalationIssue[] = [];
  const warnings: CaseEscalationIssue[] = [];

  if (levels.length === 0) {
    errors.push({ code: "no_levels" });
  }

  if (levels.length > MAX_CASE_ESCALATION_LEVELS) {
    errors.push({
      code: "too_many_levels",
      values: `${levels.length}/${MAX_CASE_ESCALATION_LEVELS}`
    });
  }

  // Level numbering: unique, starting at 0, continuous.
  const levelNumbers = levels.map(level => level.level);
  const duplicates = levelNumbers.filter((value, index) => levelNumbers.indexOf(value) !== index);
  if (duplicates.length > 0) {
    errors.push({
      code: "duplicate_level",
      values: [...new Set(duplicates)].sort((a, b) => a - b).join(", ")
    });
  }

  if (levelNumbers.length > 0 && levelNumbers[0] !== 0) {
    errors.push({ code: "level_start", values: String(levelNumbers[0]) });
  }

  // A gap is reported once, naming the position of the first break, instead of once
  // per following level: "levels 3..5 are not sequential" is one problem.
  const firstGapIndex = levelNumbers.findIndex((value, index) => value !== index);
  if (firstGapIndex > 0) {
    errors.push({
      code: "level_sequential",
      levelIndex: firstGapIndex,
      level: levelNumbers[firstGapIndex],
      values: String(firstGapIndex)
    });
  }

  const assignLevels = levels.filter(level => level.type === "assign");
  if (assignLevels.length === 0) {
    errors.push({ code: "missing_assign" });
  } else {
    if (assignLevels.length > 1) {
      errors.push({
        code: "multiple_assign",
        values: assignLevels.map(level => String(level.level)).join(", ")
      });
    }
    if (!hasActiveCaseEscalationAssignRule(levels)) {
      // Non-blocking on purpose: an inactive Assign rule satisfies the requirement.
      warnings.push({ code: "no_active_assign" });
    }
  }

  levels.forEach((level, index) => {
    if (!isCaseEscalationType(level.type)) {
      errors.push({
        code: "invalid_type",
        levelIndex: index,
        level: level.level,
        field: "type",
        values: level.type
      });
    }

    // Only when a value is supplied: `sla` is optional in the input type, so "not
    // set" is a legitimate state and must not be reported as a broken rule.
    if (level.sla !== null && !isValidCaseEscalationSla(level.sla)) {
      errors.push({
        code: "invalid_sla",
        levelIndex: index,
        level: level.level,
        field: "sla",
        values: String(level.sla)
      });
    }

    // A rule whose subject is only whitespace is treated as empty: the subject is
    // what the recipient reads first, and "   " is not a title.
    if (level.subject.trim() === "") {
      errors.push({
        code: "empty_subject",
        levelIndex: index,
        level: level.level,
        field: "subject"
      });
    }

    // An escalation with nobody in TO notifies nobody. CC/BCC alone are not enough:
    // they are copies, and the requirement is that the rule has a recipient list.
    if (level.to.length === 0) {
      errors.push({
        code: "empty_to",
        levelIndex: index,
        level: level.level,
        field: "to"
      });
    }

    // `msgId` is NULLABLE in `CaseEscalationRuleLevelInput`, but the server rejects a
    // save without one: measured 2026-12-14, `SaveCaseEscalationRule` answers
    //   { status: "-1", desc: "msgId must be a valid uuid for every level" }
    // for every level that omits it. Held here as a blocking rule so the admin is told
    // before a round trip instead of after.
    if (!level.msgId) {
      errors.push({
        code: "empty_msgId",
        levelIndex: index,
        level: level.level,
        field: "msgId"
      });
    }

    (["to", "cc", "bcc"] as const).forEach(field => {
      const invalid = findInvalidCaseEscalationRecipients(level[field]);
      if (invalid.length > 0) {
        errors.push({
          code: "invalid_recipient",
          levelIndex: index,
          level: level.level,
          field,
          values: invalid.join(", ")
        });
      }
    });

    // The same address may not appear in more than one recipient field of a level:
    // an escalation copied to To and Cc would notify the same person twice, and the
    // message names both the address and the fields it occupies.
    const fieldsByAddress = new Map<string, CaseEscalationRecipientField[]>();
    (["to", "cc", "bcc"] as const).forEach(field => {
      level[field].forEach(entry => {
        const normalized = entry.trim().toLowerCase();
        if (!normalized) {
          return;
        }
        const fields = fieldsByAddress.get(normalized) ?? [];
        if (!fields.includes(field)) {
          fields.push(field);
        }
        fieldsByAddress.set(normalized, fields);
      });
    });
    fieldsByAddress.forEach((fields, address) => {
      if (fields.length > 1) {
        errors.push({
          code: "duplicate_recipient",
          levelIndex: index,
          level: level.level,
          fields,
          values: address
        });
      }
    });
  });

  return { errors, warnings, isValid: errors.length === 0 };
};
