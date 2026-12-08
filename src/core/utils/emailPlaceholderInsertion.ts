// src/core/utils/emailPlaceholderInsertion.ts
//
// Pure text insertion for the Placeholder Selector.
//
// The rule the selector must honour: a placeholder is inserted AT THE CURSOR (or
// replaces the current selection), never appended to the end of the field and
// never replacing the whole value. Everything else — reading the caret from a
// real input, restoring focus — belongs to the component; this module is
// deliberately DOM-free so it can be unit tested and reused by the Email Body
// editor in a later phase.

export interface PlaceholderInsertionResult {
  /** The field value after insertion. */
  value: string;
  /** Where the caret should sit once the new value is rendered. */
  caret: number;
}

const clamp = (position: number, length: number): number =>
  Math.min(Math.max(position, 0), length);

/**
 * Insert `token` into `value` between `selectionStart` and `selectionEnd`.
 *
 * - Both positions are clamped to the value's length, so a stale caret (the
 *   value changed since the selection was captured) can never throw or corrupt
 *   the text.
 * - A missing (`null`/`undefined`) or non-finite `selectionStart` means "no
 *   caret" — an input that was never focused — and the token is appended, which
 *   is the only sensible place when there is nothing to insert at.
 * - `selectionEnd` before `selectionStart` is treated as a collapsed caret at
 *   `selectionStart`.
 * - An empty token is a no-op: the value is returned untouched.
 */
export const insertPlaceholderToken = (
  value: string,
  token: string,
  selectionStart?: number | null,
  selectionEnd?: number | null
): PlaceholderInsertionResult => {
  if (!token) {
    return { value, caret: clamp(selectionStart ?? value.length, value.length) };
  }

  const length = value.length;
  const start = typeof selectionStart === "number" && Number.isFinite(selectionStart)
    ? clamp(selectionStart, length)
    : length;
  const end = typeof selectionEnd === "number" && Number.isFinite(selectionEnd)
    ? clamp(selectionEnd, length)
    : start;

  const insertAt = Math.min(start, end);
  const replaceTo = Math.max(start, end);

  return {
    value: `${value.slice(0, insertAt)}${token}${value.slice(replaceTo)}`,
    caret: insertAt + token.length
  };
};
