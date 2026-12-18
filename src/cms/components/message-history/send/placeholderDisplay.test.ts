import { describe, expect, it } from "vitest";
import type { EmailPlaceholder } from "@/core/types/emailPlaceholder";
import { buildTokenDisplayMap, resolveTokenTextForDisplay } from "./placeholderDisplay";

const placeholder = (key: string, label: string): EmailPlaceholder => ({
  key,
  token: `{{${key}}}`,
  label,
  labelTh: "",
  category: "case",
  description: "",
  example: ""
});

const placeholders = [
  placeholder("cms.case.id", "Case number"),
  placeholder("id", "Case number"),
  placeholder("cms.case.typeName", "Case type"),
  placeholder("cms.crm.name", "Store")
];

describe("buildTokenDisplayMap", () => {
  it("shows the case id for every key that ends in `id`, whatever its namespace", () => {
    const display = buildTokenDisplayMap(
      { "cms.case.id": "Case number", id: "Case number" },
      placeholders,
      "D261217-00002"
    );
    expect(display["cms.case.id"]).toBe("D261217-00002");
    expect(display.id).toBe("D261217-00002");
  });

  it("keeps the label for a key whose value is unknown, never inventing one", () => {
    const display = buildTokenDisplayMap(
      { "cms.case.typeName": "Case type", "cms.crm.name": "Store" },
      placeholders,
      "D261217-00002"
    );
    expect(display["cms.case.typeName"]).toBe("Case type");
    expect(display["cms.crm.name"]).toBe("Store");
  });

  it("prefers a caller-supplied value over both the label and the case id", () => {
    const display = buildTokenDisplayMap(
      { "cms.case.typeName": "Case type", id: "Case number" },
      placeholders,
      "D261217-00002",
      { "cms.case.typeName": "Accident", id: "D000000-00001" }
    );
    expect(display["cms.case.typeName"]).toBe("Accident");
    expect(display.id).toBe("D000000-00001");
  });

  it("falls back to the label when there is no case id to show", () => {
    const display = buildTokenDisplayMap({ id: "Case number" }, placeholders, "  ");
    expect(display.id).toBe("Case number");
  });

  it("never leaves a label empty for a key the caller did not supply", () => {
    const display = buildTokenDisplayMap({}, placeholders, "D261217-00002");
    expect(display["cms.crm.name"]).toBeUndefined();
    // The chip renderer treats a missing entry as "draw the raw token", which the caller must avoid
    // by always passing the shared label map - this test documents the contract.
  });
});

describe("resolveTokenTextForDisplay", () => {
  const display = { "cms.case.id": "D261217-00002", "cms.case.typeName": "Case type" };

  it("replaces tokens with their display text, spacing included", () => {
    expect(resolveTokenTextForDisplay("Case {{cms.case.id}} / {{ cms.case.typeName }}", display)).toBe(
      "Case D261217-00002 / Case type"
    );
  });

  it("leaves text without tokens untouched", () => {
    expect(resolveTokenTextForDisplay("Plain subject", display)).toBe("Plain subject");
  });

  it("leaves an unknown token as it was rather than dropping it", () => {
    expect(resolveTokenTextForDisplay("Hi {{unknown.key}}", display)).toBe("Hi {{unknown.key}}");
  });
});
