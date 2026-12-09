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
// `richTextTokenChips.ts`) — no image, table, colour or alignment extension.
import StarterKit from "@tiptap/starter-kit";
import type { Extensions } from "@tiptap/react";
import { RICH_TEXT_HEADING_LEVELS } from "@/core/utils/richTextSchema";
import { normalizeSafeLinkUrl } from "@/core/utils/richTextLink";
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
  TokenChips.configure({
    resolveLabel: options.resolveTokenLabel ?? (() => null),
    renderRemoveLabel: options.renderTokenRemoveLabel ?? ((label: string) => label)
  })
];
