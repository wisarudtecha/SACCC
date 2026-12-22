// src/core/utils/richTextSchema.ts
//
// The HTML contract of the shared Rich Text Editor (`@/core/components/rich-text`),
// kept in one place: which elements and attributes the editor's schema can parse
// AND serialize back, and what counts as an empty body.
//
// Why this exists: the Email Template body was collected in a plain Textarea
// before the editor existed, so stored records may hold markup the editor cannot
// represent. ProseMirror silently DROPS anything outside its schema when a
// document is loaded, and saving then rewrites the record without it. Callers use
// `inspectRichTextHtml` to decide that BEFORE the value reaches the editor (see
// EmailTemplateFormModal, which keeps such a record in the raw HTML field), so a
// lossy edit is a visible choice instead of an accident.
//
// Keep `RICH_TEXT_ALLOWED_TAGS` in step with `richTextEditorExtensions.ts`: a tag
// listed here that the schema does not handle is a promise the editor cannot keep,
// and `richTextRoundTrip.test.ts` is what proves the two agree.
//
// `span` is the one tag whose `style` attribute is value-checked, not merely
// name-checked: only `color` and `background-color` declarations resolving to the
// palette in `richTextColors.ts` are representable. Any other property or colour
// makes the record lossy, exactly like a `style` on `<p>`.
import { readRichTextSpanStyle } from "@/core/utils/richTextColors";

/** Heading levels the editor schema keeps. Level 1-3 are also offered in the toolbar. */
export const RICH_TEXT_HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;

/**
 * Elements the editor round-trips.
 *
 * Everything here comes from `@tiptap/starter-kit`, except `span`, which the
 * palette-restricted TextStyle mark emits for coloured text. `strong`/`b` and
 * `em`/`i` are listed separately because the backend's stored HTML uses whichever
 * spelling the previous editor produced, and both parse into the same mark.
 */
export const RICH_TEXT_ALLOWED_TAGS: readonly string[] = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "blockquote",
  "hr",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "a",
  "span",
  ...RICH_TEXT_HEADING_LEVELS.map((level) => `h${level}`)
];

/**
 * Attributes the editor keeps, per element. An element not named here keeps none:
 * any attribute on it is reported as lost by `inspectRichTextHtml` unless it is
 * listed in `RICH_TEXT_IGNORED_ATTRIBUTES`.
 *
 * `span`'s `style` entry is the only one that also requires a value check — see
 * `readRichTextSpanStyle` below and the palette in `richTextColors.ts`.
 */
export const RICH_TEXT_ALLOWED_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ["href", "title", "target", "rel"],
  // `start` keeps a list that begins at, say, 3; `type` keeps the marker style.
  ol: ["start", "type"],
  ul: ["type"],
  // Only colour declarations are kept; the value itself is validated below.
  span: ["style"]
};

/**
 * Attributes reported as absent-but-harmless rather than as lost content.
 *
 * They carry no visible meaning for an email body without a stylesheet (there is
 * no `class`-based styling in the sent message), so dropping them changes nothing
 * a recipient would see. `style` is deliberately NOT here: inline CSS does change
 * the rendering, so it is reported and the record stays in the raw field.
 */
const RICH_TEXT_IGNORED_ATTRIBUTES = new Set(["class", "id", "dir", "lang"]);

/**
 * Prefixes whose attributes are ignored rather than reported (`data-*`, `aria-*`).
 * Inline event handlers (`on*`) are deliberately NOT here: they carry no email
 * meaning and their presence in stored content is worth surfacing.
 */
const RICH_TEXT_IGNORED_ATTRIBUTE_PREFIXES = ["data-", "aria-"];

export interface RichTextHtmlInspection {
  /** True when the editor can load and save this HTML without dropping anything. */
  isRepresentable: boolean;
  /** Lower-case element names the editor would drop, unique, in document order. */
  unsupportedTags: string[];
  /** Attribute names the editor would drop, unique, in document order. */
  unsupportedAttributes: string[];
}

/**
 * Matches one tag: `<name ...>` or `</name>`, allowing `>` inside a quoted
 * attribute value (`<a title="a > b">`), which a naive `<[^>]*>` gets wrong.
 */
const TAG_PATTERN = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

/** Matches one attribute name, with or without a value, inside a tag's attribute text. */
const ATTRIBUTE_PATTERN = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const COMMENT_PATTERN = /<!--[\s\S]*?-->/g;

const isIgnoredAttribute = (name: string): boolean => {
  if (RICH_TEXT_IGNORED_ATTRIBUTES.has(name)) {
    return true;
  }
  return RICH_TEXT_IGNORED_ATTRIBUTE_PREFIXES.some((prefix) => name.startsWith(prefix) && name.length > prefix.length);
};

