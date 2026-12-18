// src/cms/components/message-history/send/sendEmailModel.ts
//
// Everything that turns what the reader typed into what the Send API receives, plus the reading of
// the answer. Pure: no React, no hooks, no fetch — so the rules below are provable in a unit test
// and both sending modes provably share one implementation.
//
// THE PAYLOAD IS EXACTLY THE SCHEMA'S
// -----------------------------------
// `CaseEscalationManualInput` is `{ channel: String!, caseId: String!, email: EscalationEmailInput }`
// and `EscalationEmailInput` is `{ to: [String!]!, cc: [String!], bcc: [String!], subject: String!,
// body: String! }` (introspected 2026-12-18). Nothing else is sent, and in particular:
//
//   - no `from` — the sender is the organisation's configured address, and a client-chosen sender
//     would be a spoofing surface;
//   - no `contentType` — the API has no such field, so the body MUST already be HTML; that is the
//     whole reason `plainTextToHtml` exists;
//   - no `msgId` / template id — a template is only a source of body text, and the backend records
//     what was sent, not which template was borrowed;
//   - no `clientId` / `index` / `level` — the preview identifiers are UI state (see caseEscalationSend.ts).
//
// THE ANSWER IS READ FROM THE ENVELOPE, NOT THE PAYLOAD
// ----------------------------------------------------
// The backend creates the outbound history record itself and the response's `data` shape is not in
// the schema, so the payload proves nothing. `status` is the verdict, and an HTTP-style code on a
// 200 response ("401") is a FAILURE even though the shared classifier calls it "unknown".
import { hasHttpStyleEnvelopeFailure } from "@/core/utils/httpEnvelopeFailure";
import { readCaseMessageFailureMessage } from "@/cms/utils/caseMessageResponse";
import { isRichTextHtmlEmpty } from "@/core/utils/richTextSchema";
import type { SendCaseEscalationInput } from "@/cms/types/caseEscalationSend";
import type { SendEmailDraft } from "./previewDraftState";

/**
 * Deliberately conservative: one `@`, no whitespace, and a dotted domain whose last label is at
 * least two characters. It rejects the shapes that make a mail server bounce (`a@b`, `a@b.c`) while
 * accepting every address a person actually has. Anything subtler belongs to the mail server, which
 * will refuse it during the send and say so.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const isValidEmailAddress = (value: string): boolean =>
  typeof value === "string" && EMAIL_PATTERN.test(value.trim());

/**
 * Trim, drop blanks, de-duplicate case-insensitively (keeping the first spelling).
 *
 * The same rule runs in the recipient input, so the field and the payload cannot disagree about
 * what "already added" means.
 */
export const normalizeRecipients = (values: readonly string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (trimmed === "") {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

/** What is wrong with the draft. `cc`/`bcc` only ever carry `invalid` — they are optional. */
export interface SendEmailDraftErrors {
  to?: "required" | "invalid";
  cc?: "invalid";
  bcc?: "invalid";
  subject?: "required";
  body?: "required";
}

export interface ValidateSendEmailDraftOptions {
  /**
   * `true` when the body came from the rich text editor (HTML), `false` when it is plain text.
   * The emptiness rule differs: `<p></p>` is what an untouched editor serializes, while in plain
   * mode only whitespace is empty.
   */
  bodyIsHtml: boolean;
}

export const validateSendEmailDraft = (
  draft: SendEmailDraft,
  options: ValidateSendEmailDraftOptions
): SendEmailDraftErrors => {
  const errors: SendEmailDraftErrors = {};

  const to = normalizeRecipients(draft.to);
  if (to.length === 0) {
    errors.to = "required";
  } else if (to.some((address) => !isValidEmailAddress(address))) {
    errors.to = "invalid";
  }

  const cc = normalizeRecipients(draft.cc);
  if (cc.length > 0 && cc.some((address) => !isValidEmailAddress(address))) {
    errors.cc = "invalid";
  }

  const bcc = normalizeRecipients(draft.bcc);
  if (bcc.length > 0 && bcc.some((address) => !isValidEmailAddress(address))) {
    errors.bcc = "invalid";
  }

  if (draft.subject.trim() === "") {
    errors.subject = "required";
  }

  const bodyIsEmpty = options.bodyIsHtml
    ? isRichTextHtmlEmpty(draft.body)
    : draft.body.trim() === "";
  if (bodyIsEmpty) {
    errors.body = "required";
  }

  return errors;
};

export const hasDraftErrors = (errors: SendEmailDraftErrors): boolean =>
  Object.keys(errors).length > 0;

/**
 * The one request both sending modes build.
 *
 * The case id comes from the caller's case context and is never read from the email, and the draft
 * is copied into a fresh object so a later form edit cannot change a request that is already in
 * flight.
 */
export const buildSendCaseEscalationInput = (
  caseId: string,
  draft: SendEmailDraft
): SendCaseEscalationInput => ({
  channel: "email",
  caseId,
  email: {
    to: normalizeRecipients(draft.to),
    cc: normalizeRecipients(draft.cc),
    bcc: normalizeRecipients(draft.bcc),
    subject: draft.subject,
    body: draft.body
  }
});

/** How a caller surfaces the result. The drawer wires this to the application's toast stack. */
export type SendEmailNotify = (type: "success" | "error", message: string) => void;

export interface SendOutcome {
  ok: boolean;
  /** The server's own sentence, or `""` when it said nothing. */
  message: string;
}

/**
 * Did the send happen?
 *
 * Failure is `failure` OR an HTTP-style code >= 400 (which arrives as a fulfilled response). An
 * absent/`-1` status is NOT a failure: many endpoints in this codebase omit the field entirely, and
 * reading that as failure would report every successful send as broken.
 */
export const readSendOutcome = (response: unknown): SendOutcome => {
  const message = readCaseMessageFailureMessage(response);
  if (hasHttpStyleEnvelopeFailure(response)) {
    return { ok: false, message };
  }
  return { ok: true, message };
};
