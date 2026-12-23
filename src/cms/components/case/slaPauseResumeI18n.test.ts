// Catalog guard for the SLA pause / resume copy.
//
// Every component test in this folder mocks `useTranslation` as `key => key`, so
// it asserts the KEY it passed and can never notice a key the catalogs do not
// contain (`t` returns the dotted key itself on a miss — a fallback `|| "…"`
// never runs). This test reads the REAL catalogs and the source text.
//
// Scan scope is `src/cms` (not one folder) so a key used from a sibling module —
// e.g. the picker's `case.assign_officer_modal.sla` — is included automatically.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const LANGUAGES = ["en", "th", "cn"] as const;
const SCAN_ROOT = "src/cms";
const KEY_PATTERN = /case\.sla\.[A-Za-z0-9_.]+|case\.assign_officer_modal\.sla/g;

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

const keysUsedInSource = (): string[] => {
    const keys = new Set<string>();
    for (const file of collectFiles(SCAN_ROOT)) {
        const source = fs.readFileSync(file, "utf8");
        for (const match of source.matchAll(KEY_PATTERN)) {
            keys.add(match[0]);
        }
    }
    return [...keys].sort();
};

const readCatalog = (language: string): Record<string, unknown> =>
    JSON.parse(fs.readFileSync(`public/i18n/${language}.json`, "utf8")) as Record<string, unknown>;

const readKey = (catalog: Record<string, unknown>, key: string): unknown =>
    key.split(".").reduce<unknown>(
        (current, part) =>
            current && typeof current === "object" ? (current as Record<string, unknown>)[part] : undefined,
        catalog
    );

const flatten = (value: unknown, prefix: string): string[] =>
    value && typeof value === "object"
        ? Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
            flatten(child, prefix === "" ? key : `${prefix}.${key}`))
        : [prefix];

describe("SLA pause / resume i18n coverage", () => {
    it("scans a plausible number of keys (a broken scan cannot pass by finding nothing)", () => {
        // 4 source labels + 4 toast keys already live in slaPauseResume.ts.
        expect(keysUsedInSource().length).toBeGreaterThanOrEqual(8);
    });

    it("resolves every case.sla key in en, th and cn", () => {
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

    it("keeps the three catalogs in step for the case.sla block", () => {
        const keySets = LANGUAGES.map((language) => {
            const block = (readCatalog(language).case as Record<string, unknown> | undefined)?.sla ?? {};
            return flatten(block, "").sort();
        });

        expect(keySets[1]).toEqual(keySets[0]);
        expect(keySets[2]).toEqual(keySets[0]);
        expect(keySets[0].length).toBeGreaterThanOrEqual(20);
    });
});
