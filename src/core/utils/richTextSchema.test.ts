// src/core/utils/richTextSchema.test.ts
//
// The inspection is the guard that keeps the Email Template form from handing a
// record to the editor when the editor would rewrite it. These cases pin what it
// reports, and — just as important — what it stays quiet about: a warning that
// fires on harmless markup would train everyone to ignore it.
import { describe, expect, it } from "vitest";
import {
  RICH_TEXT_ALLOWED_TAGS,
  RICH_TEXT_HEADING_LEVELS,
  describeRichTextInspection,
  inspectRichTextHtml,
  isRichTextHtmlEmpty
} from "./richTextSchema";

describe("inspectRichTextHtml", () => {
  it("accepts the markup the editor itself produces", () => {
    const body = [
      "<p>Dear {{assigneeName}},</p>",
      "<h1>Case {{caseId}}</h1>",
      "<p><strong>bold</strong> <em>italic</em> <u>under</u> <s>struck</s></p>",
      "<ul><li>one</li></ul>",
      '<ol start="3"><li>three</li></ol>',
      '<p><a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com">link</a></p>',
      '<p><span style="color: #b91c1c; background-color: #fef08a">coloured</span></p>',
      "<blockquote><p>quoted</p></blockquote>",
      "<pre><code>code</code></pre>",
      "<hr>",
      "<p>a<br>b</p>"
    ].join("");

    const inspection = inspectRichTextHtml(body);

    expect(inspection).toEqual({
      isRepresentable: true,
      unsupportedTags: [],
      unsupportedAttributes: []
    });
  });

  it("reports elements the schema does not keep, in document order and once each", () => {
    const inspection = inspectRichTextHtml(
      "<div><span>a</span><span>b</span></div><table><tr><td>c</td></tr></table>"
    );

    expect(inspection.isRepresentable).toBe(false);
    // A bare span carries no styling and its words survive, so it is not reported
    // as lost the way a div/table would be.
    expect(inspection.unsupportedTags).toEqual(["div", "table", "tr", "td"]);
  });

  it("reports inline CSS on an element the schema keeps, because it changes the rendering", () => {
    const inspection = inspectRichTextHtml('<p style="color:#f00">red</p>');

    expect(inspection.isRepresentable).toBe(false);
    expect(inspection.unsupportedTags).toEqual([]);
    expect(inspection.unsupportedAttributes).toEqual(["style"]);
  });

  it("reports span style values outside the palette or beyond the two colour properties", () => {
    expect(inspectRichTextHtml('<p><span style="color: #ff0000">red</span></p>')).toEqual({
      isRepresentable: false,
      unsupportedTags: [],
      unsupportedAttributes: ["style"]
    });
    expect(
      inspectRichTextHtml('<p><span style="color: #b91c1c; font-size: 40px">big</span></p>')
    ).toEqual({
      isRepresentable: false,
      unsupportedTags: [],
      unsupportedAttributes: ["style"]
    });
  });

  it("stays quiet about attributes that cannot change what a recipient sees", () => {
    // Word/Outlook-authored HTML is full of these; none of them render without a
    // stylesheet, so refusing the record would be noise.
    const inspection = inspectRichTextHtml(
      '<p class="MsoNormal" id="para-1" dir="ltr" data-x="1" aria-hidden="true">text</p>'
    );

    expect(inspection.isRepresentable).toBe(true);
  });

  it("reads tags whose attribute values contain '>'", () => {
    const inspection = inspectRichTextHtml('<p><a title="a > b" href="https://example.com">x</a></p>');

    expect(inspection.isRepresentable).toBe(true);
  });

  it("does not read tags out of a comment", () => {
    const inspection = inspectRichTextHtml("<p>text</p><!-- <div>old layout</div> -->");

    expect(inspection.isRepresentable).toBe(true);
  });

  it("treats a body with no markup as representable", () => {
    expect(inspectRichTextHtml("just text").isRepresentable).toBe(true);
    expect(inspectRichTextHtml("").isRepresentable).toBe(true);
  });
});

describe("describeRichTextInspection", () => {
  it("names what would be dropped so the warning is specific", () => {
    const description = describeRichTextInspection(
      inspectRichTextHtml('<div><p style="margin:0">x</p></div>')
    );

    expect(description).toBe("<div> · style=\"\"");
  });

  it("is empty when nothing would be dropped", () => {
    expect(describeRichTextInspection(inspectRichTextHtml("<p>x</p>"))).toBe("");
  });
});

describe("isRichTextHtmlEmpty", () => {
  it("treats what the editor calls empty as empty", () => {
    for (const body of ["", "   ", "<p></p>", "<p><br></p>", "<p>&nbsp;</p>", "<p></p><p></p>"]) {
      expect(isRichTextHtmlEmpty(body)).toBe(true);
    }
  });

  it("counts a placeholder token as content", () => {
    expect(isRichTextHtmlEmpty("<p>{{caseId}}</p>")).toBe(false);
    expect(isRichTextHtmlEmpty("<p> {{caseId}} </p>")).toBe(false);
  });

  it("counts formatting with text as content", () => {
    expect(isRichTextHtmlEmpty("<ul><li><strong>x</strong></li></ul>")).toBe(false);
  });

  it("ignores a comment on its own", () => {
    expect(isRichTextHtmlEmpty("<p><!-- note --></p>")).toBe(true);
  });
});

describe("the tag list", () => {
  it("covers every heading level the schema is configured with", () => {
    for (const level of RICH_TEXT_HEADING_LEVELS) {
      expect(RICH_TEXT_ALLOWED_TAGS).toContain(`h${level}`);
    }
  });
});
