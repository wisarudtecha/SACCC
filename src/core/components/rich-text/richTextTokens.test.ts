// src/core/components/rich-text/richTextTokens.test.ts
import { describe, expect, it } from "vitest";
import { findTextTokens } from "./richTextTokens";

describe("findTextTokens", () => {
  it("finds a token and reports absolute positions", () => {
    expect(findTextTokens("Dear {{country}},", 1)).toEqual([
      { key: "country", from: 6, to: 17 }
    ]);
  });

  it("finds every token in one run", () => {
    const text = "Case {{id}} for {{country}}";
    expect(findTextTokens(text, 0).map((token) => token.key)).toEqual(["id", "country"]);
  });

  it("accepts the key characters the backend uses", () => {
    expect(findTextTokens("{{locationAddr}}", 0)[0].key).toBe("locationAddr");
    expect(findTextTokens("{{a_b.c-d}}", 0)[0].key).toBe("a_b.c-d");
  });

  it("ignores braces that are not a complete token", () => {
    for (const text of ["{{", "{{country", "country}}", "{{ }}", "{{a b}}", "{{}}", "{country}"]) {
      expect(findTextTokens(text, 0)).toEqual([]);
    }
  });

  it("does not confuse adjacent tokens", () => {
    expect(findTextTokens("{{a}}{{b}}", 3).map((token) => token.key)).toEqual(["a", "b"]);
  });

  it("is stateless between calls", () => {
    // A module-level regex with `lastIndex` would return nothing the second time.
    const first = findTextTokens("{{a}} {{b}}", 0);
    const second = findTextTokens("{{a}} {{b}}", 0);
    expect(second).toEqual(first);
    expect(second).toHaveLength(2);
  });

  it("returns nothing for empty text", () => {
    expect(findTextTokens("", 0)).toEqual([]);
  });
});
