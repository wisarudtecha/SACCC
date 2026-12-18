// Guards the class of bug where a component asks for a key the catalog does not have: `t` returns the
// key itself, so the UI would render "message_history.send.field.subject" as a visible label. Every
// component test in this folder mocks `t` as `key => key`, which cannot notice.
//
// Source-text scan on purpose: the keys are literals inside JSX and inside small helpers, and an
// import graph would drag in Tiptap and the whole RTK slice for nothing.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCAN_TARGETS = [
  "src/cms/components/message-history/send",
  // The entry points name two keys outside the folder.
  "src/cms/components/message-history/MessageHistoryWorkspace.tsx",
  "src/cms/components/case/CaseSendEmailButton.tsx"
];

const LANGUAGES = ["en", "th", "cn"] as const;

/** Keys assembled at a call site end in a known prefix; each must name its concrete keys here. */
const DYNAMIC_KEY_FAMILIES: Record<string, readonly string[]> = {};

const collectFiles = (target: string): string[] => {
  if (!fs.existsSync(target)) {
    throw new Error(`scan target does not exist: ${target}`);
  }
  if (fs.statSync(target).isFile()) {
    return [target];
  }
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(target, entry.name);
    if (entry.isDirectory()) {
      return collectFiles(child);
    }
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [child] : [];
  });
};

const KEY_PATTERN = /message_history\.send\.[A-Za-z0-9_.]*/g;

const keysUsedInSource = (): string[] => {
  const keys = new Set<string>();
  for (const file of SCAN_TARGETS.flatMap(collectFiles)) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(KEY_PATTERN)) {
      const key = match[0];
      if (!key) {
        continue;
      }
      if (key.endsWith(".") || key.endsWith("_")) {
        for (const concrete of DYNAMIC_KEY_FAMILIES[key] ?? [key]) {
          keys.add(concrete);
        }
        continue;
      }
      keys.add(key);
    }
  }
  return [...keys].sort();
};

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(`public/i18n/${language}.json`, "utf8")) as Record<string, unknown>;

const readKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (current, part) =>
        current && typeof current === "object" ? (current as Record<string, unknown>)[part] : undefined,
      catalog
    );

const flatten = (value: unknown, prefix: string): string[] =>
  value && typeof value === "object"
    ? Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
        flatten(child, prefix === "" ? key : `${prefix}.${key}`)
      )
    : [prefix];

describe("send email i18n coverage", () => {
  it("scans a plausible number of keys, so a broken scan cannot pass by finding nothing", () => {
    expect(keysUsedInSource().length).toBeGreaterThan(40);
  });

  it("resolves every message_history.send key in en, th and cn", () => {
    const keys = keysUsedInSource();

    const missing = LANGUAGES.flatMap((language) => {
      const catalog = readCatalog(language);
      return keys
        .filter((key) => {
          const value = readKey(catalog, key);
          return typeof value !== "string" || value.trim() === "";
        })
        .map((key) => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("keeps the three catalogs in step for the send block", () => {
    const keySets = LANGUAGES.map((language) => {
      const catalog = readCatalog(language);
      const block = ((catalog.message_history ?? {}) as Record<string, unknown>).send ?? {};
      return flatten(block, "").sort();
    });

    expect(keySets[0].length).toBeGreaterThan(40);
    expect(keySets[1]).toEqual(keySets[0]);
    expect(keySets[2]).toEqual(keySets[0]);
  });

  it("interpolates with the syntax the loader uses, so no placeholder is left on screen", () => {
    const english = readCatalog("en");
    for (const key of ["message_history.send.preview.item_label", "message_history.send.recipient.remove"]) {
      const value = readKey(english, key);
      expect(typeof value).toBe("string");
      expect(value as string).toContain("{{");
    }
  });
});
