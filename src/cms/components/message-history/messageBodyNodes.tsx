// src/cms/components/message-history/messageBodyNodes.tsx
//
// The security boundary for an email body.
//
// The app has no `dangerouslySetInnerHTML` anywhere, and this module is why it does not need
// one: the body is parsed with an inert `DOMParser` document and re-emitted as React
// elements, keeping only an allowlist of email-safe tags and attributes. React then escapes
// every text node itself, so there is no path from the payload to executable markup.
//
// What the allowlist keeps: paragraphs, line breaks, headings, lists, tables, blockquotes,
// preformatted text, links, emphasis, and a small set of inline style properties — the things
// that make an email readable.
//
// What it refuses, each for a reason:
//   - script / style / iframe / object / embed / link / meta / form controls and the rest of
//     DROPPED_TAGS: they execute, navigate, submit, or restyle the page.
//   - every attribute except an explicit per-tag list: `class`, `id` and `data-*` would let an
//     email restyle or collide with the application's own markup, and `on*` would execute.
//   - any href whose scheme is not http/https/mailto/tel, checked AFTER whitespace and control
//     characters are removed, which is what defeats `java\nscript:` and `JaVaScRiPt:`.
//   - images, including tracking pixels: rendering them would make every recipient's client
//     fetch a remote resource on open. They are counted so the reader can be told once.
//
// The same approach as `src/core/components/rich-text/RichTextPreview.tsx`, extended to the
// table/styling vocabulary real emails use.

import React from "react";

export interface MessageBodyNodes {
  nodes: React.ReactNode[];
  /** How many images the body contained and this renderer refused to load. */
  droppedImages: number;
}

/** Elements that are rendered as themselves. */
const ALLOWED_TAGS = new Set([
  "p", "div", "span", "br", "hr", "center", "font",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
  "ul", "ol", "li", "dl", "dt", "dd",
  "blockquote", "pre", "code",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "strong", "b", "em", "i", "u", "s", "strike", "small", "sub", "sup"
]);

/** Elements removed together with everything inside them. `img` is handled separately. */
const DROPPED_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "link", "meta", "base", "noscript",
  "template", "form", "input", "button", "textarea", "select", "option",
  "svg", "video", "audio", "canvas", "map", "area", "frame", "frameset"
]);

/** Inline declarations an email may keep. Anything else is discarded. */
const ALLOWED_STYLE_PROPERTIES = new Set([
  "color", "background-color", "font-weight", "font-style", "text-decoration",
  "text-align", "font-size", "line-height", "white-space", "border", "border-collapse",
  "vertical-align", "padding", "margin", "width", "max-width", "height"
]);

/** Values that are not styling: they fetch, position over the app, or execute. */
const FORBIDDEN_STYLE_VALUE = /url\s*\(|expression|javascript:|behavior|@import|position|z-index/i;

/** A body may not shout: anything larger is clamped to this. */
const MAX_FONT_SIZE = "1.25rem";
const MAX_FONT_PX = 20;
const MAX_FONT_REM = 1.25;

const ALLOWED_HREF_SCHEMES = ["http:", "https:", "mailto:", "tel:"];

/**
 * A link target that is safe to hand to an anchor, or `null`.
 *
 * All whitespace and control characters are stripped FIRST, so an obfuscated scheme
 * (`java\nscript:`) cannot slip past the scheme test. Only absolute targets with an allowed
 * scheme survive: a relative href has no meaning in an email.
 */
export const readSafeHref = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\s\u0000-\u001f\u007f]+/g, "");
  if (cleaned === "") {
    return null;
  }
  const lowered = cleaned.toLowerCase();
  const scheme = ALLOWED_HREF_SCHEMES.find(candidate => lowered.startsWith(candidate));
  if (!scheme) {
    return null;
  }
  // "https:" alone is not a destination.
  return cleaned.length > scheme.length ? cleaned : null;
};

const clampFontSize = (value: string): string => {
  const match = /^(\d+(?:\.\d+)?)(px|pt|rem|em|%)?$/i.exec(value.trim());
  if (!match) {
    return MAX_FONT_SIZE;
  }
  const amount = Number(match[1]);
  const unit = (match[2] ?? "px").toLowerCase();
  const tooLarge = (unit === "px" && amount > MAX_FONT_PX)
    || ((unit === "rem" || unit === "em") && amount > MAX_FONT_REM)
    || (unit === "pt" && amount > MAX_FONT_PX * 0.75)
    || unit === "%";
  return tooLarge ? MAX_FONT_SIZE : value.trim();
};

/** `background-color` -> `backgroundColor`, so React does not warn about the hyphen. */
const toCamelCase = (property: string): string =>
  property.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());

const readSafeStyle = (value: string | null): React.CSSProperties | undefined => {
  if (!value) {
    return undefined;
  }
  const style: Record<string, string> = {};
  for (const declaration of value.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator <= 0) {
      continue;
    }
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const raw = declaration.slice(separator + 1).trim();
    if (!ALLOWED_STYLE_PROPERTIES.has(property) || raw === "" || FORBIDDEN_STYLE_VALUE.test(raw)) {
      continue;
    }
    style[toCamelCase(property)] = property === "font-size" ? clampFontSize(raw) : raw;
  }
  return Object.keys(style).length > 0 ? (style as React.CSSProperties) : undefined;
};

