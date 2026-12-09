// src/core/components/rich-text/index.ts
//
// Public surface of the shared Rich Text Editor.
//
// Only the component and its props are exported: the toolbar, the link control and
// the extension list are implementation detail. `createRichTextExtensions` is
// deliberately NOT exported here — the HTML round-trip test imports it from its own
// module so the editor's public API stays small, while still building the exact
// schema this component uses.
export { default as RichTextEditor } from "./RichTextEditor";
export type { RichTextEditorProps, TokenChipSetup } from "./RichTextEditor";
