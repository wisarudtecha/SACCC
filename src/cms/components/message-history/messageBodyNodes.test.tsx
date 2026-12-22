// @vitest-environment jsdom
//
// The security boundary for email bodies. Every assertion here is about what a browser would
// actually receive: the tree is rendered with `renderToStaticMarkup`, so a passed-through
// attribute or a kept <script> would show up in the string.
//
// The app never uses `dangerouslySetInnerHTML`; this module is why it does not have to.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildMessageBodyNodes, readSafeHref } from "./messageBodyNodes";

const markup = (html: string) => renderToStaticMarkup(<div>{buildMessageBodyNodes(html).nodes}</div>);

describe("buildMessageBodyNodes — structure", () => {
  it("renders paragraphs, lists and a table", () => {
    const html =
      "<p>Hello</p><ul><li>one</li><li>two</li></ul>" +
      "<table><thead><tr><th>H</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>";
    const out = markup(html);
    expect(out).toContain("<p>");
    expect(out).toContain("<ul>");
    expect(out).toContain("<li>");
    expect(out).toContain("<table>");
    expect(out).toContain("<th>");
    expect(out).toContain("<td>");
  });

  it("keeps a wide table inside an overflow container so it cannot widen the app", () => {
    const out = markup('<table width="600"><tr><td>wide</td></tr></table>');
    expect(out).toContain("overflow-x-auto");
  });

  it("unwraps an unknown wrapper but keeps its text", () => {
    const out = markup("<custom-tag>kept words</custom-tag>");
    expect(out).toContain("kept words");
    expect(out).not.toContain("custom-tag");
  });

  it("preserves text exactly, including '>' quoted lines", () => {
    const out = markup("<div>&gt; Case Number : D261217-00002</div>");
    expect(out).toContain("&gt; Case Number : D261217-00002");
  });
});

describe("buildMessageBodyNodes — dropped content", () => {
  it("drops <script> together with its contents", () => {
    const out = markup('<p>before</p><script>alert(1)</script><p>after</p>');
    expect(out).toContain("before");
    expect(out).toContain("after");
    expect(out).not.toContain("alert(1)");
    expect(out).not.toContain("<script");
  });

  it("drops style, iframe, object, embed, link, meta, form and inputs", () => {
    const html =
      '<style>p{color:red}</style><iframe src="https://x"></iframe>' +
      '<object data="x"></object><embed src="x">' +
      '<link rel="stylesheet" href="x"><meta charset="utf-8">' +
      '<form action="x"><input name="a"><button>go</button></form>';
    const out = markup(html);
    for (const forbidden of ["<style", "<iframe", "<object", "<embed", "<link", "<meta", "<form", "<input", "<button"]) {
      expect(out).not.toContain(forbidden);
    }
  });

  it("drops inline event handlers", () => {
    const out = markup('<p onclick="alert(1)" onmouseover="alert(2)">text</p>');
    expect(out).toContain("text");
    expect(out).not.toContain("onclick");
    expect(out).not.toContain("onmouseover");
    expect(out).not.toContain("alert");
  });

  it("drops class, id and data-* attributes", () => {
    const out = markup('<div class="app-modal" id="layout" data-x="1">body</div>');
    expect(out).toContain("body");
    expect(out).not.toContain("app-modal");
    expect(out).not.toContain("layout");
    expect(out).not.toContain("data-x");
  });
});

describe("buildMessageBodyNodes — inline styles", () => {
  it("keeps a safe inline style", () => {
    const out = markup('<p style="color: red; font-weight: bold; text-align: center">styled</p>');
    expect(out).toContain("color:red");
    expect(out).toContain("font-weight:bold");
    expect(out).toContain("text-align:center");
  });

  it("renders the editor's coloured span with text colour and background highlight", () => {
    const out = markup(
      '<p><span style="color: #b91c1c; background-color: #fef08a">important</span></p>'
    );
    expect(out).toContain("<span");
    expect(out).toContain("color:#b91c1c");
    expect(out).toContain("background-color:#fef08a");
    expect(out).toContain("important");
  });

  it("drops layout and script-bearing declarations", () => {
    const out = markup(
      '<p style="position: fixed; z-index: 9999; background-image: url(https://x/y.png); color: blue">x</p>'
    );
    expect(out).toContain("color:blue");
    expect(out).not.toContain("position");
    expect(out).not.toContain("z-index");
    expect(out).not.toContain("url(");
  });

  it("caps a shouty font size", () => {
    const out = markup('<p style="font-size: 72px">loud</p>');
    expect(out).toContain("font-size:1.25rem");
  });
});

describe("buildMessageBodyNodes — links", () => {
  it("renders an http(s) link as an anchor that opens safely", () => {
    const out = markup('<a href="https://example.com/a">site</a>');
    expect(out).toContain('href="https://example.com/a"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    expect(out).toContain('target="_blank"');
  });

  it("keeps mailto and tel links", () => {
    expect(markup('<a href="mailto:a@b.c">mail</a>')).toContain('href="mailto:a@b.c"');
    expect(markup('<a href="tel:+66123456789">call</a>')).toContain('href="tel:+66123456789"');
  });

  it("refuses javascript: and data: hrefs but keeps the words", () => {
    const js = markup('<a href="javascript:alert(1)">click</a>');
    expect(js).toContain("click");
    expect(js).not.toContain("javascript:");
    expect(js).not.toContain("<a ");

    const data = markup('<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>');
    expect(data).not.toContain("data:");
    expect(data).not.toContain("<a ");
  });

  it("refuses obfuscated schemes", () => {
    for (const href of ["java\nscript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "java\tscript:alert(1)"]) {
      expect(markup(`<a href="${href}">x</a>`)).not.toMatch(/<a\s/);
    }
  });

  it("refuses a relative href, which has no meaning in an email", () => {
    expect(markup('<a href="/local">x</a>')).not.toMatch(/<a\s/);
  });
});

describe("readSafeHref", () => {
  it("accepts the four allowed schemes and rejects everything else", () => {
    expect(readSafeHref("https://a.b/c?d=1#e")).toBe("https://a.b/c?d=1#e");
    expect(readSafeHref("http://a.b")).toBe("http://a.b");
    expect(readSafeHref("mailto:a@b.c")).toBe("mailto:a@b.c");
    expect(readSafeHref("tel:+661")).toBe("tel:+661");
    expect(readSafeHref("javascript:alert(1)")).toBeNull();
    expect(readSafeHref("file:///etc/passwd")).toBeNull();
    expect(readSafeHref("vbscript:msgbox(1)")).toBeNull();
    expect(readSafeHref("")).toBeNull();
    expect(readSafeHref(null)).toBeNull();
  });
});

describe("buildMessageBodyNodes — images", () => {
  it("drops remote images and reports how many", () => {
    const result = buildMessageBodyNodes(
      '<p>logo</p><img src="https://tracker.example/p.gif"><img src="cid:logo">'
    );
    expect(result.droppedImages).toBe(2);
    const out = renderToStaticMarkup(<div>{result.nodes}</div>);
    expect(out).not.toContain("<img");
    expect(out).not.toContain("tracker.example");
  });

  it("reports zero when there is nothing to drop", () => {
    expect(buildMessageBodyNodes("<p>no images</p>").droppedImages).toBe(0);
  });
});
