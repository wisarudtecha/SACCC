// src/core/components/rich-text/richTextI18n.test.ts
//
// Machine-checks the catalogues for the keys the Rich Text Editor and the Email
// Template body field ask for.
//
// Why this test exists: every component test in this repository mocks
// `useTranslation` as `t: key => key`, so those tests assert WHICH key a component
// requests and can never notice that the key is missing, misspelled or present in
// English only. The first symptom would be a dotted path on screen. This test reads
// the real `public/i18n/*.json` files instead.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RICH_TEXT_LABELS } from "./richTextLabels";

/** Keys the Email Template form asks for when wiring the editor and its fallback. */
const EMAIL_TEMPLATE_BODY_KEYS = [
  "crud.email_template.form.body.label",
  "crud.email_template.form.body.placeholder",
  "crud.email_template.form.body.required",
  "crud.email_template.form.body.hint",
  "crud.email_template.form.body.incompatible.title",
  "crud.email_template.form.body.incompatible.detail",
  "crud.email_template.form.body.incompatible.use_raw",
  "crud.email_template.form.body.incompatible.use_editor"
];

const LANGUAGES = ["en", "th", "cn"] as const;

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`../../../../public/i18n/${language}.json`, import.meta.url)), "utf8")
  ) as Record<string, unknown>;

/** Resolve a dotted path; returns undefined when any segment is missing. */
const resolveKey = (catalog: Record<string, unknown>, key: string): unknown =>
  key.split(".").reduce<unknown>((current, segment) => {
    if (current && typeof current === "object" && !Array.isArray(current)) {
      return (current as Record<string, unknown>)[segment];
    }
    return undefined;
  }, catalog);

const ALL_KEYS = [...Object.values(RICH_TEXT_LABELS), ...EMAIL_TEMPLATE_BODY_KEYS];

describe("rich text catalogue keys", () => {
  for (const language of LANGUAGES) {
    it(`${language}.json resolves every key to real text`, () => {
      const catalog = readCatalog(language);

      for (const key of ALL_KEYS) {
        const value = resolveKey(catalog, key);
        expect(typeof value, `${language}.json is missing ${key}`).toBe("string");
        expect((value as string).trim(), `${language}.json has an empty ${key}`).not.toBe("");
        // A key echoed back as its own value means the lookup failed at runtime too.
        expect(value, `${language}.json renders the key instead of text for ${key}`).not.toBe(key);
      }
    });
  }

  it("keeps the placeholder parameter in the heading label", () => {
    // The toolbar passes `{ level }`; a translation without the token would silently
    // render "Heading" for every level.
    for (const language of LANGUAGES) {
      const catalog = readCatalog(language);
      expect(resolveKey(catalog, RICH_TEXT_LABELS.heading)).toContain("{{level}}");
    }
  });
});