interface ParsedAttribute {
  name: string;
  value: string;
}

const readAttributes = (attributeText: string): ParsedAttribute[] => {
  const attributes: ParsedAttribute[] = [];
  const withoutTrailingSlash = attributeText.replace(/\/\s*$/, " ");
  let match: RegExpExecArray | null;
  const pattern = new RegExp(ATTRIBUTE_PATTERN.source, "g");
  while ((match = pattern.exec(withoutTrailingSlash)) !== null) {
    attributes.push({
      name: match[1].toLowerCase(),
      value: match[2] ?? match[3] ?? match[4] ?? ""
    });
  }
  return attributes;
};

/**
 * Report what the editor would lose if this HTML were loaded and saved.
 *
 * This is a scanner, not a parser: it reads tags and attribute names out of the
 * string and never builds a DOM. It is therefore safe to call on untrusted stored
 * content (nothing is executed) but it also cannot validate nesting — which is
 * fine, because the question is only "will anything be dropped?".
 */
export const inspectRichTextHtml = (html: string): RichTextHtmlInspection => {
  const source = (html ?? "").replace(COMMENT_PATTERN, "");
  const unsupportedTags: string[] = [];
  const unsupportedAttributes: string[] = [];
  const allowedTags = new Set(RICH_TEXT_ALLOWED_TAGS);

  let match: RegExpExecArray | null;
  const pattern = new RegExp(TAG_PATTERN.source, "g");
  while ((match = pattern.exec(source)) !== null) {
    const tagName = match[1].toLowerCase();
    const attributeText = match[2] ?? "";

    if (!allowedTags.has(tagName)) {
      // The element itself is the finding; its attributes go with it, so they are
      // not listed separately (that would only add noise to the warning).
      if (!unsupportedTags.includes(tagName)) {
        unsupportedTags.push(tagName);
      }
      continue;
    }

    const allowedForTag = new Set(RICH_TEXT_ALLOWED_ATTRIBUTES[tagName] ?? []);
    for (const attribute of readAttributes(attributeText)) {
      if (isIgnoredAttribute(attribute.name)) {
        continue;
      }
      if (allowedForTag.has(attribute.name)) {
        // `span style` is allowed by NAME above, but only a palette colour value
        // survives the editor's schema. An empty/unsupported style is reported like
        // any other lost attribute.
        if (tagName === "span" && attribute.name === "style") {
          const style = readRichTextSpanStyle(attribute.value);
          const representable =
            !style.hasUnsupportedDeclaration
            && (style.color !== null || style.backgroundColor !== null);
          if (representable) {
            continue;
          }
        }
        else {
          continue;
        }
      }
      if (!unsupportedAttributes.includes(attribute.name)) {
        unsupportedAttributes.push(attribute.name);
      }
    }
  }

  return {
    isRepresentable: unsupportedTags.length === 0 && unsupportedAttributes.length === 0,
    unsupportedTags,
    unsupportedAttributes
  };
};

/**
 * Whether a body holds no visible content.
 *
 * `<p></p>`, `<p><br></p>` and whitespace-only markup are all empty: the editor
 * serializes an untouched document as `<p></p>`, and a form that treated that as
 * content would let an empty email template be created. A placeholder token
 * (`{{caseId}}`) is text and therefore counts as content, which is what the form
 * validation relies on. The value itself is never modified — this only answers a
 * question about it.
 */
export const isRichTextHtmlEmpty = (html: string): boolean => {
  if (!html) {
    return true;
  }
  const withoutComments = html.replace(COMMENT_PATTERN, " ");
  const withoutTags = withoutComments.replace(/<[^>]*>/g, " ");
  // `&nbsp;` is a non-breaking SPACE, so it cannot make a body non-empty on its own.
  const withoutNonBreakingSpaces = withoutTags.replace(/&nbsp;/gi, " ");
  return withoutNonBreakingSpaces.replace(/\s+/g, " ").trim().length === 0;
};

/** Human-readable summary of what a lossy body would drop, for a warning message. */
export const describeRichTextInspection = (inspection: RichTextHtmlInspection): string => {
  const parts: string[] = [];
  if (inspection.unsupportedTags.length > 0) {
    parts.push(inspection.unsupportedTags.map((tag) => `<${tag}>`).join(", "));
  }
  if (inspection.unsupportedAttributes.length > 0) {
    parts.push(inspection.unsupportedAttributes.map((attribute) => `${attribute}=""`).join(", "));
  }
  return parts.join(" · ");
};
