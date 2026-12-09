// src/core/components/rich-text/richTextInsertion.ts
//
// The one rule for putting external text (a data field's token) into the editor:
// at the CURRENT selection, replacing it when there is one, as a plain text node,
// followed by a space, with the caret left after that space.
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
 * The inserted word is followed by a space (unless one is already there) and the
 * caret is left AFTER it. That is not cosmetic: the editor renders a token as a
 * badge that hides its own text, so a caret sitting at the token's end is inside a
 * run with no font metrics and is painted with zero height — invisible. Leaving the
 * caret in the space keeps it visible and lets the badge render immediately, which
 * is what the picker promises: choose a field, see the badge, keep typing.
 *
 * @param rememberedSelection Where the caret last was, used only when the editor
 *   does not currently hold focus (the selector took it). ProseMirror keeps its
 *   selection across a blur, but an editor that was never focused reports the
 *   document start, which is not where the user was typing.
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
  //
  // The separator goes in the SAME transaction as the token, so a listener sees one
  // change per insertion instead of two.
  const documentSize = editor.state.doc.content.size;
  const insertFrom = editor.state.selection.from;
  const insertTo = editor.state.selection.to;
  const nextCharacter =
    insertTo < documentSize
      ? editor.state.doc.textBetween(insertTo, Math.min(insertTo + 1, documentSize), "\n", " ")
      : "";
  const needsSeparator = nextCharacter !== " ";

  const inserted = editor
    .chain()
    .focus()
    .insertContent({ type: "text", text: needsSeparator ? `${text} ` : text })
    .run();
  if (!inserted) {
    return false;
  }

  // With our own separator the caret already sits after it. When the document
  // already had a space there, step over it — staying before it would put the caret
  // back inside the badge's invisible run. A selection move changes no content, so
  // it emits nothing.
  if (!needsSeparator) {
    editor.commands.setTextSelection(insertFrom + text.length + 1);
  }

  return true;
};
