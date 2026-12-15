// src/core/components/rich-text/index.ts
//
// Public surface of the shared Rich Text Editor: the editor, the read-only preview
// of its output, and their props. The toolbar, the link control and the extension
// list are implementation detail. `createRichTextExtensions` is deliberately NOT
// exported here — the HTML round-trip test imports it from its own module so the
// editor's public API stays small, while still building the exact schema this
// component uses.
export { default as RichTextEditor } from "./RichTextEditor";
export type { RichTextEditorProps, TokenChipSetup } from "./RichTextEditor";
export { default as RichTextPreview } from "./RichTextPreview";
export type { RichTextPreviewProps } from "./RichTextPreview";
// The one-line variant: shows `{{key}}` as its label, stores plain text.
export { default as PlaceholderChipInput } from "./PlaceholderChipInput";
export type {
  PlaceholderChipInputProps,
  PlaceholderChipInputHandle
} from "./PlaceholderChipInput";
