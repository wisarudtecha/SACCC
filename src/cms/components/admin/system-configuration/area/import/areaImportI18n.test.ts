// Guards the one class of i18n mistake this screen cannot show until it is too late:
// the two label families it builds from a template literal.
//
//   t(`crud.area.import.summary.${field}`)          - every ImportArea counter
//   t(`crud.area.import.error.${validation.code}`)  - every file-check failure
//
// No source-text scan can see those keys, and a missing one renders a dotted path
// over the green success panel - the moment the administrator is least likely to
// doubt the screen. So both families are expanded from their real sources (the
// adapter's field list and the validation-code union) and resolved against the
// actual en/th/cn catalogs, mirroring storeAreaI18n.test.ts.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { ImportFileValidationErrorCode } from "@/core/types/import";
import { AREA_IMPORT_SUMMARY_FIELD_ORDER } from "@/cms/utils/areaImportResponse";
import { AREA_IMPORT_DETAIL_GROUP_KEYS } from "./areaImportI18nKeys";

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

describe("area import dialog i18n coverage", () => {
  it("labels every ImportArea counter the result panel can render", () => {
    // The list is not empty, so a future refactor that empties the adapter cannot
    // make this pass by checking nothing.
    expect(AREA_IMPORT_SUMMARY_FIELD_ORDER.length).toBeGreaterThan(0);

    const keys = AREA_IMPORT_SUMMARY_FIELD_ORDER.map(field => `crud.area.import.summary.${field}`);

    expect(missingLabels(keys)).toEqual([]);
  });

  it("leaves no Area key behind for a label the shared dialog now owns", () => {
    // The four codes and the rest of the generic copy moved to
    // `common.file_import.*` (guarded by core's importI18n.test.ts). A leftover
    // duplicate here would be dead text that looks maintained.
    const staleKeys = Object.keys(VALIDATION_CODES).map(code => `crud.area.import.error.${code}`);

    // `missingLabels` reports one entry per catalog that lacks the key, so a key
    // gone from all three is the expected (and passing) case.
    const stillDefined = staleKeys.filter(key => missingLabels([key]).length !== CATALOGS.length);

    expect(stillDefined).toEqual([]);
  });

  it("labels the row totals, the disclosure and the dry-run notice", () => {
    // Whole key strings on purpose: these are literals at the call site, so a typo
    // reaches the panel as a dotted path with nothing else to catch it.
    const keys = [
      "crud.area.import.report.rows_created",
      "crud.area.import.report.rows_created_hint",
      "crud.area.import.report.rows_existing",
      "crud.area.import.report.rows_existing_hint",
      "crud.area.import.report.rows_failed",
      "crud.area.import.report.rows_failed_hint",
      "crud.area.import.report.update_note",
      "crud.area.import.report.details_show",
      "crud.area.import.report.details_hide",
      "crud.area.import.report.not_reported",
      "crud.area.import.report.dry_run_title",
      "crud.area.import.report.dry_run_message",
      ...Object.values(AREA_IMPORT_DETAIL_GROUP_KEYS)
    ];

    expect(missingLabels(keys)).toEqual([]);
  });
});
