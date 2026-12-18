// src/cms/components/message-history/send/previewDraftState.ts
//
// The relationship between the backend's preview and what the reader is editing. This is the part
// of the feature with the most ways to go wrong, so it lives in a pure module with no React in it:
// every function is a value in, a value out, and the rules are provable without rendering anything.
//
// THE RULE
// --------
// The response is an ORIGINAL and is never edited. It is kept in `EscalationPreviewItem[]` exactly
// as read, and every edit lands in a separate `PreviewDraftMap` keyed by the item's client id. So:
//
//   - editing item 2 cannot reach item 3 or item 1 (each write builds a new map and a new draft for
//     ONE key; the other entries are carried over by reference);
//   - opening item 3 and coming back to item 2 loses nothing, because nothing removes a draft when
//     the selection moves — selection is the component's state and is not an input here;
//   - "discard my changes" is an explicit operation (`resetPreviewDraft`) that copies the original
//     values back, and it only touches the item it is given;
//   - a client id that does not exist changes nothing, so a stale handler cannot invent an item.
//
// WHY THE DRAFTS DO NOT REFERENCE THE ORIGINAL'S ARRAYS
// ----------------------------------------------------
// `draftFromPreviewEmail` copies the recipient arrays. A draft holder is a form: it appends and
// removes addresses, and `Array.prototype.push` on a shared array would edit the original in place —
// the exact class of bug "a copy of a server list can never be cleared" describes, one direction
// later.
//
// WHY THE STATUS IS SEPARATE FROM THE DRAFT
// -----------------------------------------
// The preview response has no message id and no level, so "sent" here is a statement about THIS
// session, not a backend delivery state. Keeping it in its own map makes that visible: it keys off
// the same client id, it starts at "ready", and it survives a draft reset because a sent email is
// not un-sent by editing its text.
import type {
  EscalationPreviewEmail,
  EscalationPreviewItem
} from "@/cms/types/caseEscalationSend";

/** One email being composed. Identical in shape to the payload's email block. */
export type SendEmailDraft = EscalationPreviewEmail;

/** Drafts by client id. Read-only from the caller's side: every writer returns a new map. */
export type PreviewDraftMap = Readonly<Record<string, SendEmailDraft>>;

/**
 * Where one preview item stands in THIS session.
 *
 * `ready` -> not sent yet; `sending` -> request in flight; `sent` -> the backend confirmed it, so it
 * must not be sent again by accident; `failed` -> the request was refused, the draft is intact and
 * the reader may try again (never automatically).
 */
export type PreviewSendStatus = "ready" | "sending" | "sent" | "failed";

export type PreviewStatusMap = Readonly<Record<string, PreviewSendStatus>>;

/** The draft a fresh preview item starts with: a copy, never a reference to the response's arrays. */
export const draftFromPreviewEmail = (email: EscalationPreviewEmail): SendEmailDraft => ({
  to: [...email.to],
  cc: [...email.cc],
  bcc: [...email.bcc],
  subject: email.subject,
  body: email.body
});

export const createPreviewDrafts = (
  items: readonly EscalationPreviewItem[]
): PreviewDraftMap =>
  Object.fromEntries(items.map((item) => [item.clientId, draftFromPreviewEmail(item.email)]));

export const createPreviewStatuses = (
  items: readonly EscalationPreviewItem[]
): PreviewStatusMap =>
  Object.fromEntries(items.map((item) => [item.clientId, "ready" as PreviewSendStatus]));

/**
 * Apply a field-level change to ONE draft.
 *
 * An unknown id returns the same map, so a handler holding a stale id cannot add a fourth item that
 * nothing will ever render or send.
 */
export const updatePreviewDraft = (
  drafts: PreviewDraftMap,
  clientId: string,
  patch: Partial<SendEmailDraft>
): PreviewDraftMap => {
  const current = drafts[clientId];
  if (!current) {
    return drafts;
  }
  return { ...drafts, [clientId]: { ...current, ...patch } };
};

/** Put one draft back to what the backend prepared. Every other draft is untouched. */
export const resetPreviewDraft = (
  drafts: PreviewDraftMap,
  item: EscalationPreviewItem
): PreviewDraftMap => {
  if (!drafts[item.clientId]) {
    return drafts;
  }
  return { ...drafts, [item.clientId]: draftFromPreviewEmail(item.email) };
};

const isSameRecipients = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

/** Has this draft been changed from the response? Order counts, because recipients are ordered. */
export const isDraftDirty = (
  draft: SendEmailDraft,
  item: EscalationPreviewItem
): boolean => {
  const original = item.email;
  return (
    draft.subject !== original.subject
    || draft.body !== original.body
    || !isSameRecipients(draft.to, original.to)
    || !isSameRecipients(draft.cc, original.cc)
    || !isSameRecipients(draft.bcc, original.bcc)
  );
};

export const setPreviewStatus = (
  statuses: PreviewStatusMap,
  clientId: string,
  status: PreviewSendStatus
): PreviewStatusMap => {
  if (!statuses[clientId]) {
    return statuses;
  }
  return { ...statuses, [clientId]: status };
};

/**
 * May this item be sent right now?
 *
 * `sent` is excluded so the same email cannot be sent twice in one session, and `sending` so a
 * double click cannot become a double request. There is no automatic retry anywhere: after a
 * `failed` the reader decides.
 */
export const canSendPreviewItem = (status: PreviewSendStatus | undefined): boolean =>
  status !== "sending" && status !== "sent";
