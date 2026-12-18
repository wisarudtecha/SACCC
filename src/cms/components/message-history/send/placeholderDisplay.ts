// src/cms/components/message-history/send/placeholderDisplay.ts
//
// What a `{{token}}` looks like INSIDE the send screen.
//
// The rest of the product draws a token as its translated label, because an admin configuring a
// template has no case to read it against. This screen is different: it belongs to ONE case, and the
// reader is deciding whether to send that case's email — so a badge that says "Case number" hides the
// very thing they are checking. Where the frontend genuinely knows the value for this case, the badge
// shows the value; where it does not, the label is the only honest thing left (inventing a value
// would be worse than a label), and the wire format `{{key}}` is never shown anywhere.
//
// The document is untouched either way: this module produces a DISPLAY map and a text projection. The
// HTML and the plain text that go to the backend still carry the literal tokens, and the backend
// substitutes them at send time.
import type { EmailPlaceholder } from "@/core/types/emailPlaceholder";

/**
 * Keys whose value is the case id.
 *
 * The backend namespaces its keys (`case.id`, `cms.case.id`, possibly `crm.case.id`), and the exact
 * namespace differs per module, so the test is on the LAST SEGMENT: a key ending in `id` (or equal to
 * it) is the case's own identifier. That is the one value this screen always has, in both entry
 * points, without a second request.
 */
const CASE_ID_KEY = /(^|\.)id$/;

/**
 * The map the chip renderers take.
 *
 * `labels` is `{{key}}` -> label (the shared, translated map) and `extraValues` is whatever a caller
 * can resolve beyond the case id (kept for a caller that already holds case fields). Values win over
 * labels, exactly as the reader expects on this screen.
 */
export const buildTokenDisplayMap = (
  labels: Readonly<Record<string, string>>,
  placeholders: readonly EmailPlaceholder[],
  caseId: string,
  extraValues: Readonly<Record<string, string>> = {}
): Record<string, string> => {
  const display: Record<string, string> = { ...labels };
  const knownCaseId = caseId.trim();
  for (const placeholder of placeholders) {
    // A caller-supplied value may be keyed by the full backend key (`cms.case.id`) or by its last
    // segment (`id`), because the case record is addressed by field name, not by token.
    const override = extraValues[placeholder.key]
      ?? extraValues[placeholder.key.split(".").pop() ?? placeholder.key]
      ?? (CASE_ID_KEY.test(placeholder.key) && knownCaseId !== "" ? knownCaseId : undefined);
    if (override !== undefined && override.trim() !== "") {
      display[placeholder.key] = override;
    }
  }
  // A caller may also supply a value for a key the payload did not list.
  for (const [key, value] of Object.entries(extraValues)) {
    if (value.trim() !== "") {
      display[key] = value;
    }
  }
  // The case-id rule also applies to keys the payload did not enumerate: a template or a subject can
  // carry `{{something.id}}` for a field this tenant's placeholder list does not mention, and the
  // reader should still see the case number rather than a raw token.
  if (knownCaseId !== "") {
    for (const key of Object.keys(display)) {
      if (CASE_ID_KEY.test(key) && !extraValues[key]) {
        display[key] = knownCaseId;
      }
    }
  }
  return display;
};

export const TOKEN_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

/**
 * The same substitution, for a field that is plain text rather than a chip (the confirmation's
 * subject line). An unknown token keeps its label; a token with no label either is left as-is, which
 * is visibly odd rather than silently wrong.
 */
export const resolveTokenTextForDisplay = (
  text: string,
  display: Readonly<Record<string, string>>,
  /** Fallback for a key that ends in `id` and is not in `display` at all. */
  caseId?: string
): string =>
  text.replace(TOKEN_PATTERN, (match, key: string) => {
    const known = display[key];
    if (known !== undefined && known.trim() !== "") {
      return known;
    }
    const fallback = caseId?.trim() ?? "";
    if (fallback !== "" && CASE_ID_KEY.test(key)) {
      return fallback;
    }
    return match;
  });
