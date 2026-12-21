import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const KEYS = [
  "crud.case_escalation.filter.toggle",
  "crud.case_escalation.filter.hide",
  "crud.case_escalation.form.guide.title",
  "crud.case_escalation.form.guide.step_scope",
  "crud.case_escalation.form.guide.step_add",
  "crud.case_escalation.form.guide.step_fill",
  "crud.case_escalation.form.guide.step_save",
  "crud.case_escalation.header.assign",
  "crud.case_escalation.header.escalation",
  "crud.case_escalation.field.subject.label",
  "crud.case_escalation.field.template.label",
  "crud.case_escalation.field.type.assign_taken_hint",
  "crud.case_escalation.preview.body",
  "crud.case_escalation.recipient.duplicate_in",
  "crud.case_escalation.validation.multiple_assign",
  "crud.case_escalation.validation.duplicate_recipient",
  "crud.case_escalation.type.escalate",
  "crud.case_escalation.field.sla.optional",
  "crud.case_escalation.preview.inline_title",
  "crud.case_escalation.field.recipients.count",
  "crud.case_escalation.action.delete_view_label"
];

const LANGUAGES = ["en", "th", "cn"] as const;

const readCatalog = (language: string): Record<string, unknown> =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../../../public/i18n/${language}.json`, import.meta.url)),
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

describe("case escalation catalogue keys", () => {
  for (const language of LANGUAGES) {
    it(`${language}.json resolves every key to real text`, () => {
      const catalog = readCatalog(language);
      for (const key of KEYS) {
        const value = resolveKey(catalog, key);
        expect(typeof value, `${language}.json is missing ${key}`).toBe("string");
        expect((value as string).trim(), `${language}.json has an empty ${key}`).not.toBe("");
        expect(value, `${language}.json renders the key instead of text for ${key}`).not.toBe(key);
      }
    });
  }

  it("uses the English labels the form specifies", () => {
    const catalog = readCatalog("en");
    expect(resolveKey(catalog, "crud.case_escalation.field.subject.label")).toBe("Subject");
    expect(resolveKey(catalog, "crud.case_escalation.field.template.label")).toBe(
      "Message Template"
    );
    expect(resolveKey(catalog, "crud.case_escalation.preview.body")).toBe("Message");
    expect(resolveKey(catalog, "crud.case_escalation.header.assign")).toBe("Assign");
    expect(resolveKey(catalog, "crud.case_escalation.header.escalation")).toContain("{{level}}");
    expect(resolveKey(catalog, "crud.case_escalation.field.recipients.count")).toContain(
      "{{count}}"
    );
    expect(resolveKey(catalog, "crud.case_escalation.action.delete_view_label")).toContain(
      "{{type}}"
    );
  });
});
