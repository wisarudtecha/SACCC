// /src/core/utils/importFile.ts
/**
 * The front-end file checks shared by every module's import dialog.
 *
 * These are file checks, not business validation. Nothing here opens the file or
 * looks at a single cell: whether the rows are correct is the backend's answer to
 * give, and duplicating it here would create a second, easily-stale copy of rules
 * the frontend does not own.
 *
 * Order is deliberate - empty, then extension, then MIME type, then size:
 *   - "empty" first, because a 0-byte file has no name-based meaning to report;
 *   - the extension is the real gate. `File.type` comes from the OS file
 *     association and varies between machines for the same file: a .csv is
 *     `text/csv` on one, `application/vnd.ms-excel` on another and "" on a third.
 *     The extension is what the user actually picked from their disk;
 *   - the MIME type only rejects a file whose *declared* type is clearly not a
 *     spreadsheet, and an empty type is accepted for the reason above;
 *   - size last, since it is the only rule that can be reported with a number the
 *     user can act on.
 *
 * The rules below are the shared default; a module passes its own `ImportFileRules`
 * to `validateImportFile` when its formats differ.
 */
import type {
  ImportFileRules,
  ImportFileValidationResult
} from "@/core/types/import";

/**
 * The formats every importer here starts with. `.xls` (the legacy Excel binary) is
 * deliberately absent: it is a different parser on the backend, not a rename.
 */
export const IMPORT_FILE_EXTENSIONS = [".xlsx", ".csv"] as const;

/**
 * Declared types accepted on top of the extension check, covering what browsers
 * and office installs actually report for these two formats.
 *
 * `application/octet-stream` and `text/plain` are included because a .csv served
 * from a Windows box is commonly reported as one or the other. They are weak
 * evidence on their own - which is why the extension check runs first.
 */
export const IMPORT_FILE_MIME_TYPES = [
  // .xlsx
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  // .csv
  "text/csv",
  "application/csv",
  "text/comma-separated-values",
  // tolerated: what a browser reports when it has no mapping for the extension
  "application/octet-stream",
  "text/plain"
] as const;

/**
 * 10 MB - the shared default limit.
 *
 * The project has no written specification for an import size limit, so this is a
 * choice made here, kept in one place so it is a config value and not a number
 * buried in JSX. A module with a stricter backend limit passes its own
 * `maxSizeBytes` instead.
 *
 * OPEN QUESTION for the owner: if a backend enforces its own limit, this should be
 * lowered to match, or dropped in favour of the server's message.
 */
export const IMPORT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export const IMPORT_FILE_RULES: ImportFileRules = {
  extensions: IMPORT_FILE_EXTENSIONS,
  mimeTypes: IMPORT_FILE_MIME_TYPES,
  maxSizeBytes: IMPORT_MAX_FILE_SIZE_BYTES
};

/**
 * The `accept` attribute for a file input, so the OS picker offers exactly the
 * formats the checks allow. It is a hint only - a picker can always be made to show
 * "All files", which is why the same rules are enforced in code.
 *
 * Derived from a rules object so a module that overrides the formats gets a
 * matching picker for free.
 */
export const buildImportAcceptAttribute = (rules: ImportFileRules = IMPORT_FILE_RULES): string => [
  ...rules.extensions,
  // The four format-identifying types; the two tolerated fallbacks are excluded on
  // purpose - "text/plain" in an accept attribute hides .csv from some pickers.
  ...rules.mimeTypes.filter(type => type !== "application/octet-stream" && type !== "text/plain")
].join(",");

export const IMPORT_ACCEPT_ATTRIBUTE = buildImportAcceptAttribute();

/** Lower-case, dot-prefixed extension, or "" when the name has none. */
export const getFileExtension = (fileName: string): string => {
  const lastDot = fileName.lastIndexOf(".");

  // `<= 0` also rejects a dotfile such as ".env", which has no extension.
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return "";
  }

  return fileName.slice(lastDot).toLowerCase();
};

/**
 * Checks one selection against the rules.
 *
 * Takes a structural subset of File so it can be called with a plain object in
 * tests - no DOM needed to prove what the gate does.
 */
export const validateImportFile = (
  file: Pick<File, "name" | "size" | "type">,
  rules: ImportFileRules = IMPORT_FILE_RULES
): ImportFileValidationResult => {
  if (file.size <= 0) {
    return { valid: false, code: "empty" };
  }

  const extension = getFileExtension(file.name);
  if (!rules.extensions.includes(extension)) {
    return { valid: false, code: "extension" };
  }

  const declaredType = (file.type || "").toLowerCase();
  if (declaredType && !rules.mimeTypes.includes(declaredType)) {
    return { valid: false, code: "mime" };
  }

  if (file.size > rules.maxSizeBytes) {
    return { valid: false, code: "size" };
  }

  return { valid: true };
};
