// @vitest-environment jsdom
//
// `plainTextToHtml` is what makes a manually composed message valid for a Send API that only
// accepts HTML: the textarea holds plain text, the backend receives paragraphs. `htmlToPlainText`
// is the other direction, used when the reader switches the body editor from rich text to plain
// text, so a mode switch cannot silently lose the words.
//
// The two are tested together because the property that matters is the round trip: whatever a
// person types in plain mode must survive going to HTML and back, with the placeholder tokens
// (`{{case.id}}`) untouched — the backend replaces those, not us.
//
// jsdom is required: `htmlToPlainText` parses with an inert DOMParser document, which is what keeps
// a body whose text contains `<b>` from being treated as markup.
import { describe, expect, it } from "vitest";
import { escapeHtmlText, htmlToPlainText, plainTextToHtml } from "./plainTextToHtml";

describe("escapeHtmlText", () => {
  it("escapes the five markup-significant characters", () => {
    expect(escapeHtmlText(`<b>a & b "c" 'd'</b>`)).toBe(
      "&lt;b&gt;a &amp; b &quot;c&quot; &#39;d&#39;&lt;/b&gt;"
    );
  });

  it("escapes the ampersand first, so an entity is not double-escaped into nonsense", () => {
    expect(escapeHtmlText("&lt;")).toBe("&amp;lt;");
  });
});

describe("plainTextToHtml", () => {
  it("wraps each line in its own paragraph and keeps a placeholder token verbatim", () => {
    expect(plainTextToHtml("Hello {{customerName}}\n\nYour case {{case.id}} has been updated.")).toBe(
      "<p>Hello {{customerName}}</p><p><br></p><p>Your case {{case.id}} has been updated.</p>"
    );
  });

  it("escapes markup characters instead of interpreting them", () => {
    expect(plainTextToHtml("Use <b> & </p>")).toBe("<p>Use &lt;b&gt; &amp; &lt;/p&gt;</p>");
  });

  it("returns an empty string for blank input and drops trailing blank lines", () => {
    expect(plainTextToHtml("")).toBe("");
    expect(plainTextToHtml("   ")).toBe("");
    expect(plainTextToHtml("one\n\n")).toBe("<p>one</p>");
  });

  it("normalises CRLF input the same way as LF", () => {
    expect(plainTextToHtml("a\r\n\r\nb")).toBe("<p>a</p><p><br></p><p>b</p>");
  });

  it("never emits a tag the text did not ask for", () => {
    expect(plainTextToHtml("<script>alert(1)</script>")).toBe(
      "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>"
    );
  });
});

describe("htmlToPlainText", () => {
  it("turns paragraphs into lines and a blank paragraph into a blank line", () => {
    expect(htmlToPlainText("<p>a</p><p>b</p>")).toBe("a\nb");
    expect(htmlToPlainText("<p>a</p><p><br></p><p>b</p>")).toBe("a\n\nb");
  });

  it("turns a line break inside a paragraph into a newline", () => {
    expect(htmlToPlainText("<p>a<br>b</p>")).toBe("a\nb");
  });

  it("decodes entities back to the characters they stand for", () => {
    expect(htmlToPlainText("<p>&lt;b&gt; &amp; &quot;c&quot;</p>")).toBe(`<b> & "c"`);
  });

  it("returns an empty string for empty or tag-free-empty markup", () => {
    expect(htmlToPlainText("")).toBe("");
    expect(htmlToPlainText("<p></p>")).toBe("");
  });

  it("keeps a placeholder token as text", () => {
    expect(htmlToPlainText("<p>Case {{case.id}}</p>")).toBe("Case {{case.id}}");
  });
});

describe("plain text round trip", () => {
  it("returns exactly what was typed, line breaks and token included", () => {
    const source = "Line one\nLine <two> & three\n\nAfter a blank line {{case.id}}";
    expect(htmlToPlainText(plainTextToHtml(source))).toBe(source);
  });
});
