// src/core/components/rich-text/richTextRoundTrip.test.ts
//
// The HTML compatibility proof for the shared Rich Text Editor.
//
// It builds the editor from `createRichTextExtensions()` — the SAME schema the
// component uses — loads a body, exports it with `getHTML()` and compares. That is
// the only way to know what the email body actually becomes when an admin opens an
// existing template and presses Save: Tiptap does not promise byte-for-byte
// preservation, so the meaningful question is whether CONTENT survives.
//
// What is asserted for every representative sample:
//   1. the visible text is unchanged (nothing silently disappears);
//   2. placeholder tokens (`{{caseId}}`) are still there, as text;
//   3. the formatting that matters is still the same KIND of markup;
//   4. what the schema does NOT keep is asserted to be dropped, so the list in
//      `@/core/utils/richTextSchema` and the behaviour stay in step — that drop is
//      what the Email Template form's compatibility guard exists to prevent.
//
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextEditorExtensions";
import { readRichTextSpanStyle } from "@/core/utils/richTextColors";
import { inspectRichTextHtml, isRichTextHtmlEmpty } from "@/core/utils/richTextSchema";

let editor: Editor | null = null;

/** Load `html` into the real editor schema and serialize it back out. */
const roundTrip = (html: string): string => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: createRichTextExtensions(),
    content: html
  });
  const output = editor.getHTML();
  editor.destroy();
  editor = null;
  element.remove();
  return output;
};

/** Visible text of an HTML string, collapsed the way a reader would see it. */
const visibleText = (html: string): string => {
  const container = document.createElement("div");
  container.innerHTML = html;
  return (container.textContent ?? "").replace(/\s+/g, " ").trim();
};

afterEach(() => {
  editor?.destroy();
  editor = null;
});

