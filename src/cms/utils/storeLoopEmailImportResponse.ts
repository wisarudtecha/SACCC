// /src/cms/utils/storeLoopEmailImportResponse.ts
/**
 * Reads the counts and the issue list out of a BulkUpdateStoreEmail response.
 *
 * The contract is confirmed from the mock's own response sample
 * (`src/cms/mocks/storeCURL.sh`) and the schema (2026-12-04):
 *
 *   data: { Store: { BulkUpdateStoreEmail: { status: "0", msg: "Success", desc: "",
 *     data: { total: 2492, updated: 2371, notFound: 121, failed: 0, dryRun: false,
 *             issues: [{ row, distId, status, error }, ...] } } } }
 *
 * `hybridBaseQuery` hands the caller the inner `{ status, msg, data, desc }`, so
 * `useLoopEmailImportDefinition`'s `mapResult` passes `response.data` in here.
 *
 * The same three rules as the roster import apply, plus one of its own:
 *   - a count the server did not send stays ABSENT and renders as a dash;
 *   - a 0 the server sent is shown, because it is a measurement;
 *   - `dryRun` and `issues` are three-state (missing != false/null);
 *   - `notFound` is NOT folded into `failed`: "there is no store with that district"
 *     is a missing target, not a broken row, and the two are fixed by different people.
 */
import type {
  StoreLoopEmailCountField,
  StoreLoopEmailCounts,
  StoreLoopEmailImportReport,
  StoreLoopEmailIssue
} from "@/cms/types/storeLoopEmailImport";

/**
 * Which response field holds each count.
 *
 * An identity table today - the confirmed wire names ARE these names. It exists so a
 * backend rename is one line here instead of a change in the panel, and so the adapter
 * can only ever read fields it was told about.
 */
const LOOP_EMAIL_COUNT_FIELDS: Record<StoreLoopEmailCountField, string> = {
  total: "total",
  updated: "updated",
  notFound: "notFound",
  failed: "failed"
};

/**
 * Rendered in this order: the denominator, the write, then the two ways a row was not
 * applied.
 */
export const LOOP_EMAIL_COUNT_FIELD_ORDER: readonly StoreLoopEmailCountField[] = [
  "total",
  "updated",
  "notFound",
  "failed"
];

/**
 * A count, or `undefined` when the value is not one.
 *
 * Numeric strings are accepted (this BFF sends `status: "0"` beside plain numbers), and
 * anything else - "", null, "n/a", NaN, Infinity - is dropped rather than coerced to 0.
 */
const toCount = (value: unknown): number | undefined => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
};

/** A trimmed non-empty string, or undefined. */
const toText = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

/**
 * `dryRun` as a three-state flag. Only a real boolean counts.
 */
const readDryRun = (record: Record<string, unknown>): boolean | null =>
  typeof record.dryRun === "boolean" ? record.dryRun : null;

/**
 * The `issues` array, parsed entry by entry, or `null` when the server sent no array.
 *
 * An entry is kept when any of its four fields is usable, so a row number alone is still
 * reported. `null` (no array) and `[]` (an empty array) stay distinct for the same
 * reason the roster import keeps them apart.
 */
const readIssues = (record: Record<string, unknown>): StoreLoopEmailIssue[] | null => {
  if (!Array.isArray(record.issues)) {
    return null;
  }

  const issues: StoreLoopEmailIssue[] = [];

  for (const entry of record.issues) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const candidate = entry as Record<string, unknown>;
    const issue: StoreLoopEmailIssue = {};
    const row = toCount(candidate.row);
    const distId = toText(candidate.distId);
    const status = toText(candidate.status);
    const error = toText(candidate.error);

    if (row !== undefined && Number.isInteger(row) && row >= 0) {
      issue.row = row;
    }
    if (distId) {
      issue.distId = distId;
    }
    if (status) {
      issue.status = status;
    }
    if (error) {
      issue.error = error;
    }

    if (Object.keys(issue).length > 0) {
      issues.push(issue);
    }
  }

  return issues;
};

/**
 * The response payload mapped to what the panel shows, or `null` when there is nothing.
 *
 * `null` means "state success generically": not an object, or no usable count plus
 * neither a dry-run flag nor an issues array. The caller must never read `null` as
 * "zero rows".
 */
export const buildLoopEmailImportReport = (
  payload: unknown
): StoreLoopEmailImportReport | null => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const counts: StoreLoopEmailCounts = {};

  for (const field of LOOP_EMAIL_COUNT_FIELD_ORDER) {
    const value = toCount(record[LOOP_EMAIL_COUNT_FIELDS[field]]);
    if (value !== undefined) {
      counts[field] = value;
    }
  }

  const issues = readIssues(record);
  const dryRun = readDryRun(record);

  if (Object.keys(counts).length === 0 && issues === null && dryRun === null) {
    return null;
  }

  return { counts, issues, dryRun };
};
