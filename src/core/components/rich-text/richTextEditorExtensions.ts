// src/core/components/rich-text/richTextEditorExtensions.ts
//
// The ONE definition of the editor's ProseMirror schema.
//
// Both the component and the HTML round-trip test build their editor from this
// function, which is the point: a test that configured its own extensions would
// prove nothing about what the app actually loads and serializes.
//
// `@tiptap/starter-kit` 3.x already bundles Link and Underline (verified against
// the installed 3.35.2 `StarterKitOptions`), so neither extension is installed or
// registered twice. Nothing is added beyond StarterKit except the token-badge
// decoration, which draws over the text and never changes the document (see
// `richTextTokenChips.ts`) — no image, table or alignment extension. Colour is the
// one exception: `TextStyle` + the palette-restricted `RichTextColor` extension add
// text colour and text-level background highlight (<span style="color: …;
// background-color: …">), and only palette values from `richTextColors.ts` reach
// the document. The single-line chip input deliberately does not get colour.
import StarterKit from "@tiptap/starter-kit";
import type { Extensions } from "@tiptap/react";
import { RICH_TEXT_HEADING_LEVELS } from "@/core/utils/richTextSchema";
import { normalizeSafeLinkUrl } from "@/core/utils/richTextLink";
import { createRichTextColorExtensions } from "./richTextColorExtension";
import { TokenChips } from "./richTextTokenChips";

export interface RichTextExtensionOptions {
  /** Localized label for a `{{key}}` token, or null to leave it as raw text. */
  resolveTokenLabel?: (key: string) => string | null;
  /** Accessible name of a token badge's remove control. */
  renderTokenRemoveLabel?: (label: string) => string;
}

export const createRichTextExtensions = (
  options: RichTextExtensionOptions = {}
): Extensions => [
  StarterKit.configure({
    // Levels 4-6 are kept so existing bodies that use them survive a round trip;
    // the toolbar only offers 1-3 (see RichTextEditorToolbar).
    heading: { levels: [...RICH_TEXT_HEADING_LEVELS] },
    link: {
      // A click inside the editor must place the caret, never navigate away from
      // an unsaved form.
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: "https",
      // The same allow-list the link control validates against, so a pasted or
      // auto-linked `javascript:` URL cannot enter the document either.
      isAllowedUri: (url: string) => normalizeSafeLinkUrl(url) !== null,
      HTMLAttributes: {
        target: "_blank",
        rel: "noopener noreferrer nofollow"
      }
    }
  }),
  ...createRichTextColorExtensions(),
  TokenChips.configure({
    resolveLabel: options.resolveTokenLabel ?? (() => null),
    renderRemoveLabel: options.renderTokenRemoveLabel ?? ((label: string) => label)
  })
];

/**
 * The SINGLE-LINE variant's schema: one paragraph of text, plus the same token badges.
 *
 * Used by `PlaceholderChipInput` (an escalation email subject), which must show
 * `{{key}}` as its label exactly like the body editor does, but stores plain text and
 * has no formatting, lists, headings or links to offer.
 *
 * Built from StarterKit with everything but document/paragraph/text switched off, and
 * NOT by importing `@tiptap/extension-paragraph` & co. directly: those packages are not
 * declared in `package.json`, so a direct import would resolve to a hoisted copy and
 * risk the duplicate-instance problem this repo has already been bitten by (see the
 * "phantom dependency" lesson). Disabling is the supported path and keeps one version.
 */
export const createChipInputExtensions = (
  options: RichTextExtensionOptions = {}
): Extensions => [
  StarterKit.configure({
    blockquote: false,
    bold: false,
    bulletList: false,
    code: false,
    codeBlock: false,
    dropcursor: false,
    gapcursor: false,
    hardBreak: false,
    heading: false,
    undoRedo: false,
    horizontalRule: false,
    italic: false,
    listItem: false,
    listKeymap: false,
    link: false,
    orderedList: false,
    strike: false,
    underline: false,
    trailingNode: false
  }),
  TokenChips.configure({
    resolveLabel: options.resolveTokenLabel ?? (() => null),
    renderRemoveLabel: options.renderTokenRemoveLabel ?? ((label: string) => label)
  })
];
