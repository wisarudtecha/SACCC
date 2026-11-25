// Guards the class of bug where a widget is registered with labelKey/descriptionKey
// (or a component calls t("dashboard.custom...")) and the catalog entry was never added,
// so the UI renders a dotted key path. Source-text scan, not an import graph: the cms
// registrations live next to ArcGIS/MapLibre code that cannot load in a unit test.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCAN_ROOTS = [
  "src/core/components/custom-dashboard",
  "src/cms/components/dashboard/registerCaseSummaryByAreaHeatmapWidget.ts",
  "src/cms/components/dashboard/dispatch/registerDispatchWidgets.ts",
];
const KEY_PATTERN = /["'`]((?:dashboard\.custom|crud\.common\.form\.action)[A-Za-z0-9_.]*)/g;

/**
 * Keys assembled from a template literal (`t(`dashboard.custom.display_mode_${value}`)`) end in
 * the literal prefix, which no catalog can contain. Each prefix must name its concrete keys
 * here, so a new template-built key fails this test until it is registered — instead of
 * silently escaping the scan.
 */
const DYNAMIC_KEY_FAMILIES: Record<string, readonly string[]> = {
  "dashboard.custom.display_mode_": [
    "dashboard.custom.display_mode_detailed",
    "dashboard.custom.display_mode_compact",
  ],
};

const collectFiles = (target: string): string[] => {
  if (fs.statSync(target).isFile()) {
    return [target];
  }
  return fs.readdirSync(target, { withFileTypes: true }).flatMap(entry => {
    const child = path.join(target, entry.name);
    if (entry.isDirectory()) {
      return collectFiles(child);
    }
    // The test's own comments quote a key literal; a test file renders no UI.
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [child] : [];
  });
};

const keysUsedInSource = (): string[] => {
  const keys = new Set<string>();
  for (const file of SCAN_ROOTS.flatMap(collectFiles)) {
    for (const match of fs.readFileSync(file, "utf8").matchAll(KEY_PATTERN)) {
      const key = match[1];
      if (!key) {
        continue;
      }
      if (key.endsWith("_")) {
        // Unregistered prefix: keep it verbatim so the assertion names it.
        const family = DYNAMIC_KEY_FAMILIES[key];
        for (const concrete of family ?? [key]) {
          keys.add(concrete);
        }
        continue;
      }
      keys.add(key);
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

describe("custom dashboard i18n coverage", () => {
  it("resolves every dashboard.custom key in en, th and cn", () => {
    const keys = keysUsedInSource();
    // The scan itself must not silently match nothing.
    expect(keys.length).toBeGreaterThan(50);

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
});
