// Guards the class of mistake a mocked `t` cannot catch: the settings screens ask for a key the
// catalogs do not contain, so the page renders a dotted path.
//
// This is not hypothetical. The Email (SMTP) block was first written one level too shallow
// (`settings.email.host.label` instead of `settings.email.field.host.label`) and every unit test
// in the folder still passed, because they mock `t` as `key => key` and assert the KEY string.
// The first symptom would have been a settings page with `settings.email.field.host.label` printed
// as a label in production.
//
// Source-text scan, not an import graph: this folder's siblings pull RTK and map code that cannot
// load in a unit test.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The Organization Settings page and every section it can render. */
const SCAN_ROOT = "src/cms/components/admin/system-configuration/settings";

/**
 * Any dotted catalog key written as a string literal in these files — whether it is passed to `t`
 * directly (`t("settings.section.email")`) or through a constant (`errors.host = "settings..."`).
 * A scan keyed on `t("...")` alone would miss the constants, which is where the validation
 * messages live.
 */
const KEY_PATTERN = /["']((?:settings|navigation|common|crud|errors)\.[A-Za-z0-9_.]+)["']/g;

/**
 * Keys assembled from a template literal end in the literal prefix, which no catalog can contain.
 * Each family must name its concrete keys here, so a method added later fails this test instead of
 * silently escaping the scan.
 */
const DYNAMIC_KEY_FAMILIES: Record<string, readonly string[]> = {
  "settings.assignment.allocation.": [
    "settings.assignment.allocation.round_robin.label",
    "settings.assignment.allocation.round_robin.desc",
    "settings.assignment.allocation.load_balance.label",
    "settings.assignment.allocation.load_balance.desc",
  ],
  // `EscalationEmailSection` builds every one of its keys from a `COPY` prefix constant, so the
  // scan sees only the prefix. Naming the concrete keys here is what keeps a typo in the section
  // (or a key missing from a catalog) a failing test rather than a dotted path on screen.
  "settings.escalation.email_external": [
    "settings.escalation.email_external.title",
    "settings.escalation.email_external.help",
    "settings.escalation.email_external.field.assign.label",
    "settings.escalation.email_external.field.assign.help",
    "settings.escalation.email_external.field.assign.auto",
    "settings.escalation.email_external.field.assign.manual",
    "settings.escalation.email_external.field.max_limit.label",
    "settings.escalation.email_external.field.max_limit.help",
    "settings.escalation.email_external.field.max_limit.error",
    "settings.escalation.email_external.banner.not_configured.title",
    "settings.escalation.email_external.banner.not_configured.body",
    "settings.escalation.email_external.banner.load_failed.title",
    "settings.escalation.email_external.banner.load_failed.body",
    "settings.escalation.email_external.banner.load_failed.retry",
    "settings.escalation.email_external.banner.not_saved.title",
    "settings.escalation.email_external.banner.not_saved.body",
    "settings.escalation.email_external.banner.not_saved.dismiss",
    "settings.escalation.email_external.action.save.success",
  ],
};

/** The prefixes a template-built key can leave behind, longest first so the right one wins. */
const DYNAMIC_PREFIXES = Object.keys(DYNAMIC_KEY_FAMILIES).sort((a, b) => b.length - a.length);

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

const catalogFor = (language: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(`public/i18n/${language}.json`, "utf8")) as Record<string, unknown>;

describe("organization settings i18n coverage", () => {
  it("resolves every key the settings screens use in en, th and cn", () => {
    const keys = keysUsedInSource();

    // The scan itself must not silently match nothing (or one file's worth).
    expect(keys.length).toBeGreaterThan(30);
    expect(keys).toContain("settings.section.email");
    expect(keys).toContain("settings.email.field.host.label");
    expect(keys).toContain("settings.email.field.imap_host.label");
    expect(keys).toContain("settings.email.action.test.label");
    // The Escalation tab, through its prefix family above.
    expect(keys).toContain("settings.section.escalation");
    expect(keys).toContain("settings.escalation.email_external.field.max_limit.error");

    const missing = (["en", "th", "cn"] as const).flatMap(language => {
      const catalog = catalogFor(language);
      return keys
        .filter(key => typeof readKey(catalog, key) !== "string")
        .map(key => `${language}: ${key}`);
    });

    expect(missing).toEqual([]);
  });

  it("has the same key set in all three languages", () => {
    // A key added to `en` only is invisible to the check above when the screen is rendered in Thai:
    // `t` falls back to the key, so the page shows a dotted path and nothing throws.
    const flatten = (value: unknown, prefix = ""): string[] =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
            flatten(child, prefix ? `${prefix}.${key}` : key)
          )
        : [prefix];

    const en = new Set(flatten(catalogFor("en").settings));
    const th = new Set(flatten(catalogFor("th").settings));
    const cn = new Set(flatten(catalogFor("cn").settings));

    const onlyEn = [...en].filter(key => !th.has(key) || !cn.has(key));
    expect(onlyEn).toEqual([]);
  });

  it("names the email section's tab label in every language", () => {
    for (const language of ["en", "th", "cn"] as const) {
      expect(typeof readKey(catalogFor(language), "settings.section.email")).toBe("string");
    }
  });
});
