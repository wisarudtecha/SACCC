// src/cms/utils/caseMessageResponse.ts
//
// Turns a CaseMessageHistory response into the shapes the screens use, and — just as
// importantly — distinguishes "the server returned nothing" from "the read failed".
//
// WHY THE ENVELOPE IS CHECKED FIRST, NOT THE PAYLOAD
// -------------------------------------------------
// Two coercions meet here and both point the wrong way:
//   - `normalizeToApiResponse` replaces a null payload with `[]`, and `Boolean([])` is true;
//   - `readEnvelopeStatus` calls the BFF's HTTP-style codes ("401", …) `"unknown"`, not
//     `"failure"`, so `hybridBaseQuery` fulfils and `.unwrap()` resolves.
// A list screen that trusted the payload would therefore render "no messages yet" over a
// rejected read — the failure mode recorded against Case Escalation. `hasHttpStyleEnvelopeFailure`
// is the shared promotion of those codes, so it decides here too: a failed read returns `null`
// (the caller shows an error), while a genuinely empty array returns an empty PAGE (the caller
// shows the empty state).
//
// The record shape is not in the schema (`data` is the generic `JSON` scalar). Everything below
// is measured against the captured payload in `src/core/mocks/messageHistoryCURL.sh`, which
// contains `to: null`, `cc: null`, `bcc: null` and `body: ""` on real rows.
//
// INBOUND AND OUTBOUND SHARE THIS STRUCTURE. The captured payload covers the outbound pair, and
// the backend has confirmed the inbound operations answer with the same shape — which is why there
// is one model and one set of readers here rather than two. `scripts/probe-message-history.mjs`
// measures that per environment (it compares field names and types between the two directions and
// prints no values, because rows carry personal data).
//
// A refused read measured on 2026-12-18 comes back as `status: "401"`, `msg: "Unauthorized"` and
// `currentPage`/`pageSize`/`totalFiltered`/`totalPage` of `null` — caught by the envelope check
// above, and the null counts fall back through `readCount`.
import { hasHttpStyleEnvelopeFailure } from "@/core/utils/httpEnvelopeFailure";
import type {
  CaseMessageContent,
  CaseMessageHistoryItem,
  CaseMessageListPage
} from "@/cms/types/caseMessage";

const DEFAULT_PAGE_SIZE = 10;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const readString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

/** `""` and `"  "` both mean "not supplied" for a display field. */
const readNullableString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

/** A recipient list is `string[]` or `null` — never `[]`-for-missing, never a bare string. */
const readRecipients = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map(entry => entry.trim())
    .filter(entry => entry !== "");
};

const readCount = (value: unknown, fallback: number): number => {
  const numeric = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim() !== ""
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback;
};

const readStatus = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const EMPTY_CONTENT: CaseMessageContent = {
  from: null,
  to: null,
  cc: null,
  bcc: null,
  subject: "",
  body: ""
};

const readContent = (value: unknown): CaseMessageContent => {
  if (!isRecord(value)) {
    return { ...EMPTY_CONTENT };
  }
  return {
    from: readNullableString(value.from),
    to: readRecipients(value.to),
    cc: readRecipients(value.cc),
    bcc: readRecipients(value.bcc),
    subject: readString(value.subject),
    // Preserved verbatim: the body may be HTML or plain text, and it is never rewritten here.
    body: readString(value.body)
  };
};

/**
 * `description` is carried in the Sent response body. Confirmed against the outbound ById payload
 * (2026-12-22): it is a top-level string on the record alongside `status` (e.g. the SMTP failure
 * reason for status 2). Reading `data.description` as a fallback keeps a nested payload working
 * the same way. Blank and non-string values become `""`.
 */
const readDescription = (record: Record<string, unknown>): string => {
  const direct = readNullableString(record.description);
  if (direct !== null) {
    return direct;
  }
  if (isRecord(record.data)) {
    return readNullableString(record.data.description) ?? "";
  }
  return "";
};

/**
 * The gate every row must pass: a message is identified by its UUID, so a row without one
 * cannot be opened and is not rendered. Deliberately narrow — everything else is normalised.
 */
export const isCaseMessageHistoryItem = (value: unknown): value is CaseMessageHistoryItem =>
  isRecord(value)
  && typeof value.id === "string"
  && value.id.trim() !== "";

/** Normalise one row (list row or ById payload). `null` when it has no usable id. */
export const normalizeCaseMessage = (value: unknown): CaseMessageHistoryItem | null => {
  if (!isCaseMessageHistoryItem(value)) {
    return null;
  }
  const record = value as unknown as Record<string, unknown>;
  return {
    id: (record.id as string).trim(),
    caseId: readString(record.caseId),
    channel: readString(record.channel),
    direction: readString(record.direction),
    source: readString(record.source),
    status: readStatus(record.status),
    description: readDescription(record),
    parentMessageId: readNullableString(record.parentMessageId),
    createdAt: readString(record.createdAt),
    data: readContent(record.data)
  };
};

/**
 * A List response, or `null` when the read failed.
 *
 * `null` is reserved for failure on purpose: an empty page with `totalFiltered: 0` is a real
 * answer ("this case has no inbound email yet") and must not be confused with it.
 */
export const readCaseMessageListPage = (response: unknown): CaseMessageListPage | null => {
  if (hasHttpStyleEnvelopeFailure(response) || !isRecord(response)) {
    return null;
  }
  if (!Array.isArray(response.data)) {
    // Neither a failure envelope nor a list payload: nothing trustworthy to render.
    return null;
  }

  const items = response.data
    .map(normalizeCaseMessage)
    .filter((item): item is CaseMessageHistoryItem => item !== null);

  const pageSize = readCount(response.pageSize, DEFAULT_PAGE_SIZE);
  const effectivePageSize = pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE;
  const totalFiltered = readCount(response.totalFiltered, items.length);

  return {
    items,
    currentPage: Math.max(1, readCount(response.currentPage, 1)),
    pageSize: effectivePageSize,
    totalFiltered,
    totalPage: Math.max(1, readCount(response.totalPage, Math.ceil(totalFiltered / effectivePageSize) || 1))
  };
};

/** The ById payload: the message as the server sees it, or `null` when it could not be read. */
export const readCaseMessageRecord = (response: unknown): CaseMessageHistoryItem | null => {
  if (hasHttpStyleEnvelopeFailure(response) || !isRecord(response)) {
    return null;
  }
  if (Array.isArray(response.data)) {
    return null;
  }
  return normalizeCaseMessage(response.data);
};

/**
 * The server's own wording for a rejected read, for the error state. `""` when it said nothing.
 *
 * Deliberately NOT `readHttpStyleFailureMessage`: that helper's order is `message, desc, msg`,
 * which is right for the REST `{message}` bodies it was written for and wrong for this envelope.
 * Measured on the BFF's unauthenticated answer —
 * `{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }` —
 * where `desc` is the DETAIL and `msg` is the sentence the user needs. Changing the shared
 * helper instead would move that behaviour under every other screen that reads it.
 */
export const readCaseMessageFailureMessage = (response: unknown): string => {
  if (!isRecord(response)) {
    return "";
  }
  for (const candidate of [response.msg, response.message, response.desc]) {
    if (typeof candidate === "string" && candidate.trim() !== "") {
      return candidate.trim();
    }
  }
  return "";
};
