// src/core/components/rich-text/PlaceholderChipInput.tsx
//
// A ONE-LINE text field in which `{{key}}` data fields are shown as their label.
//
// The requirement it serves (escalation email subjects): the admin inserts a field
// with the Placeholder Selector, then sees, edits and deletes it as a LABEL — never as
// the `{{key}}` syntax. The value that leaves the field is still plain text containing
// `{{key}}`, because that is what the API stores; only what is drawn differs.
//
// Why Tiptap and not a contenteditable of its own: the badge mechanism already exists
// (`TokenChips`), and it is a DECORATION, so the document keeps the literal token and
// `getText()` returns exactly the string the backend expects. Re-implementing it would
// be a second, divergent answer to the same problem.
//
// Differences from `RichTextEditor` that matter:
//   - value in/out is PLAIN TEXT (`getText`), not HTML: a subject is a String, not markup;
//   - the schema is one paragraph (`createChipInputExtensions`), so there is nothing to
//     format and Enter cannot create a new line;
//   - content is loaded as a document JSON, never as an HTML string, because a subject
//     containing `<` or `&` must not be parsed as markup;
//   - pasted line breaks become spaces (`blockSeparator: " "`), so a pasted paragraph
//     cannot turn a one-line field into two.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createChipInputExtensions } from "./richTextEditorExtensions";

export interface PlaceholderChipInputHandle {
  /** Insert text at the caret (or replace the selection), then keep the focus. */
  insert: (text: string) => void;
  focus: () => void;
}

export interface PlaceholderChipInputProps {
  /** Plain text value, including any `{{key}}` tokens. */
  value: string;
  onChange: (next: string) => void;
  /** `{{key}}` -> label in the active language. Must be memoised by the caller. */
  labels: Record<string, string>;
  /** Accessible name of a badge's remove control, e.g. "Remove Case number". */
  removeLabel: (label: string) => string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  ariaLabel: string;
  ariaDescribedBy?: string;
  /**
   * Draw the text from the TOP of the field instead of centring it vertically, and let it wrap.
   *
   * The escalation form uses the default (one centred line, scrolling sideways) because its subject
   * sits in a dense grid of inputs. The send screen asks for the opposite: a subject the reader is
   * about to check against the case, where a wrapped line has to start at the top of the box and read
   * like a text area.
   */
  alignTop?: boolean;
}

/** The plain text of `value` as a one-paragraph document. */
const toDocument = (value: string) => ({
  type: "doc",
  content: [
    value
      ? { type: "paragraph", content: [{ type: "text", text: value }] }
      : { type: "paragraph" }
  ]
});

