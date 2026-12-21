// src/cms/case-escalation/utils/caseEscalationMessages.ts
/**
 * Turns validation CODES into the words a person reads.
 *
 * The validator deliberately reports codes and no text, so the rules stay testable
 * without a translator. This is the other half: one place that maps a code to its
 * catalog key, so the same issue cannot be worded two different ways in two
 * components.
 *
 * Every key lives under `crud.case_escalation.validation.*` and exists in all three
 * catalogs (`public/i18n/{en,th,cn}.json`).
 */
import {
  MAX_CASE_ESCALATION_LEVELS
} from "@/cms/types/caseEscalation";
import type {
  CaseEscalationIssue,
  CaseEscalationRecipientField
} from "./caseEscalationValidator";

type Translate = (key: string, params?: Record<string, string>) => string;

/** Label for a recipient field, for messages that name it. */
const recipientFieldLabelKey = (field: CaseEscalationRecipientField): string =>
  `crud.case_escalation.field.recipients.${field}.label`;

/**
 * The sentence for one issue.
 *
 * `values` carries whatever the validator found (the duplicate level numbers, the
 * invalid addresses, the offending type), so the message can name the problem
 * instead of saying "invalid configuration".
 */
export const describeCaseEscalationIssue = (
  issue: CaseEscalationIssue,
  t: Translate
): string => {
  const level = issue.level === undefined ? "" : String(issue.level);
  const values = issue.values ?? "";

  const params: Record<string, string> = {
    level,
    value: values,
    max: String(MAX_CASE_ESCALATION_LEVELS)
  };

  if (
    issue.code === "invalid_recipient" &&
    issue.field &&
    typeof issue.field === "string"
  ) {
    params.field = t(recipientFieldLabelKey(issue.field as CaseEscalationRecipientField));
  }

  if (issue.code === "duplicate_recipient" && issue.fields && issue.fields.length > 0) {
    params.field = issue.fields.map(field => t(recipientFieldLabelKey(field))).join(", ");
  }

  return t(`crud.case_escalation.validation.${issue.code}`, params);
};

/** True when the issue belongs to the Level at `index`. */
export const isIssueForLevel = (issue: CaseEscalationIssue, index: number): boolean =>
  issue.levelIndex === index;
