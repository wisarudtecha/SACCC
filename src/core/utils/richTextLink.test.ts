// src/core/utils/richTextLink.test.ts
//
// The link policy is the editor's only user-controlled `href`, so these cases are
// about refusal, not just acceptance.
import { describe, expect, it } from "vitest";
import { isSafeLinkUrl, normalizeSafeLinkUrl } from "./richTextLink";

describe("normalizeSafeLinkUrl", () => {
  it("keeps the schemes an email link may use", () => {
    expect(normalizeSafeLinkUrl("https://example.com/a?b=1#c")).toBe("https://example.com/a?b=1#c");
    expect(normalizeSafeLinkUrl("http://example.com")).toBe("http://example.com");
    expect(normalizeSafeLinkUrl("mailto:ops@example.com")).toBe("mailto:ops@example.com");
    expect(normalizeSafeLinkUrl("tel:+66812345678")).toBe("tel:+66812345678");
  });

  it("upgrades a bare host name to https", () => {
    expect(normalizeSafeLinkUrl("example.com")).toBe("https://example.com");
    expect(normalizeSafeLinkUrl("  example.com/case/{{caseId}}  ")).toBe(
      "https://example.com/case/{{caseId}}"
    );
    expect(normalizeSafeLinkUrl("//example.com/x")).toBe("https://example.com/x");
  });

  it("refuses every other scheme, including the one that matters", () => {
    for (const url of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
      "file:///etc/passwd",
      "ftp://example.com"
    ]) {
      expect(normalizeSafeLinkUrl(url)).toBeNull();
    }
  });

  it("refuses a scheme hidden behind a control character", () => {
    // Browsers ignore embedded newlines/tabs in an href, so the check must too.
    expect(normalizeSafeLinkUrl("java\nscript:alert(1)")).toBeNull();
    expect(normalizeSafeLinkUrl("java\tscript:alert(1)")).toBeNull();
    expect(normalizeSafeLinkUrl("\u0000javascript:alert(1)")).toBeNull();
  });

  it("refuses what it cannot interpret rather than guessing", () => {
    expect(normalizeSafeLinkUrl("")).toBeNull();
    expect(normalizeSafeLinkUrl("   ")).toBeNull();
    expect(normalizeSafeLinkUrl("not a url")).toBeNull();
    expect(normalizeSafeLinkUrl("/relative/path")).toBeNull();
    expect(normalizeSafeLinkUrl("#anchor")).toBeNull();
  });
});

describe("isSafeLinkUrl", () => {
  it("answers for a stored href too", () => {
    expect(isSafeLinkUrl("https://example.com")).toBe(true);
    expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkUrl(null)).toBe(false);
    expect(isSafeLinkUrl(undefined)).toBe(false);
  });
});
