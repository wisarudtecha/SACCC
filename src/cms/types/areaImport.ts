// /src/cms/types/areaImport.ts
/**
 * Types for Area Management's file import (Version 1 - basic import).
 *
 * The scope is deliberately narrow: pick an .xlsx/.csv file, check it is a file we
 * can send at all, upload it, and report what the backend answered. Whether the
 * rows inside it are valid is the backend's decision, so nothing here models
 * row-level or column-level problems.
 */

/**
 * The single rule an imported file broke.
 *
 * A code rather than a sentence: the checks live in `@/cms/utils/areaImportFile`
 * (no React, no i18n) and the UI owns the wording, so the same rule can be phrased
 * per language and per call site.
 */
export type AreaImportValidationErrorCode = "empty" | "extension" | "mime" | "size";

export type AreaImportValidationResult =
  | { valid: true }
  | { valid: false; code: AreaImportValidationErrorCode };

/** The front-end file rules a selection is checked against. */
export interface AreaImportFileRules {
  /** Lower-case, dot-prefixed, e.g. ".xlsx". */
  extensions: readonly string[];
  /**
   * Lower-case MIME types. An empty `File.type` passes: the browser reports the
   * OS file association, which for .csv is routinely empty or vendor-specific.
   */
  mimeTypes: readonly string[];
  maxSizeBytes: number;
}

/**
 * The count fields ImportArea reports.
 *
 * Named after the wire fields on purpose (see the confirmed response in
 * `AREA_IMPORT_SUMMARY_FIELDS`): each tile then shows exactly one number the
 * server sent. A single "created" tile would have to pick between countries,
 * provinces and districts and would print 0 for the other two levels, which reads
 * like a measurement of them.
 *
 * There is no "updated" and no "failed": the operation reports created and
 * skipped per level, plus two row-level skip reasons. A row it could not use is
 * counted, not failed.
 */
export type AreaImportSummaryField =
  | "rowsParsed"
  | "countriesCreated"
  | "countriesSkipped"
  | "provincesCreated"
  | "provincesSkipped"
  | "districtsCreated"
  | "districtsSkipped"
  | "rowsSkippedBadDist"
  | "rowsSkippedDupDist";

/**
 * What the backend reported, with absent fields genuinely absent.
 *
 * `Partial<Record<...>>` and not a record with zeros: a field the server did not
 * send must render as nothing, never as "0 rows", because a zero reads like a
 * measurement of its own.
 */
export type AreaImportSummary = Partial<Record<AreaImportSummaryField, number>>;

/**
 * How many CSV **rows** the import created, found already there, or could not use.
 *
 * The backend reports per-level record counts, not row outcomes, so these are
 * derived (see `deriveAreaImportRowTotals`). A row of this file is one district
 * with its country and province, which is what makes the district counters the row
 * counters: one district inserted per usable row, and a district already on record
 * is a row that changed nothing.
 *
 * Every value is optional and the same rule as the raw counts applies: an input
 * the server did not send leaves the derived value absent rather than summing a
 * partial picture into a number that looks complete.
 */
export interface AreaImportRowTotals {
  /** Rows that inserted a new district. */
  created?: number;
  /**
   * Rows whose district was already on record - nothing was written.
   *
   * The panel labels this "Updated" by product decision (an import summary is read
   * in Create / Update / Failed terms). The number itself is still the server's
   * `districtsSkipped`: a record that already existed and was left untouched. The
   * label must never be taken to mean this feature overwrites data - it has no
   * update path at all.
   */
  existing?: number;
  /** Rows the server skipped: district id malformed, or repeated within the file. */
  failed?: number;
  /** created + existing. */
  succeeded?: number;
  /** Rows read from the file. */
  parsed?: number;
}

/**
 * Everything the result panel renders.
 *
 * `counts` is the raw report (kept for the collapsed detail view, which shows the
 * server's own numbers), `rows` is what the panel leads with, and `dryRun` decides
 * whether any of it describes a real write at all.
 */
export interface AreaImportReport {
  counts: AreaImportSummary;
  rows: AreaImportRowTotals;
  /**
   * `true` = the server simulated only, `false` = it committed, `null` = it did
   * not say. Three values, never two: defaulting a missing flag to `false` would
   * present a simulation as a completed import.
   */
  dryRun: boolean | null;
}

/**
 * Maps a summary field to the name the backend uses for it. A field left
 * undefined is not read at all - see AREA_IMPORT_SUMMARY_FIELDS.
 */
export type AreaImportSummaryFieldMap = Partial<Record<AreaImportSummaryField, string>>;

/**
 * What the upload mutation receives.
 *
 * A File object, never a local path: the browser cannot read a path, and nothing
 * in this feature hardcodes one.
 */
export interface AreaImportFilePayload {
  file: File;
}

/** Where the import flow currently stands, used to drive the modal's controls. */
export type AreaImportPhase = "idle" | "ready" | "uploading" | "success" | "failed";
