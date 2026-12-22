// src/core/utils/richTextColors.ts
//
// The single source of truth for the Rich Text Editor's colour capability.
//
// What this feature allows, and why the module exists at all:
//   - Text colour (`color`) and text-level background highlight (`background-color`),
//     and NOTHING else. A fixed palette, written as a `<span style="...">` by Tiptap's
//     TextStyle mark, is the only markup that may enter stored body HTML.
//   - `richTextEditorExtensions.ts` uses `normalizeRichTextColor` while parsing marks,
//     `richTextSchema.ts` uses `readRichTextSpanStyle` while inspecting stored HTML,
//     `RichTextPreview.tsx` uses the same reader to paint the preview, and the toolbar
//     builds its swatches from the two palette arrays.
//
// Keeping the palette and the parser in one pure module (no React, no Tiptap) is what
// lets the editor and the HTML contract agree: a colour the editor can produce is
// exactly a colour the inspector accepts, and every other value is refused in both
// places — never silently persisted and then reported as unrepresentable on next open.

export interface RichTextColorOption {
  /** Lower-case six-digit hex, the value stored in the editor mark and in HTML. */
  value: string;
  /** i18n key for this swatch's accessible name. */
  labelKey: string;
}

/**
 * Text colours. Every value is at least 4.5:1 against white, so a chosen colour stays
 * readable on an email body (which has a white background by default).
 */
export const RICH_TEXT_TEXT_COLORS: readonly RichTextColorOption[] = [
  { value: "#1f2937", labelKey: "crud.rich_text.color.text.dark" },
  { value: "#b91c1c", labelKey: "crud.rich_text.color.text.red" },
  { value: "#c2410c", labelKey: "crud.rich_text.color.text.orange" },
  { value: "#a16207", labelKey: "crud.rich_text.color.text.amber" },
  { value: "#15803d", labelKey: "crud.rich_text.color.text.green" },
  { value: "#0f766e", labelKey: "crud.rich_text.color.text.teal" },
  { value: "#1d4ed8", labelKey: "crud.rich_text.color.text.blue" },
  { value: "#6d28d9", labelKey: "crud.rich_text.color.text.purple" },
  { value: "#be185d", labelKey: "crud.rich_text.color.text.pink" }
];

/**
 * Highlight colours. These are light tints meant to sit behind the editor's default
 * dark text; brighter saturated colours would make the 4.5:1 contrast target
 * impossible to guarantee for arbitrary text colours the admin may combine with them.
 */
export const RICH_TEXT_BACKGROUND_COLORS: readonly RichTextColorOption[] = [
  { value: "#fef08a", labelKey: "crud.rich_text.color.background.yellow" },
  { value: "#bbf7d0", labelKey: "crud.rich_text.color.background.green" },
  { value: "#bfdbfe", labelKey: "crud.rich_text.color.background.blue" },
  { value: "#fecaca", labelKey: "crud.rich_text.color.background.red" },
  { value: "#fed7aa", labelKey: "crud.rich_text.color.background.orange" },
  { value: "#e9d5ff", labelKey: "crud.rich_text.color.background.purple" },
  { value: "#e5e7eb", labelKey: "crud.rich_text.color.background.gray" }
];

export type RichTextColorRole = "text" | "background";

const PALETTE_VALUES_BY_ROLE: Record<RichTextColorRole, ReadonlySet<string>> = {
  text: new Set(RICH_TEXT_TEXT_COLORS.map(option => option.value)),
  background: new Set(RICH_TEXT_BACKGROUND_COLORS.map(option => option.value))
};

/** Convert a short hex or an opaque rgb()/rgba() colour to six-digit lower-case hex. */
const normalizeCssColor = (raw: string): string | null => {
  const value = raw.trim().toLowerCase();
  const shortHex = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (shortHex) {
    return `#${shortHex[1]}${shortHex[1]}${shortHex[2]}${shortHex[2]}${shortHex[3]}${shortHex[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(value)) {
    return value;
  }
  const rgb = /^rgba?\(\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})\s*[,\s]\s*([0-9]{1,3})(?:\s*[,/]\s*1(?:\.0+)?)?\s*\)$/.exec(
    value
  );
  if (!rgb) {
    return null;
  }
  const channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  if (channels.some(channel => channel > 255)) {
    return null;
  }
  return `#${channels.map(channel => channel.toString(16).padStart(2, "0")).join("")}`;
};

/**
 * The palette value for a colour in the given role, or `null`.
 *
 * Accepts the palette value written the way a browser or another editor may have
 * serialized it (case, surrounding whitespace, short hex, opaque rgb()/rgba()), and
 * returns the canonical lower-case hex from the palette. Anything else — a named
 * colour, a non-palette hex, a CSS function — is refused.
 */
export const normalizeRichTextColor = (
  role: RichTextColorRole,
  value: string | null | undefined
): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = normalizeCssColor(value);
  if (!normalized) {
    return null;
  }
  return PALETTE_VALUES_BY_ROLE[role].has(normalized) ? normalized : null;
};

export interface RichTextSpanStyle {
  color: string | null;
  backgroundColor: string | null;
  /**
   * True when the style attribute carries a declaration outside the contract:
   * a property other than `color`/`background-color`, a malformed declaration, or
   * a value that is not one of the palette's colours for that property.
   */
  hasUnsupportedDeclaration: boolean;
}

/**
 * Read one `style="..."` attribute as the colour contract sees it.
 *
 * Only `color` and `background-color` declarations that resolve to a palette value
 * are returned. Every other declaration is recorded as unsupported rather than
 * thrown away silently, so `richTextSchema.inspectRichTextHtml` can report the
 * record as lossy before the editor ever receives it.
 */
export const readRichTextSpanStyle = (styleText: string | null | undefined): RichTextSpanStyle => {
  const result: RichTextSpanStyle = {
    color: null,
    backgroundColor: null,
    hasUnsupportedDeclaration: false
  };
  if (!styleText) {
    return result;
  }

  for (const declaration of styleText.split(";")) {
    const trimmed = declaration.trim();
    if (!trimmed) {
      continue;
    }
    const separator = trimmed.indexOf(":");
    if (separator <= 0) {
      result.hasUnsupportedDeclaration = true;
      continue;
    }
    const property = trimmed.slice(0, separator).trim().toLowerCase();
    const rawValue = trimmed.slice(separator + 1).trim();
    if (property === "color") {
      const color = normalizeRichTextColor("text", rawValue);
      if (color) {
        result.color = color;
      }
      else {
        result.hasUnsupportedDeclaration = true;
      }
      continue;
    }
    if (property === "background-color") {
      const backgroundColor = normalizeRichTextColor("background", rawValue);
      if (backgroundColor) {
        result.backgroundColor = backgroundColor;
      }
      else {
        result.hasUnsupportedDeclaration = true;
      }
      continue;
    }
    result.hasUnsupportedDeclaration = true;
  }

  return result;
};

/** True when the style attribute holds at least one palette colour and nothing else. */
export const isRichTextSpanStyleRepresentable = (styleText: string | null | undefined): boolean => {
  const style = readRichTextSpanStyle(styleText);
  return !style.hasUnsupportedDeclaration && (style.color !== null || style.backgroundColor !== null);
};
