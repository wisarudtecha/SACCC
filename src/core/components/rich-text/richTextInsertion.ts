// src/core/components/rich-text/richTextInsertion.ts
//
// The one rule for putting external text (a Placeholder token) into the editor:
// at the CURRENT selection, replacing it when there is one, as a plain text node,
// with the caret left immediately after it.
//
// Extracted from the component so it can be proven with a real Tiptap editor and
// an explicit selection (`richTextInsertion.test.ts`) instead of being inferred
// from a render — the caret is the whole point and a rendered component cannot be
// asked where its caret is.
import type { Editor } from "@tiptap/react";

export interface RichTextSelection {
  from: number;
  to: number;
}

/**
 * Insert `text` at the editor's current selection.
 *
 * @param rememberedSelection Where the caret last was, used only when the editor
 *   does not currently hold focus (the Placeholder Selector took it). ProseMirror
 *   keeps its selection across a blur, but an editor that was never focused
 *   reports the document start, which is not where the user was typing.
 * @returns whether the document changed.
 */
export const insertPlainTextAtSelection = (
  editor: Editor,
  text: string,
  rememberedSelection: RichTextSelection | null = null
): boolean => {
  if (!text) {
    return false;
  }

  // A remembered position can be stale if the document was replaced meanwhile;
  // clamping keeps it inside the current document instead of throwing.
  if (rememberedSelection && !editor.view.hasFocus()) {
    const documentSize = editor.state.doc.content.size;
    const from = Math.min(Math.max(rememberedSelection.from, 1), documentSize);
    const to = Math.min(Math.max(rememberedSelection.to, from), documentSize);
    editor.commands.setTextSelection({ from, to });
  }

  // A JSON text node, not a string: `insertContent("{{caseId}}")` would parse the
  // value as HTML, and the token has to reach the backend exactly as the server
  // defined it.
  return editor
    .chain()
    .focus()
    .insertContent({ type: "text", text })
    .run();
};
