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
import { RICH_TEXT_BACKGROUND_COLORS, RICH_TEXT_TEXT_COLORS } from "@/core/utils/richTextColors";

/** Keys the Message Template form asks for when wiring the editor and its fallback. */
const MESSAGE_TEMPLATE_BODY_KEYS = [
  "crud.message_template.form.body.label",
  "crud.message_template.form.body.placeholder",
  "crud.message_template.form.body.required",
  "crud.message_template.form.body.hint",
  "crud.message_template.form.body.incompatible.title",
  "crud.message_template.form.body.incompatible.detail",
  "crud.message_template.form.body.incompatible.use_raw",
  "crud.message_template.form.body.incompatible.use_editor"
];

/** Keys the Preview toggle (form) and the View modal ask for. */
const MESSAGE_TEMPLATE_PREVIEW_KEYS = [
  "crud.message_template.form.body.preview.action.preview",
  "crud.message_template.form.body.preview.action.edit",
  "crud.message_template.form.body.preview.hint",
  "crud.message_template.form.body.preview.empty",
  "crud.message_template.view.body",
  "crud.message_template.view.body_empty",
  "crud.message_template.view.tab.preview",
  "crud.message_template.view.tab.source",
  "crud.message_template.view.preview_hint",
  "crud.message_template.view.source_hint"
];

/**
 * Keys the data-field selector and the token badges ask for. They are checked here
 * because the escalation and template components mock `t` as `key => key`, so a key
 * that only exists in `en` would ship as a dotted path on screen.
 */
const DATA_FIELD_KEYS = [
  "crud.email_placeholder.title",
  "crud.email_placeholder.trigger",
  "crud.email_placeholder.hint",
  "crud.email_placeholder.quick.label",
  "crud.email_placeholder.chip.remove",
  "crud.email_placeholder.search.label",
  "crud.email_placeholder.search.placeholder",
  "crud.email_placeholder.group.ungrouped",
  "crud.email_placeholder.loading",
  "crud.email_placeholder.error",
  "crud.email_placeholder.empty.title",
  "crud.email_placeholder.empty.hint",
  "crud.email_placeholder.empty_search",
  "crud.email_placeholder.example",
  "crud.email_placeholder.action.close"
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

/** Accessible names of the colour swatches, taken from the palette itself. */
const COLOR_SWATCH_KEYS = [
  ...RICH_TEXT_TEXT_COLORS,
  ...RICH_TEXT_BACKGROUND_COLORS
].map(option => option.labelKey);

const ALL_KEYS = [
  ...Object.values(RICH_TEXT_LABELS),
  ...COLOR_SWATCH_KEYS,
  ...MESSAGE_TEMPLATE_BODY_KEYS,
  ...MESSAGE_TEMPLATE_PREVIEW_KEYS,
  ...DATA_FIELD_KEYS
];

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

  it("keeps the parameters the selector interpolates", () => {
    // A translation that drops `{{label}}` renders a sentence with a hole in it,
    // which is worse than the raw key.
    for (const language of LANGUAGES) {
      const catalog = readCatalog(language);
      expect(resolveKey(catalog, "crud.email_placeholder.chip.remove")).toContain("{{label}}");
    }
  });
});
