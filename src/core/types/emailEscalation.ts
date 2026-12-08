// src/core/types/emailEscalation.ts
//
// Email Escalation Management - three levels, each with its own Email Subject.
//
// PHASE SCOPE: this is a DRAFT form. Subject values live in component state only.
// There is no Escalation Save/Update API yet, so nothing here is persisted and no
// request is made on edit. Recipients, timing, trigger conditions, the template
// link and the Escalation CRUD belong to the Escalation API phase and must not be
// invented ahead of it (see the implementation prompt's out-of-scope table).

/** The three escalation levels, in escalation order. */
export const ESCALATION_LEVELS = [1, 2, 3] as const;

export type EscalationLevel = (typeof ESCALATION_LEVELS)[number];

/**
 * One draft Email Subject per level, kept independent on purpose: selecting a
 * placeholder in one level must not touch another level's subject.
 */
export type EscalationSubjectDraft = Record<EscalationLevel, string>;

export const createEmptyEscalationSubjectDraft = (): EscalationSubjectDraft => ({
  1: "",
  2: "",
  3: ""
});
