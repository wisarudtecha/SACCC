// src/core/components/rich-text/richTextColorExtension.ts
//
// Palette-restricted text colour and text-level background highlight for the shared
// editor.
//
// Tiptap ships `Color` and `BackgroundColor` in `@tiptap/extension-text-style`, but
// those extensions accept ANY CSS colour they parse. This editor's HTML contract
// (`richTextSchema.ts`) only accepts the fixed palette in `richTextColors.ts`, so a
// span carrying an arbitrary colour must never enter the document: if it did, the
// body it produced would be reported as unrepresentable the next time the record was
// opened. This extension therefore contributes the same two global attributes to
// the official `textStyle` mark, with palette validation on both parse and render,
// and exposes commands that use the same palette values as the toolbar swatches.
//
// Output shape is the one TextStyle renders:
//   <span style="color: #b91c1c; background-color: #fef08a">text</span>
// Both properties live on ONE textStyle mark, so the serialized HTML is a single
// span rather than nested spans — which is what email clients need.

import { Extension } from "@tiptap/core";
import { TextStyle } from "@tiptap/extension-text-style";
import { normalizeRichTextColor, readRichTextSpanStyle } from "@/core/utils/richTextColors";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    richTextColor: {
      /** Apply a palette text colour to the selection. Rejects non-palette values. */
      setRichTextTextColor: (color: string) => ReturnType;
      /** Remove the text colour (and prune a span left with no attributes). */
      unsetRichTextTextColor: () => ReturnType;
      /** Apply a palette background highlight colour to the selection. */
      setRichTextBackgroundColor: (color: string) => ReturnType;
      /** Remove the background highlight (and prune an empty span). */
      unsetRichTextBackgroundColor: () => ReturnType;
    };
  }
}

declare module "@tiptap/extension-text-style" {
  interface TextStyleAttributes {
    color?: string | null;
    backgroundColor?: string | null;
  }
}

const parseTextColor = (element: HTMLElement): string | null => {
  const style = element.getAttribute("style") ?? "";
  const match = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style);
  return match ? normalizeRichTextColor("text", match[1]) : null;
};

const parseBackgroundColor = (element: HTMLElement): string | null => {
  const style = element.getAttribute("style") ?? "";
  const match = /(?:^|;)\s*background-color\s*:\s*([^;]+)/i.exec(style);
  return match ? normalizeRichTextColor("background", match[1]) : null;
};

export const RichTextColor = Extension.create({
  name: "richTextColor",

  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          color: {
            default: null,
            parseHTML: element => parseTextColor(element),
            renderHTML: (attributes) => {
              const color = normalizeRichTextColor("text", attributes.color as string | null | undefined);
              return color ? { style: `color: ${color}` } : {};
            }
          },
          backgroundColor: {
            default: null,
            parseHTML: element => parseBackgroundColor(element),
            renderHTML: (attributes) => {
              const backgroundColor = normalizeRichTextColor(
                "background",
                attributes.backgroundColor as string | null | undefined
              );
              return backgroundColor ? { style: `background-color: ${backgroundColor}` } : {};
            }
          }
        }
      }
    ];
  },

  addCommands() {
    return {
      setRichTextTextColor: color => ({ chain }) => {
        const normalized = normalizeRichTextColor("text", color);
        if (!normalized) {
          return false;
        }
        return chain().setMark("textStyle", { color: normalized }).run();
      },
      unsetRichTextTextColor: () => ({ chain }) =>
        chain().setMark("textStyle", { color: null }).removeEmptyTextStyle().run(),
      setRichTextBackgroundColor: color => ({ chain }) => {
        const normalized = normalizeRichTextColor("background", color);
        if (!normalized) {
          return false;
        }
        return chain().setMark("textStyle", { backgroundColor: normalized }).run();
      },
      unsetRichTextBackgroundColor: () => ({ chain }) =>
        chain().setMark("textStyle", { backgroundColor: null }).removeEmptyTextStyle().run()
    };
  }
});

/**
 * The official TextStyle mark, restricted to spans that carry at least one palette
 * colour. Without this check the mark is still created for a span whose style has
 * no accepted colour (all attributes parse to null), and ProseMirror serializes it
 * back as a bare `<span>`.
 *
 * Nested spans are merged the same way the official extension does it — the child
 * inherits its parent's declarations, with its own winning — so a nested
 * `<span style="color: …"><span style="background-color: …">` keeps both colours on
 * the inner mark rather than the second span replacing the first mark's attributes.
 */
const mergeNestedPaletteStyle = (element: HTMLElement): void => {
  const parentSpan = element.parentElement?.closest("span");
  const parentStyle = parentSpan?.getAttribute("style");
  if (!parentStyle) {
    return;
  }
  const ownStyle = element.getAttribute("style") ?? "";
  element.setAttribute("style", `${parentStyle};${ownStyle}`);
};

const PaletteTextStyle = TextStyle.extend({
  parseHTML() {
    return [
      {
        tag: "span",
        consuming: false,
        getAttrs: (element) => {
          if (!(element instanceof HTMLElement) || !element.hasAttribute("style")) {
            return false;
          }
          mergeNestedPaletteStyle(element);
          const style = readRichTextSpanStyle(element.getAttribute("style"));
          if (!style.color && !style.backgroundColor) {
            return false;
          }
          return {};
        }
      }
    ];
  }
});

/**
 * The palette-restricted TextStyle mark plus the colour attributes and commands.
 * Exported together so the schema list has one import site.
 */
export const createRichTextColorExtensions = () => [PaletteTextStyle, RichTextColor];
