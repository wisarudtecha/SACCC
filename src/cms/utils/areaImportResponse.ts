// /src/cms/utils/areaImportResponse.ts
/**
 * Reads the counts out of an ImportArea response.
 *
 * The contract is now confirmed from a real import that created nothing - 1 row
 * read, one skip recorded at every level - which came back on the GraphQL
 * transport as:
 *
 *   data: { Area: { ImportArea: { status: "0", msg: "Success", desc: "",
 *     data: { countriesCreated, countriesSkipped, districtsCreated,
 *             districtsSkipped, dryRun, provincesCreated, provincesSkipped,
 *             rowsParsed, rowsSkippedBadDist, rowsSkippedDupDist } } } }
 *
 * `hybridBaseQuery` hands the caller the inner `{ status, msg, data, desc }`, so
 * the counts are read from `response.data` (`useAreaImport` already does that).
 * Nine counters, one per number the server sends: a summary that merged them
 * would have to invent an aggregate.
 *
 * A value the server did not send stays out of the result, and `null` still means
 * "nothing to show" - the dialog then states a plain success. A 0 is shown when
 * the server itself sent 0, because that is a real measurement.
 */
import type {
  AreaImportSummary,
  AreaImportSummaryField,
  AreaImportSummaryFieldMap
} from "@/cms/types/areaImport";

/**
 * Which response field holds each count.
 *
 * Confirmed 2026-12-03 against a real ImportArea response; the names are the wire
 * names, so this table is an identity now. It is kept as a table rather than read
 * straight off the field id so a backend rename is one line here instead of a
 * change in the panel, and so the adapter can only ever read fields it was told
 * about.
 *
 * `dryRun` is a boolean and deliberately absent: this dialog never requests a dry
 * run, so the server always answers `false`. If a preview mode is added, it needs
 * its own treatment - a preview imports nothing, and showing its counts as
 * "created" would claim work the server did not do.
 */
export const AREA_IMPORT_SUMMARY_FIELDS: AreaImportSummaryFieldMap = {
  rowsParsed: "rowsParsed",
  countriesCreated: "countriesCreated",
  countriesSkipped: "countriesSkipped",
  provincesCreated: "provincesCreated",
  provincesSkipped: "provincesSkipped",
  districtsCreated: "districtsCreated",
  districtsSkipped: "districtsSkipped",
  rowsSkippedBadDist: "rowsSkippedBadDist",
  rowsSkippedDupDist: "rowsSkippedDupDist"
};

/** Rendered in this order; also the fields the adapter is allowed to read. */
export const AREA_IMPORT_SUMMARY_FIELD_ORDER: readonly AreaImportSummaryField[] = [
  "rowsParsed",
  "countriesCreated",
  "countriesSkipped",
  "provincesCreated",
  "provincesSkipped",
  "districtsCreated",
  "districtsSkipped",
  "rowsSkippedBadDist",
  "rowsSkippedDupDist"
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
 * `null` means "nothing to show" - the payload is not an object, or none of the
 * configured fields came back with a usable value. The caller must treat `null` as
 * "state success generically", not as "zero rows".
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
