// src/cms/utils/caseBackTarget.ts
//
// Two small decisions that keep "Back" honest across two screens.
//
// 1. A case id clicked inside Message History links to the case screen with `?from=message-history`.
//    The parameter is the reader's ORIGIN, so the case screen can tell the two arrivals apart
//    without guessing from history length (which is a lie after a refresh or a deep link).
// 2. The case screen's Back then either returns to the previous entry — the Message History, still
//    holding its folder, page and open message because those live in ITS url — or keeps today's
//    behaviour of going to case assignment.

/** The value of the `from` parameter that marks a case detail opened from Message History. */
export const CASE_FROM_MESSAGE_HISTORY = "message-history";

/** The case detail url, carrying the origin marker. */
export const buildCaseDetailPath = (caseId: string): string =>
  `/cms/case/${encodeURIComponent(caseId)}?from=${CASE_FROM_MESSAGE_HISTORY}`;

/** What the case screen's Back should do, given its own query string (with or without the `?`). */
export const readCaseBackTarget = (search: string): "history" | "assignment" => {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return params.get("from") === CASE_FROM_MESSAGE_HISTORY ? "history" : "assignment";
};
