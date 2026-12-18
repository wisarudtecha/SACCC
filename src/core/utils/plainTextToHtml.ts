// src/core/utils/plainTextToHtml.ts
//
// The two conversions a message composer cannot avoid, in one place so no form re-implements them.
//
// WHY THIS EXISTS
// ---------------
// The Send API accepts only HTML (`EscalationEmailInput.body: String!`) and has no `contentType`
// field, so the frontend is the layer that guarantees a submitted body really is HTML. A person
// composing a message in a plain textarea is therefore writing text that must be ESCAPED and turned
// into paragraphs before it leaves the browser — never interpreted.
//
// The other direction exists because the body editor offers both modes: switching from rich text to
// plain text must keep the words (and the placeholder tokens) rather than silently emptying the
// field. Formatting is lost in that direction by definition, which is why the switch says so.
//
// WHAT IT NEVER DOES
// ------------------
// - It never treats plain text as markup: `<b>` typed by a person becomes `&lt;b&gt;`.
// - It never touches a placeholder token. `{{case.id}}` is ordinary text to this module; the
//   backend is the only thing that substitutes it.
// - It never emits anything but `<p>`, `<br>` and escaped text, so a submitted body cannot carry
//   an attribute, a script or a style the composer did not intend.

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

/**
 * Escape the five characters that mean something in HTML.
 *
 * One pass over a character class, so an `&` that is already part of an entity is escaped as well
 * (`&lt;` -> `&amp;lt;`) and renders as the literal text the author typed.
 */
export const escapeHtmlText = (text: string): string =>
  typeof text === "string" ? text.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character] ?? character) : "";

/**
 * Plain text -> HTML paragraphs.
 *
 * Every line becomes its own `<p>`, because that is what keeps the recipient's mail client from
 * joining them; a blank line becomes `<p><br></p>`, which is the one spelling of a visible blank
 * line every client renders. Trailing blank lines are dropped (`"one\n"` is one paragraph, not
 * two), and blank input is `""` rather than `<p></p>` so "empty" stays empty for validation.
 */
export const plainTextToHtml = (text: string): string => {
  if (typeof text !== "string" || text.trim() === "") {
    return "";
  }

  const lines = text.split(/\r\n|\r|\n/);
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }
  if (lines.length === 0) {
    return "";
  }

  return lines
    .map((line) => (line.trim() === "" ? "<p><br></p>" : `<p>${escapeHtmlText(line)}</p>`))
    .join("");
};

/**
 * Elements that start a new line once rendered. `div` is included because stored bodies and mail
 * clients use it as a paragraph.
 */
const LINE_BLOCK_SELECTOR = "p, div, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, th";

/**
 * HTML -> plain text.
 *
 * Parsed with an inert `DOMParser` document (nothing loads, nothing runs), then walked by element
 * rather than by string surgery, so an entity is decoded to the character it stands for and a
 * `<br>` becomes a newline instead of a space.
 *
 * Two details that keep the result faithful:
 *  - an EMPTY block (`<p></p>`, `<p><br></p>`) counts as ONE blank line: its own boundary supplies
 *    the newline, so the `<br>` inside it must not supply a second one;
 *  - a block that CONTAINS another line block (`<div><p>a</p></div>`) contributes its boundary only
 *    once, from the innermost block, or every nested level would add an empty line.
 *
 * Whitespace-only text nodes that contain a newline are removed first: a pretty-printed body
 * (`<p>a</p>\n  <p>b</p>`) is indented source, not content, and reading `textContent` without this
 * would turn one blank line of markup into a paragraph break.
 */
export const htmlToPlainText = (html: string): string => {
  if (typeof html !== "string" || html.trim() === "") {
    return "";
  }

  const document = new DOMParser().parseFromString(html, "text/html");
  const body = document.body;
  if (!body) {
    return "";
  }

  // 1. Indentation between blocks is markup, not content.
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const indentation: Text[] = [];
  let textNode = walker.nextNode();
  while (textNode) {
    const node = textNode as Text;
    if (node.data.trim() === "" && node.data.includes("\n")) {
      indentation.push(node);
    }
    textNode = walker.nextNode();
  }
  indentation.forEach((node) => node.remove());

  const isBlankBlock = (element: Element): boolean => {
    if (element.textContent && element.textContent.trim() !== "") {
      return false;
    }
    // Nothing but line breaks (or nothing at all): the block boundary is the line break.
    return Array.from(element.childNodes).every(
      (child) =>
        child.nodeType === Node.TEXT_NODE ||
        (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName.toLowerCase() === "br")
    );
  };

  const blocks = Array.from(body.querySelectorAll(LINE_BLOCK_SELECTOR));
  const isInnermost = (element: Element): boolean => element.querySelector(LINE_BLOCK_SELECTOR) === null;
  const blocksWithText = blocks.filter((element) => isInnermost(element) && !isBlankBlock(element));

  // 2. A blank block: keep the boundary, drop the redundant line break.
  blocks.filter((element) => isInnermost(element) && isBlankBlock(element)).forEach((element) => {
    Array.from(element.querySelectorAll("br")).forEach((br) => br.remove());
  });

  // 3. A remaining line break inside a line of text is a newline.
  blocksWithText.forEach((element) => {
    Array.from(element.querySelectorAll("br")).forEach((br) => {
      br.replaceWith(document.createTextNode("\n"));
    });
  });

  // 4. One newline after each innermost block, i.e. one per rendered line.
  blocks
    .filter((element) => isInnermost(element))
    .forEach((element) => {
      element.after(document.createTextNode("\n"));
    });

  const lines = (body.textContent ?? "").split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }
  while (lines.length > 0 && lines[0].trim() === "" && lines.length === 1) {
    lines.pop();
  }
  return lines.join("\n");
};
