// src/cms/utils/caseEscalationPreview.ts
//
// Turns a `GetCaseEscalationPreview` answer into the rows the send screen holds, and — the part
// that decides whether the screen lies to the reader — separates "the backend prepared nothing"
// from "the read failed".
//
// THE ENVELOPE IS CHECKED FIRST. The BFF answers a rejected call with HTTP 200 and
// `{ status: "401", msg: "Unauthorized", data: null }` (measured on staging), and the shared
// classifier calls that `"unknown"`, so `hybridBaseQuery` fulfils it. `normalizeToApiResponse` then
// coerces `data: null` into `[]`. A screen that read the payload alone would show "no escalation
// email is configured for this case" over a rejected read. `hasHttpStyleEnvelopeFailure` promotes
// those HTTP-style codes to a real failure, so this reader returns `null` (→ error state) and only
// a genuinely empty collection returns `[]` (→ empty state).
//
// THE ROW SHAPE IS NOT IN THE SCHEMA. `data` is the generic `JSON` scalar, so the fields below were
// measured against the captured payload. Two rules follow:
//   - a field is read only if it is one this feature uses. `level`, `type`, `msgId`, `orgId`,
//     `channel` and `caseId` are in the payload and are deliberately NOT copied onto the model: the
//     backend cannot supply a level, so deriving one from the array index would invent a fact.
//   - `body` is copied VERBATIM. The contract says the preview body is HTML and the backend has
//     already resolved placeholder values; converting it here (escaping, re-wrapping, prettifying)
//     would double-encode content the recipient is meant to see.
import { hasHttpStyleEnvelopeFailure } from "@/core/utils/httpEnvelopeFailure";
import { readCaseMessageFailureMessage } from "@/cms/utils/caseMessageResponse";
import type {
  EscalationPreviewEmail,
  EscalationPreviewItem
} from "@/cms/types/caseEscalationSend";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const readText = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * A recipient list, normalised to the shape the send input requires.
 *
 * `[String!]!` for `to` and `[String!]` for `cc`/`bcc`: the request needs arrays, so a missing,
 * null or non-array value becomes `[]`, and blanks are dropped so an empty entry cannot be sent as
 * an address.
 */
const readRecipients = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
};

/** The email inside one preview row, or `null` when the row carries nothing usable. */
const readPreviewEmail = (value: unknown): EscalationPreviewEmail | null => {
  if (!isRecord(value)) {
    return null;
  }
  return {
    to: readRecipients(value.to),
    cc: readRecipients(value.cc),
    bcc: readRecipients(value.bcc),
    subject: readText(value.subject),
    body: readText(value.body)
  };
};

/**
 * The preview collection, or `null` when the read failed.
 *
 * Order is the backend's and is preserved: it is the only ordering the frontend was promised, and
 * the `index` labels it renders are positions in that order, not escalation levels.
 */
export const readCaseEscalationPreview = (response: unknown): EscalationPreviewItem[] | null => {
  if (hasHttpStyleEnvelopeFailure(response) || !isRecord(response)) {
    return null;
  }

  const payload = response.data;
  // A successful read with nothing prepared: an empty collection, not a failure.
  if (payload === null || payload === undefined) {
    return [];
  }
  if (!Array.isArray(payload)) {
    // Neither a failure envelope nor a collection: nothing trustworthy to render.
    return null;
  }

  const items: EscalationPreviewItem[] = [];
  for (const row of payload) {
    if (!isRecord(row)) {
      continue;
    }
    const email = readPreviewEmail(row.email);
    if (email === null) {
      // No email in the row: there is nothing to select or send, so it is not shown. Numbering
      // stays contiguous over what IS shown, which is why the index comes from `items.length`.
      continue;
    }
    items.push({ clientId: `preview-${items.length + 1}`, index: items.length + 1, email });
  }

  return items;
};

/**
 * The server's own wording for a rejected read.
 *
 * Delegates to the message-history reader because the ordering question has one answer and it is
 * already recorded there: on this envelope `msg` is the sentence ("Unauthorized") and `desc` is the
 * detail ("Missing Authorization header"). `readHttpStyleFailureMessage` prefers `desc`, which would
 * put the detail in the error state and hide the reason.
 */
export const readCaseEscalationPreviewFailureMessage = readCaseMessageFailureMessage;
