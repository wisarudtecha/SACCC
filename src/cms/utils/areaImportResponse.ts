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
 * the counts are read from `response.data` (`useAreaImportDefinition` + `mapResult` already hand it over).
 * Nine counters, one per number the server sends: a summary that merged them
 * would have to invent an aggregate.
 *
 * A value the server did not send stays out of the result, and `null` still means
 * "nothing to show" - the dialog then states a plain success. A 0 is shown when
 * the server itself sent 0, because that is a real measurement.
 *
 * The panel leads with ROW outcomes (created / already on record / not imported),
 * which the backend does not report directly - see deriveAreaImportRowTotals for
 * how they are derived and why the country/province counters are not part of it.
 */
import type {
  AreaImportReport,
  AreaImportRowTotals,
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

/**
 * `dryRun` as a three-state flag.
 *
 * Only a real boolean counts. A missing value stays `null` and is rendered as
 * "the server did not say" - treating it as `false` would announce a simulation as
 * a completed import, which is the one mistake this panel must not make.
 */
const readDryRun = (record: Record<string, unknown>): boolean | null => {
  const value = record.dryRun;
  return typeof value === "boolean" ? value : null;
};

const sumOf = (...values: (number | undefined)[]): number | undefined =>
  // Any missing input makes the sum meaningless rather than smaller: "failed = 18"
  // read off one of two skip reasons would look like a measurement of both.
  values.every(value => value !== undefined)
    ? values.reduce<number>((total, value) => total + (value as number), 0)
    : undefined;

const add = (a: number | undefined, b: number | undefined): number | undefined =>
  a !== undefined && b !== undefined ? a + b : undefined;

/**
 * Bare acknowledgements this BFF answers with, in the `msg` field.
 *
 * An import that succeeds returns `msg: "Success"`, which is not a sentence and not
 * localized - printed under a Thai heading it reads like an unfinished screen. When
 * the server's message is one of these, the dialog's own translated sentence is
 * used instead; anything with actual content is passed through untouched.
 */
const GENERIC_SUCCESS_TOKENS = ["success", "ok", "succeeded", "true", "done"];

/** The server's success wording when it says something, the localized one otherwise. */
export const pickAreaImportSuccessMessage = (
  serverMessage: string,
  fallback: string
): string => {
  const trimmed = serverMessage.trim();

  if (!trimmed || GENERIC_SUCCESS_TOKENS.includes(trimmed.toLowerCase())) {
    return fallback;
  }

  return serverMessage;
};

/**
 * Turns the per-level record counts into the row outcomes the panel leads with.
 *
 * The mapping rests on one property of the file format: a row is one district,
 * carrying its country and province with it. So
 *   - a row that inserted a district  -> `districtsCreated`
 *   - a row whose district exists     -> `districtsSkipped` (nothing was written)
 *   - a row the server could not use  -> rowsSkippedBadDist + rowsSkippedDupDist
 * and `rowsParsed` is the denominator.
 *
 * Country and province counts are deliberately NOT used for this: one country is
 * shared by hundreds of rows, so those are record counts, not row counts, and
 * adding them would inflate the total by an arbitrary multiple.
 *
 * There is no "updated" row in the wire response. The operation inserts or skips;
 * a record already on record is never edited. The panel nevertheless labels the
 * skipped-existing figure "Updated" - that is the vocabulary an import summary is
 * read in - so the hint and the note under the tiles say plainly that nothing is
 * overwritten. If a real update path is ever added, this function is not the place
 * to fold it in: it would need its own counter, because a skip is not a write.
 */
export const deriveAreaImportRowTotals = (counts: AreaImportSummary): AreaImportRowTotals => {
  const created = counts.districtsCreated;
  const existing = counts.districtsSkipped;
  const failed = sumOf(counts.rowsSkippedBadDist, counts.rowsSkippedDupDist);
  const succeeded = add(created, existing);
  const parsed = counts.rowsParsed;

  // Assigned one at a time rather than returned in a literal with undefined values:
  // an absent figure must be an ABSENT KEY, so `"failed" in rows` answers "did the
  // server give us enough to compute this?" - which is what the panel checks before
  // it renders a dash.
  const rows: AreaImportRowTotals = {};

  if (created !== undefined) {
    rows.created = created;
  }
  if (existing !== undefined) {
    rows.existing = existing;
  }
  if (failed !== undefined) {
    rows.failed = failed;
  }
  if (succeeded !== undefined) {
    rows.succeeded = succeeded;
  }
  if (parsed !== undefined) {
    rows.parsed = parsed;
  }

  return rows;
};

/**
 * The whole result panel payload, or `null` when the response carried neither
 * counts nor a dry-run flag - in which case the dialog states a plain success.
 */
export const buildAreaImportReport = (payload: unknown): AreaImportReport | null => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const counts = mapAreaImportSummary(record) ?? {};
  const dryRun = readDryRun(record);

  if (Object.keys(counts).length === 0 && dryRun === null) {
    return null;
  }

  return { counts, rows: deriveAreaImportRowTotals(counts), dryRun };
};
