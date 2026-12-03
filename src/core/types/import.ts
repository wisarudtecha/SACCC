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

/** Where the import flow currently stands, used to drive the dialog's controls. */
export type ImportPhase = "idle" | "ready" | "uploading" | "success" | "failed";

/**
 * What a module supplies to use the shared import flow.
 *
 * Deliberately narrow: everything the flow needs from a module is a way to send the
 * file and a way to phrase the outcome. Nothing here describes what the file *is* -
 * the counters, the row maths and the result panel stay in the module, because a
 * Product import and an Area import do not agree on what "updated" means.
 *
 * Built by a hook in the module (`useAreaImportDefinition`), not exported as a
 * constant, because `upload` closes over an RTK Query mutation.
 */
export interface ImportDefinition<TResult = unknown> {
  /** Shown as a hint and disables Upload. Defaults to configured. */
  isConfigured?: boolean;
  /** Copy for the un-configured state; the module owns its wording. */
  notConfiguredMessage?: string;

  /** Sends the file. Must reject on failure - the hook reads the rejection. */
  upload: (file: File) => Promise<unknown>;
  /**
   * Turns the response into whatever the module's result panel renders.
   *
   * Receives the response exactly as `upload` resolved it: the full
   * `{ status, msg, data, desc }` envelope on the GraphQL transport, the bare
   * payload on REST. A module that needs `data` unwraps it here.
   */
  mapResult?: (response: unknown) => TResult | null;

  /**
   * The success sentence, from the module's own reading of the response. When it
   * returns nothing, the hook falls back to the envelope's message, then to
   * `successFallbackMessage`.
   */
  getSuccessMessage?: (response: unknown) => string | null;
  /** Localized last resort for the success sentence. */
  successFallbackMessage?: string;
  /** Module-specific failure wording, tried before the generic chain. */
  getErrorMessage?: (error: unknown) => string | null;
  /** Localized last resort for a failure. */
  unknownErrorMessage?: string;

  /**
   * Clears the module's transport state when the dialog resets (RTK Query's
   * `mutation.reset`), so a stale error from the previous attempt cannot surface.
   */
  onResetTransport?: () => void;

  /** Overrides the shared file rules; anything omitted keeps the shared default. */
  rules?: Partial<ImportFileRules>;
}
