// @vitest-environment jsdom
//
// The default environment is node, where `DOMParser` does not exist. Detection is a real
// parse, not a regex, precisely so that "<" in ordinary prose cannot be mistaken for markup.
import { describe, expect, it } from "vitest";
import { detectMessageBodyKind } from "./messageBodyKind";

describe("detectMessageBodyKind", () => {
  it("treats an empty body as text", () => {
    expect(detectMessageBodyKind("")).toBe("text");
    expect(detectMessageBodyKind("   ")).toBe("text");
    expect(detectMessageBodyKind(null)).toBe("text");
    expect(detectMessageBodyKind(undefined)).toBe("text");
  });

  it("treats a plain-text body with quoted lines as text", () => {
    // The shape captured in src/core/mocks/messageHistoryCURL.sh.
    const body =
      "Reply  scenario test and full body message\r\n\r\n" +
      "ในวันที่ พฤหัส 17 ธ.ค. 2026 เวลา 11:47 น. SuperApp - Lotus <\r\n" +
      "callvoice.aws.aeon.nonprd@gmail.com> เขียนว่า:\r\n\r\n" +
      "> Case Number : D261217-00002\r\n> Case Type : Accident\r\n>\r\n";
    expect(detectMessageBodyKind(body)).toBe("text");
  });

  it("treats 'ราคา < 100 บาท' as text", () => {
    expect(detectMessageBodyKind("ราคา < 100 บาท")).toBe("text");
  });

  it("treats 'Use <b> to bold' as text", () => {
    // Inline-only markup is not evidence of an HTML email: this is prose ABOUT html.
    expect(detectMessageBodyKind("Use <b> to bold")).toBe("text");
    expect(detectMessageBodyKind("<strong>x</strong> <em>y</em>")).toBe("text");
  });

  it("treats a real email document as html", () => {
    const body =
      '<div><p>Hello</p><table width="600"><tr><td style="padding:4px">1</td></tr></table></div>';
    expect(detectMessageBodyKind(body)).toBe("html");
  });

  it("treats a body built only from <br> as html", () => {
    expect(detectMessageBodyKind("line one<br>line two<br>line three")).toBe("html");
  });

  it("treats a bare anchor with href as html", () => {
    expect(detectMessageBodyKind('see <a href="https://example.com">the site</a>')).toBe("html");
  });

  it("treats an anchor without href as text", () => {
    expect(detectMessageBodyKind("see <a>the site</a>")).toBe("text");
  });

  it("treats a script block as html so that it is sanitised, not escaped", () => {
    expect(detectMessageBodyKind("<script>alert(1)</script>")).toBe("html");
  });

  it("does not throw on unclosed markup", () => {
    expect(() => detectMessageBodyKind("<div><p>unclosed")).not.toThrow();
    expect(detectMessageBodyKind("<div><p>unclosed")).toBe("html");
  });

  it("treats a body of only whitespace and markup-free text as text", () => {
    expect(detectMessageBodyKind("hello\r\nworld")).toBe("text");
  });
});
