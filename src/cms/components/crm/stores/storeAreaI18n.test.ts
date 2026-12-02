// Guards the class of mistake a mocked `t` cannot catch: the component asks for a key the catalogs
// do not contain, so the screen renders a dotted path.
//
// The store form's own test file mocks `t` as `key => key` (deliberately - it asserts labels), and
// that is exactly how a singular/plural or one-level-too-deep key reached the browser once before.
// This file therefore reads the REAL catalogs (en, th, cn) and resolves every key the store
// surfaces use, taken from the source text rather than from a hand-written list.
//
// Source-text scan, not an import graph: this folder's siblings pull map and RTK code that cannot
// load in a unit test.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The store screens, including the inline Area create dialog added with them. */
const SCAN_ROOT = "src/cms/components/crm/stores";

/**
 * Any dotted catalog key written as a string literal in these files - whether it is passed to `t`
 * directly (`t("common.active")`) or through a constant (`CODE_LABEL.country` holds
 * `"crud.area.form.country.countryCode.label"`). A scan keyed on `t("...")` alone would miss the
 * constant maps, which is where the reused Area labels live.
 */
const KEY_PATTERN = /["']((?:crud|common|errors|validation)\.[A-Za-z0-9_.]+)["']/g;

/**
 * Keys assembled from a template literal end in the literal prefix, which no catalog can contain.
 * Each family must name its concrete keys here, so a level added later fails this test instead of
 * silently escaping the scan.
 */
const DYNAMIC_KEY_FAMILIES: Record<string, readonly string[]> = {
  "crud.area.action.": [
    "crud.area.action.country.create.success",
    "crud.area.action.country.create.error",
    "crud.area.action.province.create.success",
    "crud.area.action.province.create.error",
    "crud.area.action.district.create.success",
    "crud.area.action.district.create.error"
  ]
};

/** The prefixes a template-built key can leave behind, longest first so `crud.area.action.` wins. */
const DYNAMIC_PREFIXES = Object.keys(DYNAMIC_KEY_FAMILIES);

const collectFiles = (target: string): string[] =>
  fs.readdirSync(target, { withFileTypes: true }).flatMap(entry => {
    const child = path.join(target, entry.name);

    if (entry.isDirectory()) {
      return collectFiles(child);
    }

    // A test's own comments quote key literals; a test file renders no UI.
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [child] : [];
  });

const keysUsedInSource = (): string[] => {
  const keys = new Set<string>();

  for (const file of collectFiles(SCAN_ROOT)) {
    for (const match of fs.readFileSync(file, "utf8").matchAll(KEY_PATTERN)) {
      const key = match[1];

      if (!key) {
        continue;
      }

      const family = DYNAMIC_PREFIXES.find(prefix => key === prefix);
      for (const concrete of (family ? DYNAMIC_KEY_FAMILIES[family] : undefined) ?? [key]) {
        keys.add(concrete);
      }
    }
  }

  return [...keys].sort();
};

const readKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (current, part) =>
        current && typeof current === "object" ? (current as Record<string, unknown>)[part] : undefined,
      catalog
    );

describe("store screens i18n coverage", () => {
  it("resolves every key the store screens use in en, th and cn", () => {
    const keys = keysUsedInSource();

    // The scan itself must not silently match nothing (or one file's worth).
    expect(keys.length).toBeGreaterThan(20);
    expect(keys).toContain("crud.store.form.area_create.action");
    expect(keys).toContain("crud.area.form.district.districtCode.label");

    const missing = (["en", "th", "cn"] as const).flatMap(language => {
      const catalog = JSON.parse(
        fs.readFileSync(`public/i18n/${language}.json`, "utf8")
      ) as Record<string, unknown>;

      return keys
        .filter(key => typeof readKey(catalog, key) !== "string")
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("names every Area level in the create dialog's own catalogs", () => {
    // The three level labels are read through a constant map, so a missing one renders a dotted
    // path on a button - the one place the admin cannot avoid seeing it.
    const catalog = JSON.parse(fs.readFileSync("public/i18n/th.json", "utf8")) as Record<string, unknown>;

    for (const level of ["country", "province", "district"]) {
      expect(typeof readKey(catalog, `crud.store.form.area_create.level.${level}`)).toBe("string");
    }
  });
});
