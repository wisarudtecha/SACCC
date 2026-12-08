// src/core/utils/emailPlaceholderInsertion.test.ts
//
// Pins the insertion contract the Placeholder Selector is judged on:
//   - the token lands at the caret, not at the end;
//   - text before AND after the caret is preserved;
//   - a selection is replaced, not duplicated;
//   - a stale / missing caret appends rather than throwing or truncating.
import { describe, expect, it } from "vitest";
import { insertPlaceholderToken } from "./emailPlaceholderInsertion";

describe("insertPlaceholderToken", () => {
  it("inserts at the caret and keeps the text on both sides", () => {
    // "New Case  requires attention" with the caret after "Case ".
    const value = "New Case  requires attention";

    expect(insertPlaceholderToken(value, "{{caseId}}", 9, 9)).toEqual({
      value: "New Case {{caseId}} requires attention",
      caret: 9 + "{{caseId}}".length
    });
  });

  it("replaces the current selection", () => {
    expect(insertPlaceholderToken("Hello NAME", "{{customerName}}", 6, 10)).toEqual({
      value: "Hello {{customerName}}",
      caret: 6 + "{{customerName}}".length
    });
  });

  it("appends when there is no caret to insert at", () => {
    expect(insertPlaceholderToken("Case ", "{{caseId}}", null, null)).toEqual({
      value: "Case {{caseId}}",
      caret: "Case {{caseId}}".length
    });
    expect(insertPlaceholderToken("", "{{caseId}}", null, null)).toEqual({
      value: "{{caseId}}",
      caret: "{{caseId}}".length
    });
  });

  it("supports inserting several placeholders one after another", () => {
    const first = insertPlaceholderToken("Case ", "{{caseId}}", 5, 5);
    const second = insertPlaceholderToken(first.value, " for {{customerName}}", first.caret, first.caret);

    expect(second.value).toBe("Case {{caseId}} for {{customerName}}");
    expect(second.caret).toBe(second.value.length);
  });

  it("clamps a caret beyond the end of the value instead of padding it", () => {
    expect(insertPlaceholderToken("abc", "{{x}}", 99, 99)).toEqual({
      value: "abc{{x}}",
      caret: 3 + "{{x}}".length
    });
  });

  it("clamps a negative caret to the start", () => {
    expect(insertPlaceholderToken("abc", "{{x}}", -5, -5)).toEqual({
      value: "{{x}}abc",
      caret: "{{x}}".length
    });
  });

  it("treats a reversed selection as a collapsed caret", () => {
    expect(insertPlaceholderToken("abcdef", "{{x}}", 4, 2)).toEqual({
      value: "ab{{x}}ef",
      caret: 2 + "{{x}}".length
    });
  });

  it("does nothing for an empty token", () => {
    expect(insertPlaceholderToken("abc", "", 1, 1)).toEqual({ value: "abc", caret: 1 });
  });

  it("ignores a non-finite caret rather than corrupting the value", () => {
    expect(insertPlaceholderToken("abc", "{{x}}", Number.NaN, Number.NaN)).toEqual({
      value: "abc{{x}}",
      caret: 3 + "{{x}}".length
    });
  });
});
