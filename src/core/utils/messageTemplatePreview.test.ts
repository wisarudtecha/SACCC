// src/core/utils/messageTemplatePreview.test.ts
//
// The preview must read like a message without ever printing a raw `{{key}}`, and
// must be honest when it does not know a field's value.
import { describe, expect, it } from "vitest";
import {
  PREVIEW_SAMPLE_VALUES,
  createPreviewTokenResolver,
  maskTokensForPreviewSource
} from "./messageTemplatePreview";

const labels = { country: "ประเทศ", id: "เลขที่เคส", unknownField: "ฟิลด์ใหม่" };

describe("createPreviewTokenResolver", () => {
  it("uses the demo value for a field it knows", () => {
    const resolve = createPreviewTokenResolver(labels);
    expect(resolve("country")).toBe(PREVIEW_SAMPLE_VALUES.country);
    expect(resolve("id")).toBe(PREVIEW_SAMPLE_VALUES.id);
  });

  it("falls back to the field's label in brackets when there is no demo value", () => {
    const resolve = createPreviewTokenResolver(labels, {});
    expect(resolve("country")).toBe("[ประเทศ]");
  });

  it("falls back to the key in brackets when the field is not even labelled", () => {
    const resolve = createPreviewTokenResolver({}, {});
    expect(resolve("brandNew")).toBe("[brandNew]");
  });

  it("never returns anything that looks like a token", () => {
    const resolve = createPreviewTokenResolver(labels);
    for (const key of ["country", "id", "unknownField", "neverSeen"]) {
      expect(resolve(key)).not.toContain("{{");
    }
  });

  it("matches a namespaced key against the plain sample name", () => {
    // The backend's keys look like `case.id`; the sample map is written in plain names.
    const resolve = createPreviewTokenResolver({ "case.id": "เลขที่เคส" });
    expect(resolve("case.id")).toBe(PREVIEW_SAMPLE_VALUES.id);
    expect(resolve("case.typeName")).toBe(PREVIEW_SAMPLE_VALUES.typeName);
  });

  it("still prefers the exact key over the trailing segment", () => {
    const resolve = createPreviewTokenResolver({}, { "case.id": "EXACT", id: "PLAIN" });
    expect(resolve("case.id")).toBe("EXACT");
  });

  it("falls back to the label when neither the key nor its segment has a sample", () => {
    const resolve = createPreviewTokenResolver({ "crm.name": "ชื่อลูกค้า" }, {});
    expect(resolve("crm.name")).toBe("[ชื่อลูกค้า]");
  });
});

describe("maskTokensForPreviewSource", () => {
  it("replaces every field with its label, so the source view shows no token", () => {
    const masked = maskTokensForPreviewSource(
      "<p>Dear {{id}}, case {{country}} is late.</p>",
      labels
    );

    expect(masked).toBe("<p>Dear [เลขที่เคส], case [ประเทศ] is late.</p>");
    expect(masked).not.toContain("{{");
  });

  it("uses the label even where a demo value exists", () => {
    // The source panel shows the stored markup: a made-up case value there would be
    // a lie about what is stored.
    const masked = maskTokensForPreviewSource("{{country}}", labels);
    expect(masked).toBe("[ประเทศ]");
  });

  it("keeps an unknown field identifiable", () => {
    expect(maskTokensForPreviewSource("{{brandNew}}", labels)).toBe("[brandNew]");
  });

  it("leaves markup alone", () => {
    const html = '<p class="x">text</p>';
    expect(maskTokensForPreviewSource(html, labels)).toBe(html);
  });
});
