// /src/cms/utils/storeImportResponse.ts
/**
 * Reads the counts out of an ImportStore response.
 *
 * The contract is confirmed from a real import (2026-12-04):
 *
 *   data: { Store: { ImportStore: { status: "0", msg: "Success", desc: "",
 *     data: { total: 1, created: 0, updated: 1, skipped: 0, failed: 0,
 *             areaMatched: 1, dryRun: false, issues: [] } } } }
 *
 * `hybridBaseQuery` hands the caller the inner `{ status, msg, data, desc }`, so
 * `useStoreImportDefinition`'s `mapResult` passes `response.data` in here.
 *
 * Three rules, all of them about not inventing a number:
 *   - a count the server did not send stays ABSENT and renders as a dash;
 *   - a 0 is shown when the server itself sent 0, because that is a real measurement;
 *   - `dryRun` and `issues` are three-state: missing != false, missing != empty.
 */
import type {
  StoreImportCountField,
  StoreImportCounts,
  StoreImportReport
} from "@/cms/types/storeImport";

/**
 * Which response field holds each count.
 *
 * An identity table today - the confirmed wire names ARE these names. It exists for
 * the same reasons Area keeps one: a backend rename becomes one line here instead of
 * a change in the panel, and the adapter can only ever read fields it was told about
 * (anything else in `data` is ignored rather than rendered).
 */
const STORE_IMPORT_COUNT_FIELDS: Record<StoreImportCountField, string> = {
  total: "total",
  created: "created",
  updated: "updated",
  skipped: "skipped",
  failed: "failed",
  areaMatched: "areaMatched"
};

/**
 * Rendered in this order, and the fields the adapter is allowed to read.
 *
 * `total` first because it is the denominator every other figure is read against;
 * `areaMatched` last because it answers a different question ("did each row find its
 * district?") from the other five.
 */
export const STORE_IMPORT_COUNT_FIELD_ORDER: readonly StoreImportCountField[] = [
  "total",
  "created",
  "updated",
  "skipped",
  "failed",
  "areaMatched"
];

/**
 * A count, or `undefined` when the value is not one.
 *
 * Numeric strings are accepted because this BFF routinely sends numbers as strings in
 * other payloads (`status: "0"` right next to these). Anything else - "", null, "n/a",
 * NaN, Infinity - is dropped rather than coerced to 0, so a reported total never
 * becomes a fake zero.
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

/**
 * `dryRun` as a three-state flag.
 *
 * Only a real boolean counts. A missing value stays `null` and is rendered as "the
 * server did not say" - treating it as `false` would announce a simulation as a
 * completed import, which is the one mistake this panel must not make.
 */
const readDryRun = (record: Record<string, unknown>): boolean | null =>
  typeof record.dryRun === "boolean" ? record.dryRun : null;

/**
 * How many entries the server listed in `issues`, or `null` when it sent no array.
 *
 * Only the LENGTH is read. The element shape of `issues` is unconfirmed - the sample
 * response carried an empty array - and naming its fields would put invented detail on
 * screen. `null` (no array) and `0` (an empty array) are kept apart for the same reason
 * `dryRun` is three-state: "reported none" is not "did not report".
 */
const readIssuesCount = (record: Record<string, unknown>): number | null =>
  Array.isArray(record.issues) ? record.issues.length : null;

/**
 * The response payload mapped to what the panel shows, or `null` when there is nothing.
 *
 * `null` means "state success generically": not an object, or none of the count fields
 * came back with a usable value AND there is neither a dry-run flag nor an issues list.
 * The caller must never read `null` as "zero rows".
 */
export const buildStoreImportReport = (payload: unknown): StoreImportReport | null => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const counts: StoreImportCounts = {};

  for (const field of STORE_IMPORT_COUNT_FIELD_ORDER) {
    const value = toCount(record[STORE_IMPORT_COUNT_FIELDS[field]]);
    if (value !== undefined) {
      counts[field] = value;
    }
  }

  const issuesCount = readIssuesCount(record);
  const dryRun = readDryRun(record);

  if (Object.keys(counts).length === 0 && issuesCount === null && dryRun === null) {
    return null;
  }

  return { counts, issuesCount, dryRun };
};
