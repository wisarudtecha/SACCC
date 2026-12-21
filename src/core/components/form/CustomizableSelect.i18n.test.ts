import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const KEYS = ["common.preview", "common.show_preview", "common.hide_preview"];
const LANGUAGES = ["en", "th", "cn"] as const;

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../public/i18n/${language}.json`, import.meta.url)),
      "utf8"
    )
  ) as Record<string, unknown>;

const resolveKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key.split(".").reduce<unknown>((current, segment) => {
    if (current && typeof current === "object" && !Array.isArray(current)) {
      return (current as Record<string, unknown>)[segment];
    }
    return undefined;
  }, catalog);

describe("customizable select preview catalogue keys", () => {
  for (const language of LANGUAGES) {
    it(`${language}.json resolves every preview key to real text`, () => {
      const catalog = readCatalog(language);
      for (const key of KEYS) {
        const value = resolveKey(catalog, key);
        expect(typeof value, `${language}.json is missing ${key}`).toBe("string");
        expect((value as string).trim(), `${language}.json has an empty ${key}`).not.toBe("");
        expect(value, `${language}.json renders the key instead of text for ${key}`).not.toBe(key);
      }
    });
  }
});
