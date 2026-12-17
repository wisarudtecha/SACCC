// src/cms/utils/messageBodyKind.ts
//
// Is this email body HTML, or plain text?
//
// The naive test — "does it contain a `<`" — is wrong in both directions on real data: the
// captured plain-text body in `src/core/mocks/messageHistoryCURL.sh` contains
// `SuperApp - Lotus <callvoice...@gmail.com>` (an angle bracket), while an HTML email may
// contain no angle bracket at all in its readable text. So the body is PARSED with an inert
// `DOMParser` document and the decision is made on what the parser produced.
//
// A parse alone is still not enough: `Use <b> to bold` parses into a <b> element, and it is
// prose. Only STRUCTURAL markup counts as evidence of an email DOCUMENT — block containers,
// line breaks, tables, lists, headings, dropped-for-safety elements, and an anchor that
// actually carries an href. Inline-only markup (b/i/u/em/strong/span/s) stays text.
//
// A body classified as HTML is rendered through the allowlist re-emitter in
// `src/cms/components/message-history/messageBodyNodes.ts`, never as raw HTML.

export type MessageBodyKind = "html" | "text";

/** Elements that mean "this is a document", not "this sentence mentions a tag". */
const STRUCTURAL_TAGS = new Set([
  "div", "p", "br", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption",
  "colgroup", "col", "ul", "ol", "li", "dl", "dt", "dd", "blockquote", "pre", "center",
  "h1", "h2", "h3", "h4", "h5", "h6", "hr", "section", "article", "header", "footer",
  // Present only in markup, and dropped again when rendering:
  "script", "style", "iframe", "object", "embed", "form", "img"
]);

/**
 * `"html"` when the body parses into structural markup, `"text"` otherwise (including for an
 * empty or non-string body). Never throws: malformed markup simply parses to what it parses.
 */
export const detectMessageBodyKind = (
  body: string | null | undefined
): MessageBodyKind => {
  if (typeof body !== "string") {
    return "text";
  }
  const source = body.trim();
  if (source === "" || !source.includes("<")) {
    return "text";
  }

  // Inert document: nothing loads, nothing runs, no resource is fetched.
  const parsed = new DOMParser().parseFromString(source, "text/html");

  // Scanned DOCUMENT-wide, not just `body`: metadata elements (`script`, `style`, `link`) are
  // placed in `<head>` by the HTML parser, and a body of `<script>…</script>` would otherwise
  // look like plain text. `html`, `head` and `body` themselves are not structural evidence, so
  // they are not in the set below.
  for (const element of Array.from(parsed.querySelectorAll("*"))) {
    const tag = element.tagName.toLowerCase();
    if (STRUCTURAL_TAGS.has(tag)) {
      return "html";
    }
    if (tag === "a" && (element.getAttribute("href") ?? "").trim() !== "") {
      return "html";
    }
  }

  return "text";
};
