// Guards the class of bug where a component asks for a key the catalog does not have. A missing
// key does not throw: `t` returns the key itself, so the UI renders "message_history.list.retry"
// as a visible label — and every component test in this folder mocks `t` as `key => key`, which
// cannot notice because it asserts the key it was given.
//
// Source-text scan, not an import graph: the menu files pull in the whole layout, and the status
// labels are produced by a pure util rather than written at a call site.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCAN_TARGETS = [
  "src/cms/components/message-history",
  "src/cms/pages/Case/MessageHistory.tsx",
  // The outbound label keys are literals here, not at a call site (the badge is handed a key).
  "src/cms/utils/caseMessageStatus.ts",
  // Same reason: the known channel keys are literals in the map, not at a call site.
  "src/cms/utils/caseMessageChannel.ts",
  // Menu parity: the sidebar and the topbar are hand-maintained, and both must name real keys.
  "src/cms/layout/AppSidebar.tsx",
  "src/core/layout/SuperTopbar.tsx"
];

/**
 * Keys assembled from a template literal end in the literal prefix, which no catalog can contain.
 * Each prefix must name its concrete keys here, so a new template-built key fails this test until
 * it is registered — instead of silently escaping the scan.
 */
const DYNAMIC_KEY_FAMILIES: Record<string, readonly string[]> = {
  "message_history.folder.": ["message_history.folder.inbox", "message_history.folder.sent"],
  "message_history.list.empty.": [
    "message_history.list.empty.inbox",
    "message_history.list.empty.sent"
  ],
  "message_history.list.empty.global_": [
    "message_history.list.empty.global_inbox",
    "message_history.list.empty.global_sent"
  ]
};

const LANGUAGES = ["en", "th", "cn"] as const;

const collectFiles = (target: string): string[] => {
  if (!fs.existsSync(target)) {
    throw new Error(`scan target does not exist: ${target}`);
  }
  if (fs.statSync(target).isFile()) {
    return [target];
  }
  return fs.readdirSync(target, { withFileTypes: true }).flatMap(entry => {
    const child = path.join(target, entry.name);
    if (entry.isDirectory()) {
      return collectFiles(child);
    }
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [child] : [];
  });
};

const KEY_PATTERN = /(message_history\.[A-Za-z0-9_.]*|navigation\.[A-Za-z0-9_.]*message_history[A-Za-z0-9_.]*)/g;

const keysUsedInSource = (): string[] => {
  const keys = new Set<string>();
  for (const file of SCAN_TARGETS.flatMap(collectFiles)) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(KEY_PATTERN)) {
      const key = match[1];
      if (!key) {
        continue;
      }
      if (key.endsWith("_") || key.endsWith(".")) {
        // Template-built: expand the registered family, or keep the bare prefix so that the
        // assertion names it as missing.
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

describe("message history i18n coverage", () => {
  it("scans a plausible number of keys", () => {
    // A broken scan must not be able to pass by finding nothing.
    expect(keysUsedInSource().length).toBeGreaterThan(25);
  });

  it("resolves every message_history key in en, th and cn", () => {
    const keys = keysUsedInSource();

    const missing = LANGUAGES.flatMap(language => {
      const catalog = JSON.parse(
        fs.readFileSync(`public/i18n/${language}.json`, "utf8")
      ) as Record<string, unknown>;
      return keys
        .filter(key => {
          const value = readKey(catalog, key);
          return typeof value !== "string" || value.trim() === "";
        })
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("keeps the three catalogs in step for the message_history block", () => {
    const keySets = LANGUAGES.map(language => {
      const catalog = JSON.parse(
        fs.readFileSync(`public/i18n/${language}.json`, "utf8")
      ) as Record<string, unknown>;
      const block = (catalog.message_history ?? {}) as Record<string, unknown>;
      const flatten = (value: unknown, prefix: string): string[] =>
        value && typeof value === "object"
          ? Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
              flatten(child, prefix === "" ? key : `${prefix}.${key}`)
            )
          : [prefix];
      return flatten(block, "").sort();
    });

    expect(keySets[1]).toEqual(keySets[0]);
    expect(keySets[2]).toEqual(keySets[0]);
    expect(keySets[0].length).toBeGreaterThan(20);
  });
});
