// /src/core/types/import.ts
/**
 * Types for the shared file-import flow.
 *
 * Phase 1 of the extraction: only the pieces that are genuinely module-agnostic.
 * Anything that knows what the file *means* (Area's nine counters, its row
 * derivation) stays in its module.
 */

/**
 * The single rule a selected file broke.
 *
 * A code rather than a sentence: the checks live in `@/core/utils/importFile`
 * (no React, no i18n) and the caller owns the wording, so the same rule can be
 * phrased per language and per module.
 */
export type ImportFileValidationErrorCode = "empty" | "extension" | "mime" | "size";

export type ImportFileValidationResult =
  | { valid: true }
  | { valid: false; code: ImportFileValidationErrorCode };

/** The front-end file rules a selection is checked against. */
export interface ImportFileRules {
  /** Lower-case, dot-prefixed, e.g. ".xlsx". */
  extensions: readonly string[];
  /**
   * Lower-case MIME types. An empty `File.type` passes: the browser reports the
   * OS file association, which for .csv is routinely empty or vendor-specific.
   */
  mimeTypes: readonly string[];
  maxSizeBytes: number;
}