describe("email body round trip", () => {
  it("keeps a paragraph and its placeholder token", () => {
    const source = "<p>Hello {{customerName}}</p>";

    expect(roundTrip(source)).toBe("<p>Hello {{customerName}}</p>");
  });

  it("keeps the prompt's escalation sample: bold, italic, underline, link and lists", () => {
    const source = [
      "<p>Dear {{assigneeName}},</p>",
      "<p>Case <strong>{{caseId}}</strong> requires <em>your</em> attention.</p>",
      "<p><u>SLA</u>: 4 hours</p>",
      "<ul><li>Customer: {{customerName}}</li><li>Priority: {{priority}}</li></ul>",
      "<ol><li>Review the case</li><li>Contact the customer</li></ol>",
      '<p><a href="https://example.com/case/{{caseId}}">Open the case</a></p>'
    ].join("");

    const output = roundTrip(source);

    // 1. Nothing disappears from the message a recipient would read.
    expect(visibleText(output)).toBe(visibleText(source));
    // 2. Every token survives, since the backend replaces them at send time.
    for (const token of ["{{assigneeName}}", "{{caseId}}", "{{customerName}}", "{{priority}}"]) {
      expect(output).toContain(token);
      expect(visibleText(output)).toContain(token);
    }
    // 3. The formatting is still the same kind of markup.
    expect(output).toContain("<strong>{{caseId}}</strong>");
    expect(output).toContain("<em>your</em>");
    expect(output).toContain("<u>SLA</u>");
    expect(output).toContain("<ul>");
    expect(output).toContain("<ol>");
    expect(output).toContain('href="https://example.com/case/{{caseId}}"');
    // The link keeps the safe target/rel the extension is configured with.
    expect(output).toContain('target="_blank"');
    expect(output).toContain("noopener");
  });

  it("keeps headings 1 to 6, blockquote and hard breaks", () => {
    const source =
      "<h1>Title</h1><h2>Sub</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>" +
      "<p>line one<br>line two</p><blockquote><p>quoted</p></blockquote>";

    const output = roundTrip(source);

    for (const tag of ["h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "br"]) {
      expect(output).toContain(`<${tag}>`);
    }
    expect(visibleText(output)).toBe(visibleText(source));
  });

  it("keeps the entities and non-breaking spaces a stored body may contain", () => {
    const source = "<p>a &amp; b &lt;c&gt; d&nbsp;e</p>";

    const output = roundTrip(source);

    expect(visibleText(output)).toBe(visibleText(source));
  });

  it("normalizes <b>/<i> to <strong>/<em> without losing the text", () => {
    // The previous Textarea accepted any spelling; the editor writes one. That is a
    // tag-NAME change, not a content change, and the sent email renders the same.
    const output = roundTrip("<p><b>bold</b> and <i>italic</i></p>");

    expect(output).toContain("<strong>bold</strong>");
    expect(output).toContain("<em>italic</em>");
    expect(visibleText(output)).toBe("bold and italic");
  });

  it("round-trips palette text colour and background highlight on one span", () => {
    const source =
      '<p><span style="color: #b91c1c; background-color: #fef08a">important</span></p>';

    const output = roundTrip(source);
    // The DOM serializer normalizes inline colours to rgb(); the stored HTML is
    // still the same palette value, and `readRichTextSpanStyle` reads both forms.
    const span = document.createElement("div");
    span.innerHTML = output;
    const spanElement = span.querySelector("span");
    expect(spanElement).not.toBeNull();
    expect(readRichTextSpanStyle(spanElement?.getAttribute("style"))).toEqual({
      color: "#b91c1c",
      backgroundColor: "#fef08a",
      hasUnsupportedDeclaration: false
    });
    expect(visibleText(output)).toBe("important");
  });

  it("keeps a placeholder token inside a coloured span", () => {
    const output = roundTrip('<p><span style="color: #1d4ed8">{{caseId}}</span></p>');

    expect(output).toContain("{{caseId}}");
    const container = document.createElement("div");
    container.innerHTML = output;
    expect(readRichTextSpanStyle(container.querySelector("span")?.getAttribute("style")).color).toBe(
      "#1d4ed8"
    );
    expect(visibleText(output)).toBe("{{caseId}}");
  });

  it("drops colours and style declarations outside the palette", () => {
    const output = roundTrip(
      '<p><span style="color: #ff0000; font-size: 16px">red</span></p>'
    );

    expect(output).not.toContain("style=");
    expect(output).not.toContain("<span");
    expect(visibleText(output)).toBe("red");
  });

  it("treats a palette-coloured span as representable in both hex and rgb forms", () => {
    expect(
      inspectRichTextHtml(
        '<p><span style="color: #b91c1c; background-color: #fef08a">important</span></p>'
      ).isRepresentable
    ).toBe(true);
    expect(
      inspectRichTextHtml(
        '<p><span style="color: rgb(185, 28, 28); background-color: rgb(254, 240, 138)">important</span></p>'
      ).isRepresentable
    ).toBe(true);
  });

  it("reports span style values outside the palette as lost", () => {
    const inspection = inspectRichTextHtml(
      '<p><span style="color: #ff0000">red</span></p>'
    );

    expect(inspection.isRepresentable).toBe(false);
    expect(inspection.unsupportedAttributes).toEqual(["style"]);
    expect(roundTrip('<p><span style="color: #ff0000">red</span></p>')).toBe("<p>red</p>");
  });

  it("drops markup the schema does not have, which is why the guard exists", () => {
    // Documented, not accidental: these are exactly the inputs the Email Template
    // form refuses to hand to the editor (see richTextSchema's inspection).
    const source =
      '<div><span style="color:#ff0000">red</span>' +
      "<table><tr><td>cell</td></tr></table>" +
      '<p style="text-align:center">centred</p></div>';

    const inspection = inspectRichTextHtml(source);
    const output = roundTrip(source);

    expect(inspection.isRepresentable).toBe(false);
    expect(inspection.unsupportedTags).toEqual(["div", "table", "tr", "td"]);
    // Reported from the span (non-palette colour) and the <p> (text-align), both of
    // whose tags the editor DOES keep — a dropped tag takes its own attributes with
    // it, so only surviving elements are inspected for them.
    expect(inspection.unsupportedAttributes).toEqual(["style"]);
    // Confirm the warning is truthful: the editor really does lose it.
    expect(output).not.toContain("<div");
    expect(output).not.toContain("style=");
    // The words themselves are kept; only the layout is gone, so the guard's job is
    // to warn before saving, not to claim the text vanishes.
    expect(visibleText(output)).toBe("redcellcentred");
  });
});

describe("an empty editor", () => {
  it("serializes an empty document as an empty paragraph, which is not content", () => {
    expect(roundTrip("")).toBe("<p></p>");
    expect(isRichTextHtmlEmpty(roundTrip(""))).toBe(true);
    expect(isRichTextHtmlEmpty("<p><br></p>")).toBe(true);
  });

  it("treats a lone placeholder token as content", () => {
    expect(isRichTextHtmlEmpty("<p>{{caseId}}</p>")).toBe(false);
  });
});