/** The attributes an allowed tag may keep. Everything else is discarded. */
const readAllowedAttributes = (element: Element, tag: string): Record<string, unknown> => {
  const attributes: Record<string, unknown> = {};

  const style = readSafeStyle(element.getAttribute("style"));
  if (style) {
    attributes.style = style;
  }

  if (tag === "a") {
    const href = readSafeHref(element.getAttribute("href"));
    if (href) {
      attributes.href = href;
      // A new tab, and no referrer or ranking hand-off.
      attributes.target = "_blank";
      attributes.rel = "noopener noreferrer nofollow";
    }
    const title = element.getAttribute("title");
    if (title) {
      attributes.title = title;
    }
    return attributes;
  }

  if (tag === "td" || tag === "th") {
    const colSpan = element.getAttribute("colspan");
    const rowSpan = element.getAttribute("rowspan");
    const align = element.getAttribute("align");
    if (colSpan && /^\d{1,3}$/.test(colSpan)) {
      attributes.colSpan = Number(colSpan);
    }
    if (rowSpan && /^\d{1,3}$/.test(rowSpan)) {
      attributes.rowSpan = Number(rowSpan);
    }
    if (align && /^(left|right|center|justify)$/i.test(align)) {
      attributes.align = align.toLowerCase();
    }
    return attributes;
  }

  if (tag === "table") {
    const border = element.getAttribute("border");
    const cellPadding = element.getAttribute("cellpadding");
    const cellSpacing = element.getAttribute("cellspacing");
    if (border && /^\d{1,2}$/.test(border)) {
      attributes.border = Number(border);
    }
    if (cellPadding && /^\d{1,3}$/.test(cellPadding)) {
      attributes.cellPadding = Number(cellPadding);
    }
    if (cellSpacing && /^\d{1,3}$/.test(cellSpacing)) {
      attributes.cellSpacing = Number(cellSpacing);
    }
  }

  return attributes;
};

const isRefusedHref = (element: Element, tag: string): boolean =>
  tag === "a" && readSafeHref(element.getAttribute("href")) === null;

const renderNodes = (
  nodes: ArrayLike<ChildNode>,
  counter: { droppedImages: number },
  keyPrefix = ""
): React.ReactNode[] => {
  const rendered: React.ReactNode[] = [];

  Array.from(nodes).forEach((node, index) => {
    const key = `${keyPrefix}${index}`;

    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      // Whitespace-only runs that contain a newline are source indentation, not content;
      // a single space between words is content and is kept.
      if (text.trim() === "" && text.includes("\n")) {
        return;
      }
      rendered.push(<React.Fragment key={key}>{text}</React.Fragment>);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      // Comments and anything else are not content.
      return;
    }

    const element = node as Element;
    const tag = element.tagName.toLowerCase();

    if (tag === "img") {
      counter.droppedImages += 1;
      return;
    }

    if (DROPPED_TAGS.has(tag)) {
      return;
    }

    const children = renderNodes(element.childNodes, counter, `${key}-`);

    if (!ALLOWED_TAGS.has(tag)) {
      // An unknown wrapper still holds the writer's words; keep those, drop the tag.
      rendered.push(<React.Fragment key={key}>{children}</React.Fragment>);
      return;
    }

    if (tag === "br") {
      rendered.push(<br key={key} />);
      return;
    }

    if (tag === "hr") {
      rendered.push(<hr key={key} style={{ borderTopWidth: 1, borderColor: "currentColor", opacity: 0.25 }} />);
      return;
    }

    if (tag === "a" && isRefusedHref(element, tag)) {
      // Styled as a link but not one, and the refused address is deliberately NOT put in
      // `title`: an unsafe scheme has no business being rendered anywhere.
      rendered.push(
        <span key={key} className="underline decoration-dotted">
          {children}
        </span>
      );
      return;
    }

    if (tag === "table") {
      // A 600px table is normal in email; it must scroll, not widen the application.
      rendered.push(
        <div key={key} className="max-w-full overflow-x-auto">
          {React.createElement(tag, { ...readAllowedAttributes(element, tag), children })}
        </div>
      );
      return;
    }

    rendered.push(React.createElement(tag, { key, ...readAllowedAttributes(element, tag) }, children));
  });

  return rendered;
};

/**
 * Turn an email body's HTML into React nodes.
 *
 * Deterministic and side-effect free: the same string always yields the same tree, and the
 * original body stored in the API data is never modified.
 */
export const buildMessageBodyNodes = (html: string): MessageBodyNodes => {
  const counter = { droppedImages: 0 };
  if (!html || html.trim() === "") {
    return { nodes: [], droppedImages: 0 };
  }
  const parsed = new DOMParser().parseFromString(html, "text/html");
  return {
    nodes: renderNodes(parsed.body.childNodes, counter),
    droppedImages: counter.droppedImages
  };
};
