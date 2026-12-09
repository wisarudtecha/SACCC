// src/core/components/rich-text/RichTextEditor.tsx
//
// Reusable Rich Text Editor built on Tiptap (open-source core), used by the Email
// Template form and deliberately independent of it: it knows about HTML, not about
// email templates or placeholders. Anything placeholder-shaped arrives through
// `renderToolbarActions`, which is handed the function that inserts plain text at
// the current selection.
//
// Content contract (the part that is easy to get wrong):
//
//   - `value` in, `onChange` out, both HTML strings. The stored Backend field is
//     `body: String`, so the editor never leaks Tiptap JSON upward.
//   - The editor emits on every user edit and remembers the exact string it
//     emitted. When that same string comes back as `value`, nothing is written to
//     the document — that is what stops a parent re-render from resetting the
//     content, and what stops the update loop.
//   - A `value` that is NOT the one we emitted (Reset, loading another record) is
//     applied with `emitUpdate: false`, so an external change never fires
//     `onChange` back at the parent.
//   - Therefore: `value` must be the string `onChange` reported. A parent that
//     reformats it (trimming, prettifying) will see the document replaced after
//     every keystroke.
import React, { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextEditorExtensions";
import { insertPlainTextAtSelection, type RichTextSelection } from "./richTextInsertion";
import RichTextEditorToolbar from "./RichTextEditorToolbar";

/**
 * Content styles. Tailwind v4 is used without the typography plugin, so the
 * element defaults an email body needs are stated here rather than relying on a
 * `.prose` class that does not exist in this project.
 */
const CONTENT_CLASSES = [
  "min-h-40 px-4 py-3 text-sm text-gray-900 focus:outline-hidden dark:text-gray-100",
  "[&_p]:mb-2 [&_p:last-child]:mb-0",
  "[&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold",
  "[&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold",
  "[&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold",
  "[&_h4]:mb-2 [&_h4]:font-semibold",
  "[&_h5]:mb-2 [&_h5]:font-semibold",
  "[&_h6]:mb-2 [&_h6]:font-semibold",
  "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:ps-6",
  "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:ps-6",
  "[&_li]:mb-1",
  "[&_li_p]:mb-0",
  "[&_a]:text-brand-500 [&_a]:underline",
  "[&_blockquote]:border-s-2 [&_blockquote]:border-gray-300 [&_blockquote]:ps-3 [&_blockquote]:italic dark:[&_blockquote]:border-gray-600",
  "[&_hr]:my-3 [&_hr]:border-gray-200 dark:[&_hr]:border-gray-700",
  "[&_pre]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-gray-100 [&_pre]:p-2 [&_pre]:font-mono [&_pre]:text-xs dark:[&_pre]:bg-gray-800",
  "[&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-gray-800"
].join(" ");

export interface RichTextEditorProps {
  /** HTML body to display. Must be the string `onChange` last reported. */
  value: string;
  /** Receives the serialized HTML after every user edit. */
  onChange: (html: string) => void;
  disabled?: boolean;
  /** Hint rendered while the document is empty (plain text, never HTML). */
  placeholder?: string;
  /** Id of the editable element, so an external <label htmlFor> can point at it. */
  id?: string;
  /** Accessible name of the editable area. */
  ariaLabel: string;
  /** Id of the element that describes the field (hint or error message). */
  ariaDescribedBy?: string;
  /** Marks the field as invalid for assistive technology. */
  isInvalid?: boolean;
  /**
   * Extra toolbar actions, given the plain-text inserter for the current
   * selection. This is the seam the Placeholder Selector plugs into; the editor
   * stays unaware of placeholders and of any other module.
   */
  renderToolbarActions?: (insertText: (text: string) => void) => ReactNode;
  /**
   * Extra actions rendered in a strip under the writing area, given the same
   * inserter. This is where the most-used fields live as one-click chips: outside
   * the toolbar, so inserting one needs no popover.
   */
  renderFooterActions?: (insertText: (text: string) => void) => ReactNode;
  /**
   * Turns `{{key}}` tokens already in the content into removable badges that show
   * a translated label. The document keeps the raw token, so the HTML submitted to
   * the backend is unchanged and the badge can be formatted like ordinary text.
   *
   * `labels` must be a stable reference (memoize it): the editor refreshes the
   * badges whenever it changes.
   */
  tokenChips?: TokenChipSetup;
}

/** Label source + wording for token badges (see `tokenChips` above). */
export interface TokenChipSetup {
  /** Variable key -> label in the active language. Keys absent here stay as text. */
  labels: Record<string, string>;
  /** Accessible name of a badge's remove control, e.g. `Remove {{label}}`. */
  removeLabel: (label: string) => string;
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  disabled = false,
  placeholder,
  id,
  ariaLabel,
  ariaDescribedBy,
  isInvalid = false,
  renderToolbarActions,
  renderFooterActions,
  tokenChips
}) => {
  // Read by the decoration plugin at draw time, so the extension list can be
  // created once while the labels keep up with the placeholder source and the
  // active language. The setup object is captured whole to keep both callbacks in
  // step with the latest render.
  const tokenChipsRef = useRef(tokenChips);
  tokenChipsRef.current = tokenChips;

  // Created once: rebuilding the extension list on a render would rebuild the
  // editor's schema.
  const extensions = useMemo(
    () =>
      createRichTextExtensions({
        resolveTokenLabel: (key) => tokenChipsRef.current?.labels[key] ?? null,
        renderTokenRemoveLabel: (label) =>
          tokenChipsRef.current?.removeLabel(label) ?? label
      }),
    []
  );

  // The last HTML this editor produced. `value` equals it after our own edits,
  // which is how an echo from the parent is told apart from a real external change.
  const lastEmittedRef = useRef(value);

  // The callback is read through a ref so a new function identity from the parent
  // does not have to be a dependency of anything.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Where the caret was the last time the editor held it. Opening the Placeholder
  // Selector blurs the editor; ProseMirror keeps its selection across that blur,
  // but an editor that was never focused still reports the document start, and a
  // token inserted there would land before the greeting instead of at the caret.
  const lastSelectionRef = useRef<RichTextSelection | null>(null);

  const editor = useEditor({
    extensions,
    content: value,
    editable: !disabled,
    // Created during the first render (this app is a client-side SPA).
    immediatelyRender: true,
    // The toolbar reads live state through `useEditorState`; re-rendering the whole
    // editor component on every keystroke would be wasted work.
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: CONTENT_CLASSES,
        // The contenteditable is the form control; these say so to assistive tech.
        role: "textbox",
        "aria-multiline": "true"
      }
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      lastEmittedRef.current = html;
      onChangeRef.current(html);
    },
    onSelectionUpdate: ({ editor: instance }) => {
      lastSelectionRef.current = {
        from: instance.state.selection.from,
        to: instance.state.selection.to
      };
    }
  });

  // `useEditor` does not re-apply options, so read-only is mirrored explicitly.
  //
  // The second argument matters: `setEditable` emits an `update` event by default,
  // and on mount that would report the just-loaded content to `onChange` as if the
  // user had edited it (which, in the form, marks a freshly opened template dirty).
  useEffect(() => {
    if (!editor) {
      return;
    }
    editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  // Apply an EXTERNAL change only. Our own emission comes back identical, so this
  // returns immediately and the caret is never disturbed mid-typing.
  useEffect(() => {
    if (!editor) {
      return;
    }
    if (value === lastEmittedRef.current) {
      return;
    }
    lastEmittedRef.current = value;
    // `emitUpdate: false` keeps an external load from calling onChange right back.
    editor.commands.setContent(value, { emitUpdate: false });
    lastSelectionRef.current = null;
  }, [editor, value]);

  // The aria state belongs to the parent's render, so it is written on the real
  // element each time those props change rather than frozen at creation.
  useEffect(() => {
    if (!editor) {
      return;
    }
    const element = editor.view.dom;
    if (id) {
      element.setAttribute("id", id);
    }
    else {
      element.removeAttribute("id");
    }
    element.setAttribute("aria-label", ariaLabel);
    if (ariaDescribedBy) {
      element.setAttribute("aria-describedby", ariaDescribedBy);
    }
    else {
      element.removeAttribute("aria-describedby");
    }
    if (isInvalid) {
      element.setAttribute("aria-invalid", "true");
    }
    else {
      element.removeAttribute("aria-invalid");
    }
  }, [editor, id, ariaLabel, ariaDescribedBy, isInvalid]);

  // The empty-state hint must follow the document, which is a transaction-level
  // change. `useEditorState` subscribes to transactions and re-renders only when
  // this value flips, so the hint costs nothing per keystroke.
  const isEmpty =
    useEditorState({
      editor: editor as Editor | null,
      selector: ({ editor: instance }) => (instance ? instance.isEmpty : true)
    }) ?? true;

  // Badges are computed from the labels the plugin reads, not from the document,
  // so a transaction that changes nothing is what asks ProseMirror to redraw them.
  // It does not emit `onChange` (the document is untouched).
  useEffect(() => {
    if (!editor) {
      return;
    }
    editor.view.dispatch(editor.state.tr.setMeta("tokenChipsRefresh", true));
  }, [editor, tokenChips?.labels]);

  /**
   * Insert plain text at the current selection (replacing it when there is one).
   * The behaviour itself lives in `richTextInsertion.ts`, where it is proven
   * against a real editor and an explicit caret.
   */
  const insertText = useCallback(
    (text: string) => {
      if (!editor || disabled) {
        return;
      }
      insertPlainTextAtSelection(editor, text, lastSelectionRef.current);
    },
    [editor, disabled]
  );

  const toolbarActions = renderToolbarActions ? renderToolbarActions(insertText) : undefined;
  const footerActions = renderFooterActions ? renderFooterActions(insertText) : undefined;

  const wrapperClasses = [
    "relative rounded-lg border bg-transparent shadow-theme-xs",
    disabled
      ? "cursor-not-allowed border-gray-300 bg-gray-100 opacity-50 dark:border-gray-700 dark:bg-gray-800"
      : isInvalid
        ? "border-error-300 focus-within:ring-3 focus-within:ring-error-500/10 dark:border-error-800"
        : "border-gray-300 focus-within:border-brand-300 focus-within:ring-3 focus-within:ring-brand-500/10 dark:border-gray-700 dark:focus-within:border-brand-800"
  ].join(" ");

  return (
    <div className={wrapperClasses}>
      <RichTextEditorToolbar editor={editor} disabled={disabled} actions={toolbarActions} />

      <div className="relative">
        <EditorContent editor={editor} />
        {isEmpty && placeholder && (
          <p
            // A hint, not a value: it is never part of the document and never
            // submitted, so it stays out of the accessibility tree as content.
            aria-hidden="true"
            className="pointer-events-none absolute start-0 top-0 px-4 py-3 text-sm text-gray-400 dark:text-gray-500"
          >
            {placeholder}
          </p>
        )}
      </div>

      {footerActions && (
        // Below the writing area and outside the formatting bar, so the one-click
        // fields are always visible without opening anything.
        <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 px-3 py-2 dark:border-gray-700">
          {footerActions}
        </div>
      )}
    </div>
  );
};

export default RichTextEditor;
