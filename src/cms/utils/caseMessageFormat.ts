// src/cms/utils/caseMessageFormat.ts
//
// Display formatting for one message. Two rules run through all of it:
//   - the payload's nullables are real (`to: null`, `cc: null`, `bcc: null` in the captured
//     rows), so every reader here returns something renderable rather than null;
//   - a value the server did not supply is shown as the neutral placeholder "-", never as a
//     blank cell and never as an invented one.
import { formatDate } from "@/core/utils/crud";
import type { CaseMessageHistoryItem } from "@/cms/types/caseMessage";

/** The neutral placeholder this module renders for "the server had nothing here". */
export const EMPTY_PLACEHOLDER = "-";

/** A value for display: the trimmed string, or the placeholder. */
export const displayOrDash = (value: string | null | undefined): string => {
  if (typeof value !== "string") {
    return EMPTY_PLACEHOLDER;
  }
  const trimmed = value.trim();
  return trimmed === "" ? EMPTY_PLACEHOLDER : trimmed;
};

/**
 * Recipients as a plain array for rendering.
 *
 * The model keeps `null` (absent) and `[]` (an explicit empty list) apart, because the API
 * does. A screen wants neither distinction — it wants rows to map over.
 */
export const readRecipientList = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map(entry => entry.trim())
    .filter(entry => entry !== "");
};

/** The first recipient — what the Sent list shows prominently. */
export const primaryRecipient = (item: CaseMessageHistoryItem): string => {
  const recipients = readRecipientList(item.data.to);
  return recipients[0] ?? EMPTY_PLACEHOLDER;
};

/** How many further recipients exist, for the "+N" indicator. Never negative. */
export const additionalRecipientCount = (item: CaseMessageHistoryItem): number =>
  Math.max(0, readRecipientList(item.data.to).length - 1);

/** The subject, or the caller's placeholder when there is none. */
export const displaySubject = (item: CaseMessageHistoryItem, placeholder: string): string => {
  const subject = item.data.subject.trim();
  return subject === "" ? placeholder : subject;
};

/**
 * `createdAt` for display.
 *
 * Delegates to the application's own formatter, which converts the UTC timestamp with `Date`
 * and follows the stored language — so no offset is added here, and a second conversion
 * cannot happen. An unparseable or absent value renders the placeholder instead of
 * "Invalid Date".
 */
export const formatMessageTimestamp = (value: string | null | undefined): string => {
  if (typeof value !== "string" || value.trim() === "") {
    return EMPTY_PLACEHOLDER;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return EMPTY_PLACEHOLDER;
  }
  const formatted = formatDate(parsed);
  return formatted.includes("Invalid") ? EMPTY_PLACEHOLDER : formatted;
};
