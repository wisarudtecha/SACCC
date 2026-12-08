// src/core/utils/messageTemplate.ts
//
// Reads the BFF's JSON payloads for the MessageTemplate root into the UI model.
//
// Why this exists: both the list and the by-id operations declare `data` as the
// generic `JSON` scalar, so the schema cannot tell us the record's field names
// (see src/core/types/messageTemplate.ts; the shape was confirmed against staging
// on 2026-12-08). These helpers are the one place that turns an untyped payload
// into `MessageTemplate`, so a renamed or absent field degrades to a blank
// cell / skipped row instead of a runtime crash.
//
// They never rewrite the template text: `body` is copied verbatim so HTML and
// placeholder syntax (`{{caseId}}`) reach the editor exactly as stored.

import type { MessageTemplate } from "@/core/types/messageTemplate";

const readText = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * One list row / by-id payload -> `MessageTemplate`, or null when there is no id
 * to key the row's actions on.
 *
 * The backend's key is `msgId` - verified for both the list row and the by-id
 * record; `id` is accepted only as the request side's spelling (`GetIdInput.id`).
 * `fallbackId` covers a by-id payload that omits the key entirely, so a loaded
 * record never leaves the editor permanently disabled.
 */
export const toMessageTemplate = (raw: unknown, fallbackId?: string): MessageTemplate | null => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const id = readText(record.msgId) || readText(record.id) || readText(fallbackId);
  if (!id) {
    return null;
  }

  return {
    id,
    name: readText(record.name),
    type: readText(record.type),
    body: readText(record.body),
    // Strict boolean: the BFF returns a real Boolean, and a stray "true" string
    // must not be rendered as Active.
    active: record.active === true
  };
};

/** `GetMessageTemplateLists` payload -> rows. Non-rows are dropped, never invented. */
export const toMessageTemplateList = (raw: unknown): MessageTemplate[] => {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map(row => toMessageTemplate(row))
    .filter((template): template is MessageTemplate => template !== null);
};

export interface MessageTemplateListTotals {
  totalFiltered: number;
  totalPage: number;
}

const readCount = (value: unknown, fallback: number): number => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.floor(numeric) : fallback;
};

/**
 * Pagination totals from the list envelope.
 *
 * `normalizeToApiResponse` substitutes `totalPage: 1` and `totalFiltered: 0` when
 * the server omits them, so a page count of 1 is ambiguous. Taking the larger of
 * the reported page count and the count derived from `totalFiltered` keeps paging
 * usable in that case; when the server reports coherent values the two agree.
 */
export const readMessageTemplateListTotals = (
  response: { totalFiltered?: unknown; totalPage?: unknown } | null | undefined,
  pageSize: number
): MessageTemplateListTotals => {
  const totalFiltered = readCount(response?.totalFiltered, 0);
  const derivedTotalPage = pageSize > 0 ? Math.ceil(totalFiltered / pageSize) : 1;
  const reportedTotalPage = readCount(response?.totalPage, derivedTotalPage);

  return {
    totalFiltered,
    totalPage: Math.max(reportedTotalPage, derivedTotalPage, 1)
  };
};
