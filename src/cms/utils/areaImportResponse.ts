// /src/cms/utils/areaImportResponse.ts
/**
 * Reads the counts out of an ImportArea response - when there are any to read.
 *
 * There is no confirmed ImportArea contract in this repository (the area mocks
 * carry the CRUD and tree endpoints only), so the field names below are a
 * placeholder table that is empty on purpose. While it is empty this returns
 * `null`, and the import dialog reports a plain success. That is the honest
 * outcome: inventing counts would print "0 imported" over an import that may well
 * have imported thousands of rows, and a zero reads like a measurement.
 *
 * To wire a real contract in: fill the names in AREA_IMPORT_SUMMARY_FIELDS. No
 * other file changes.
 */
import type {
  AreaImportSummary,
  AreaImportSummaryField,
  AreaImportSummaryFieldMap
} from "@/cms/types/areaImport";

/**
 * Which response field holds each count.
 *
 * TODO(API contract): fill in once ImportArea's response is confirmed, e.g.
 *   total: "...", created: "...", updated: "...", skipped: "...", failed: "..."
 * Leaving a field out simply means that count is never shown.
 */
export const AREA_IMPORT_SUMMARY_FIELDS: AreaImportSummaryFieldMap = {};

/** Rendered in this order; also the fields the adapter is allowed to read. */
export const AREA_IMPORT_SUMMARY_FIELD_ORDER: readonly AreaImportSummaryField[] = [
  "total",
  "created",
  "updated",
  "skipped",
  "failed"
];

/**
 * A count, or `undefined` when the value is not one.
 *
 * Numeric strings are accepted because JSON payloads from this BFF routinely
 * carry numbers as strings. Anything else - "", null, "n/a", NaN, Infinity - is
 * dropped rather than coerced to 0, so a reported total never becomes a fake zero.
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
 * The response payload mapped to the counts the dialog can show.
 *
 * `null` means "nothing to show" - either no field is configured yet, the payload
 * is not an object, or none of the configured fields came back with a usable
 * value. The caller must treat `null` as "state success generically", not as
 * "zero rows".
 */
export const mapAreaImportSummary = (
  payload: unknown,
  fields: AreaImportSummaryFieldMap = AREA_IMPORT_SUMMARY_FIELDS
): AreaImportSummary | null => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const summary: AreaImportSummary = {};

  for (const field of AREA_IMPORT_SUMMARY_FIELD_ORDER) {
    const sourceKey = fields[field];
    if (!sourceKey) {
      continue;
    }

    const value = toCount(record[sourceKey]);
    if (value !== undefined) {
      summary[field] = value;
    }
  }

  return Object.keys(summary).length > 0 ? summary : null;
};
