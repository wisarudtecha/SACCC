// src/core/components/rich-text/RichTextPreview.tsx
//
// Read-only rendering of a message body for the Preview toggle.
//
// Safety first: stored template HTML is NEVER injected with
// `dangerouslySetInnerHTML` anywhere in this app. This component parses the markup
// and re-emits it as React elements, keeping only the tags the editor itself can
// produce (the same list as `richTextSchema.ts`) and dropping attributes it does not
// own. Scripts, styles, iframes and embeds are removed outright, so a preview cannot
// run or restyle anything.
//
// Colour is the one attribute that survives: a `span` may carry the two palette
// declarations read through `readRichTextSpanStyle` (a validated colour, never raw
// CSS). The preview is drawn on a white paper surface regardless of the app's dark
// mode, because that is how the email recipient sees it — a stored dark text colour
// must not disappear against a dark preview background.
//
// Links are rendered as styled text with the address in `title` (hover) instead of a
// real anchor: navigating away from a half-finished form would lose the edit.
import React, { useMemo } from "react";
import { readRichTextSpanStyle } from "@/core/utils/richTextColors";
import type { PreviewTokenResolver } from "@/core/utils/messageTemplatePreview";

export interface RichTextPreviewProps {
  /** Stored body HTML, with `{{key}}` data fields still in place. */
  html: string;
  /** Text to show for each data field (see `createPreviewTokenResolver`). */
  resolveToken: PreviewTokenResolver;
  /** Accessible name for the preview region. */
  ariaLabel: string;
}

/** Elements the editor can produce and a preview may render. */
const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "strike", "blockquote", "hr",
  "pre", "code", "ul", "ol", "li", "a", "span", "h1", "h2", "h3", "h4", "h5", "h6"
]);

/** Elements that are dropped together with everything inside them. */
const DROPPED_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "link", "meta", "form", "input", "button"
]);

// These classes describe the light "paper" surface the preview always renders on;
// there are deliberately no `dark:` variants inside the preview body.
const CLASS_BY_TAG: Record<string, string> = {
  p: "mb-2 last:mb-0",
  h1: "mb-2 text-xl font-semibold",
  h2: "mb-2 text-lg font-semibold",
  h3: "mb-2 text-base font-semibold",
  h4: "mb-2 font-semibold",
  h5: "mb-2 font-semibold",
  h6: "mb-2 font-semibold",
  ul: "mb-2 list-disc ps-6",
  ol: "mb-2 list-decimal ps-6",
  li: "mb-1",
  blockquote: "mb-2 border-s-2 border-gray-300 ps-3 italic",
  hr: "my-3 border-gray-200",
  pre: "mb-2 overflow-x-auto rounded-md bg-gray-100 p-2 font-mono text-xs",
  code: "rounded bg-gray-100 px-1 font-mono text-xs"
};

/** Palette colours from a span's `style` attribute; every other declaration is ignored. */
const readSpanStyle = (element: Element): React.CSSProperties | undefined => {
  if (element.tagName.toLowerCase() !== "span") {
    return undefined;
  }
  const style = readRichTextSpanStyle(element.getAttribute("style"));
  const css: React.CSSProperties = {};
  if (style.color) {
    css.color = style.color;
  }
  if (style.backgroundColor) {
    css.backgroundColor = style.backgroundColor;
  }
  return Object.keys(css).length > 0 ? css : undefined;
};

/** `{{key}}` inside text, so a field is replaced however it was placed. */
const TOKEN_PATTERN = /\{\{([A-Za-z0-9_.-]+)\}\}/g;

/** Split a text run into literal text and substituted field values. */
const renderText = (text: string, resolveToken: PreviewTokenResolver): React.ReactNode => {
  if (!text.includes("{{")) {
    return text;
  }
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const pattern = new RegExp(TOKEN_PATTERN.source, "g");
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(resolveToken(match[1]));
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
};

/** The same substitution for an ATTRIBUTE value, which must stay a plain string. */
const resolveAttribute = (value: string, resolveToken: PreviewTokenResolver): string =>
  value.replace(TOKEN_PATTERN, (_match, key: string) => resolveToken(key));

const renderNodes = (
  nodes: ArrayLike<ChildNode>,
  resolveToken: PreviewTokenResolver,
  keyPrefix = ""
): React.ReactNode[] => {
  const rendered: React.ReactNode[] = [];

  Array.from(nodes).forEach((node, index) => {
    const key = `${keyPrefix}${index}`;

    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (text.trim() !== "") {
        rendered.push(<React.Fragment key={key}>{renderText(text, resolveToken)}</React.Fragment>);
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      // Comments and anything else are not content.
      return;
    }

    const element = node as Element;
    const tag = element.tagName.toLowerCase();

    if (DROPPED_TAGS.has(tag)) {
      return;
    }

    const children = renderNodes(element.childNodes, resolveToken, `${key}-`);

    if (!ALLOWED_TAGS.has(tag)) {
      // An unknown wrapper still holds the admin's words; keep those, drop the tag.
      rendered.push(<React.Fragment key={key}>{children}</React.Fragment>);
      return;
    }

    if (tag === "br") {
      rendered.push(<br key={key} />);
      return;
    }

    if (tag === "hr") {
      rendered.push(<hr key={key} className={CLASS_BY_TAG.hr} />);
      return;
    }

    if (tag === "a") {
      const href = element.getAttribute("href") ?? "";
      rendered.push(
        // Styled as a link, but not one: the address is available on hover only.
        <span
          key={key}
          className="text-brand-600 underline decoration-dotted"
          title={href ? resolveAttribute(href, resolveToken) : undefined}
        >
          {children}
        </span>
      );
      return;
    }

    const Tag = tag as React.ElementType;
    rendered.push(
      <Tag key={key} className={CLASS_BY_TAG[tag]} style={readSpanStyle(element)}>
        {children}
      </Tag>
    );
  });

  return rendered;
};

const RichTextPreview: React.FC<RichTextPreviewProps> = ({ html, resolveToken, ariaLabel }) => {
  const nodes = useMemo(() => {
    if (!html) {
      return [];
    }
    // DOMParser builds an inert document: nothing loads, nothing runs.
    const parsed = new DOMParser().parseFromString(html, "text/html");
    return renderNodes(parsed.body.childNodes, resolveToken);
  }, [html, resolveToken]);

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className="min-h-40 bg-white px-4 py-3 text-sm text-gray-900"
    >
      {nodes}
    </div>
  );
};

export default RichTextPreview;
