// src/cms/types/caseEscalationSend.ts
//
// The model for "send one escalation email from a case": what the preview returns, and what the
// send operation accepts.
//
// CONTRACT, VERIFIED (introspection of staging on 2026-12-18, plus the captured sample in
// `src/cms/mocks/caseEscalationCURL.sh`):
//
//   Query.CaseEscalation.GetCaseEscalationPreview(input: CaseEscalationPreviewInput!): ApiResponse
//   Mutation.CaseEscalation.SendCaseEscalationManual(input: CaseEscalationManualInput!): ApiResponse
//
//   CaseEscalationPreviewInput { caseId: String! }
//   CaseEscalationManualInput  { channel: String!, caseId: String!, email: EscalationEmailInput }
//   EscalationEmailInput       { to: [String!]!, cc: [String!], bcc: [String!], subject: String!, body: String! }
//   ApiResponse                { status: String, msg: String, data: JSON, desc: String }
//
// Three consequences this model encodes:
//
// 1. `to`, `subject` and `body` are REQUIRED by the input type; `cc`/`bcc` are nullable lists. The
//    model therefore uses `string[]` (never `null`) for all three recipient fields, so a payload
//    with `"cc": null` cannot travel onward as null and fail input validation.
// 2. There is NO `from`, NO `contentType` and NO `msgId` in the input. The sender is the
//    organisation's configured address, the body must already be HTML, and a template is only ever
//    a source of body text. Nothing in this file may grow one of those fields back.
// 3. The PREVIEW carries no level number, no rule type and no message id — the backend cannot add
//    them (confirmed in the implementation prompt §3.1). So `EscalationPreviewItem` has a
//    CLIENT-SIDE `clientId` and a positional `index`, and both are deliberately absent from
//    `SendCaseEscalationInput`: the identifier exists only to key UI state.

/** The email the backend prepared, or the one a person composed. */
export interface EscalationPreviewEmail {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  /** HTML. Backend-resolved placeholder values for a preview; editor output for a manual message. */
  body: string;
}

/**
 * One row of the preview, as the screen holds it.
 *
 * `clientId` is ours: `preview-1`, `preview-2`, … It keys the draft, the send status and the open
 * selection, and it is never sent. `index` is the position in the backend's response, which is the
 * only label the frontend can honestly give ("Email 1"), because inactive levels are excluded
 * before the response reaches us.
 */
export interface EscalationPreviewItem {
  clientId: string;
  index: number;
  email: EscalationPreviewEmail;
}

/** The one send payload, built by the single builder both modes use. */
export interface SendCaseEscalationInput {
  channel: "email";
  caseId: string;
  email: EscalationPreviewEmail;
}