const PlaceholderChipInput = forwardRef<PlaceholderChipInputHandle, PlaceholderChipInputProps>(
  (
    {
      value,
      onChange,
      labels,
      removeLabel,
      id,
      placeholder,
      disabled = false,
      hasError = false,
      ariaLabel,
      ariaDescribedBy,
      alignTop = false
    },
    ref
  ) => {
    // Read at draw time by the decoration plugin, so the extension list can be built
    // once while the labels keep up with the placeholder source and the language.
    const labelsRef = useRef({ labels, removeLabel });
    labelsRef.current = { labels, removeLabel };

    const extensions = useMemo(
      () =>
        createChipInputExtensions({
          resolveTokenLabel: key => labelsRef.current.labels[key] ?? null,
          renderTokenRemoveLabel: label => labelsRef.current.removeLabel(label)
        }),
      []
    );

    /** The last text this field produced; an echo of it must not reset the document. */
    const lastEmittedRef = useRef(value);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const editor = useEditor({
      extensions,
      content: toDocument(value),
      editable: !disabled,
      immediatelyRender: true,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: "outline-hidden text-sm text-gray-800 dark:text-white/90",
          // The contenteditable is the form control; say so to assistive tech.
          role: "textbox",
          "aria-multiline": "false"
        },
        // Enter must not add a paragraph: this is a one-line field, and a stray newline
        // would also change the string the backend stores.
        handleKeyDown: (_view, event) => event.key === "Enter"
      },
      onUpdate: ({ editor: instance }) => {
        // `blockSeparator: " "` flattens a multi-paragraph paste into one line.
        const text = instance.getText({ blockSeparator: " " });
        lastEmittedRef.current = text;
        onChangeRef.current(text);
      }
    });

    useEffect(() => {
      if (!editor) {
        return;
      }
      // `setEditable` emits an update by default; on mount that would report the
      // freshly loaded value to `onChange` as if the admin had typed it.
      editor.setEditable(!disabled, false);
    }, [editor, disabled]);

    // Apply an EXTERNAL change only: our own emission comes back identical.
    useEffect(() => {
      if (!editor) {
        return;
      }
      if (value === lastEmittedRef.current) {
        return;
      }
      lastEmittedRef.current = value;
      editor.commands.setContent(toDocument(value), { emitUpdate: false });
    }, [editor, value]);

    // The aria/id state belongs to the parent's render, so it is written on the real
    // element whenever those props change rather than frozen at creation.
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
      if (hasError) {
        element.setAttribute("aria-invalid", "true");
      }
      else {
        element.removeAttribute("aria-invalid");
      }
    }, [editor, id, ariaLabel, ariaDescribedBy, hasError]);

    useImperativeHandle(
      ref,
      () => ({
        insert: (text: string) => {
          if (!editor) {
            return;
          }
          // A trailing space, so the caret lands after the badge and the next word does
          // not run into it - the same rule the body editor follows.
          editor.chain().focus().insertContent(`${text} `).run();
        },
        focus: () => editor?.commands.focus()
      }),
      [editor]
    );

    const isEmpty = (editor?.getText() ?? "").trim() === "";

    return (
      <div
        // A bordered field has to be typeable from anywhere inside it, not only on the glyphs: a click
        // in the empty part focuses the editor instead of landing on a div.
        onMouseDown={(event) => {
          if (editor && !editor.view.dom.contains(event.target as Node)) {
            event.preventDefault();
            editor.commands.focus();
          }
        }}
        className={`relative w-full cursor-text overflow-hidden rounded-lg border bg-transparent px-4 text-sm shadow-theme-xs focus-within:ring-3 dark:bg-gray-900 ${
          alignTop ? "min-h-11 max-h-32 overflow-y-auto py-2.5" : "h-11"
        } ${
          hasError
            ? "border-error-500 focus-within:border-error-300 focus-within:ring-error-500/20"
            : "border-gray-300 focus-within:border-brand-300 focus-within:ring-brand-500/20 dark:border-gray-700"
        } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
      >
        {/* Default: one line, no scrollbar (a long subject scrolls sideways rather than growing the
            row). `alignTop`: the text starts at the top and wraps, so a long subject reads like the
            email it belongs to. */}
        <div
          className={
            alignTop
              // `[&>div]` is `EditorContent`'s own wrapper: without it the flex item shrinks to the
              // width of the text, so most of the field is dead space that cannot be clicked into.
              ? "flex w-full items-start whitespace-normal [&>div]:w-full [&_.ProseMirror]:w-full [&_.ProseMirror]:outline-hidden [&_.ProseMirror]:break-words"
              : "flex h-full w-full items-center overflow-x-auto whitespace-nowrap [&>div]:min-w-full [&_.ProseMirror]:min-w-full [&_.ProseMirror]:outline-hidden"
          }
        >
          <EditorContent editor={editor} />
        </div>

        {isEmpty && placeholder && (
          <span
            className={`pointer-events-none absolute inset-x-4 text-gray-400 dark:text-white/30 ${
              alignTop ? "top-2.5" : "inset-y-0 flex items-center"
            }`}
          >
            {placeholder}
          </span>
        )}
      </div>
    );
  }
);

PlaceholderChipInput.displayName = "PlaceholderChipInput";

export default PlaceholderChipInput;
