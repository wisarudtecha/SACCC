// Guards the one class of i18n mistake the shared dialog cannot show until it is
// too late: keys it builds from a variable, and keys whose placeholder a catalog
// could silently drop.
//
//   t(`common.file_import.error.${validation.code}`)   - every file-check failure
//
// No source-text scan can see that family, and a missing key renders a dotted path
// over the dialog - the moment the user is least likely to doubt the screen. The
// placeholder checks are the second half: a translation that drops {{formats}} or
// {{size}} still renders, just without the number the sentence is about.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { ImportFileValidationErrorCode } from "@/core/types/import";

/**
 * Every code the dialog can pass into the error key.
 *
 * A `Record` keyed by the union, not an array, so adding a code to
 * `ImportFileValidationErrorCode` fails `tsc` here until it is covered.
 */
const VALIDATION_CODES: Record<ImportFileValidationErrorCode, true> = {
  empty: true,
  extension: true,
  mime: true,
  size: true
};

/** Literal keys the dialog renders (a typo here is a dotted path on screen). */
const LITERAL_KEYS = [
  "common.file_import.formats",
  "common.file_import.size_limit",
  "common.file_import.file.browse",
  "common.file_import.file.replace",
  "common.file_import.file.remove",
  "common.file_import.file.hint",
  "common.file_import.status.ready",
  "common.file_import.status.invalid",
  "common.file_import.status.uploading",
  "common.file_import.status.success",
  "common.file_import.status.failed",
  "common.file_import.template.download",
  "common.file_import.template.unavailable",
  "common.file_import.action.upload",
  "common.file_import.action.uploading",
  "common.file_import.action.retry",
  "common.file_import.action.start_new",
  "common.file_import.action.close",
  "common.file_import.success.title",
  "common.file_import.error.title",
  "common.file_import.error.not_configured",
  "common.file_import.error.unknown",
  // The cancel button reuses the shared one rather than duplicating it.
  "common.cancel"
] as const;

/** Keys whose sentence must keep a placeholder, or it reports the wrong thing. */
const REQUIRED_PLACEHOLDERS: Record<string, string[]> = {
  "common.file_import.formats": ["{{formats}}"],
  "common.file_import.size_limit": ["{{size}}"],
  "common.file_import.file.hint": ["{{formats}}"],
  "common.file_import.error.extension": ["{{formats}}"],
  "common.file_import.error.size": ["{{size}}"]
};

const CATALOGS = ["en", "th", "cn"] as const;

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(`public/i18n/${language}.json`, "utf8")) as Record<string, unknown>;

/** A string label, or undefined when any step of the dotted path is missing. */
const readKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (current, part) =>
        current && typeof current === "object"
          ? (current as Record<string, unknown>)[part]
          : undefined,
      catalog
    );

const missingLabels = (keys: readonly string[]): string[] =>
  CATALOGS.flatMap(language => {
    const catalog = readCatalog(language);
    return keys
      .filter(key => typeof readKey(catalog, key) !== "string")
      .map(key => `${language}: ${key}`);
  });

describe("shared import dialog i18n coverage", () => {
  it("labels every file-check failure the dialog can report", () => {
    const keys = Object.keys(VALIDATION_CODES).map(code => `common.file_import.error.${code}`);

    expect(missingLabels(keys)).toEqual([]);
  });

  it("resolves every literal key the dialog renders", () => {
    expect(missingLabels(LITERAL_KEYS)).toEqual([]);
  });

  it("keeps the placeholders each sentence depends on", () => {
    const lost = CATALOGS.flatMap(language => {
      const catalog = readCatalog(language);
      return Object.entries(REQUIRED_PLACEHOLDERS).flatMap(([key, placeholders]) => {
        const value = readKey(catalog, key);
        if (typeof value !== "string") {
          return [`${language}: ${key} (missing)`];
        }
        return placeholders
          .filter(placeholder => !value.includes(placeholder))
          .map(placeholder => `${language}: ${key} (no ${placeholder})`);
      });
    });

    expect(lost).toEqual([]);
  });
});
