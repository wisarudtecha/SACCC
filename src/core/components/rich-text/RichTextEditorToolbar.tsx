// src/core/components/rich-text/RichTextEditorToolbar.tsx
//
// The editor's formatting bar. Presentational: it is handed the editor instance
// and reports nothing upward, so the editor stays the only owner of the content.
//
// Active states are read through `useEditorState`, not from the `editor` object
// directly. `useEditor` in Tiptap 3 does not re-render on every transaction
// (`shouldRerenderOnTransaction` defaults to false), so a toolbar that read
// `editor.isActive(...)` during its own render would show the state from whenever
// it last happened to render. `useEditorState` subscribes to transactions and
// re-renders only when the selected values actually change.
import React, { type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  Bold as BoldIcon,
  Italic as ItalicIcon,
  List as ListIcon,
  ListOrdered as ListOrderedIcon,
  Redo2 as RedoIcon,
  Underline as UnderlineIcon,
  Undo2 as UndoIcon
} from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { normalizeRichTextColor } from "@/core/utils/richTextColors";
import { RICH_TEXT_LABELS } from "./richTextLabels";
import RichTextColorControl from "./RichTextColorControl";
import RichTextLinkControl from "./RichTextLinkControl";
import ToolbarButton from "./ToolbarButton";

/** Heading levels the toolbar offers. The schema keeps 1-6 (see richTextEditorExtensions). */
const TOOLBAR_HEADING_LEVELS = [1, 2, 3] as const;

export interface RichTextEditorToolbarProps {
  editor: Editor | null;
  disabled: boolean;
  /** Extra actions rendered at the end of the bar (the Placeholder Selector). */
  actions?: ReactNode;
}

interface ToolbarState {
  headingValue: string;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  textColor: string | null;
  backgroundColor: string | null;
  isBulletList: boolean;
  isOrderedList: boolean;
  isLink: boolean;
  linkHref: string | null;
  canUndo: boolean;
  canRedo: boolean;
}

const IDLE_STATE: ToolbarState = {
  headingValue: "p",
  isBold: false,
  isItalic: false,
  isUnderline: false,
  textColor: null,
  backgroundColor: null,
  isBulletList: false,
  isOrderedList: false,
  isLink: false,
  linkHref: null,
  canUndo: false,
  canRedo: false
};

const readToolbarState = (editor: Editor | null): ToolbarState => {
  if (!editor) {
    return IDLE_STATE;
  }
  const headingLevel = TOOLBAR_HEADING_LEVELS.find((level) =>
    editor.isActive("heading", { level })
  );
  const href = editor.getAttributes("link").href;
  const textStyle = editor.getAttributes("textStyle") as {
    color?: string | null;
    backgroundColor?: string | null;
  };

  return {
    headingValue: headingLevel ? `h${headingLevel}` : "p",
    isBold: editor.isActive("bold"),
    isItalic: editor.isActive("italic"),
    isUnderline: editor.isActive("underline"),
    textColor: normalizeRichTextColor("text", textStyle.color),
    backgroundColor: normalizeRichTextColor("background", textStyle.backgroundColor),
    isBulletList: editor.isActive("bulletList"),
    isOrderedList: editor.isActive("orderedList"),
    isLink: editor.isActive("link"),
    linkHref: typeof href === "string" && href ? href : null,
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo()
  };
};

const SEPARATOR = (
  <span className="mx-1 h-5 w-px shrink-0 bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
);

const RichTextEditorToolbar: React.FC<RichTextEditorToolbarProps> = ({
  editor,
  disabled,
  actions
}) => {
  const { t } = useTranslation();

  const state =
    useEditorState({
      editor,
      selector: ({ editor: instance }) => readToolbarState(instance)
    }) ?? IDLE_STATE;

  const handleHeadingChange = (next: string) => {
    if (!editor || disabled) {
      return;
    }
    if (next === "p") {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number(next.replace("h", ""));
    if (TOOLBAR_HEADING_LEVELS.includes(level as (typeof TOOLBAR_HEADING_LEVELS)[number])) {
      // `setHeading` replaces the block instead of toggling it, so choosing the
      // level the caret already has keeps it rather than reverting to a paragraph.
      editor.chain().focus().setHeading({ level: level as 1 | 2 | 3 }).run();
    }
  };

  return (
    <div
      role="toolbar"
      aria-label={t(RICH_TEXT_LABELS.toolbar)}
      className="flex flex-wrap items-center gap-1 rounded-t-lg border-b border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-gray-700 dark:bg-gray-800/60"
    >
      <select
        value={state.headingValue}
        onChange={(event) => handleHeadingChange(event.target.value)}
        disabled={disabled || !editor}
        aria-label={t(RICH_TEXT_LABELS.textStyle)}
        className="h-8 shrink-0 rounded-md border border-gray-300 bg-white px-2 text-xs font-medium text-gray-700 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:focus:border-brand-800"
      >
        <option value="p">{t(RICH_TEXT_LABELS.paragraph)}</option>
        {TOOLBAR_HEADING_LEVELS.map((level) => (
          <option key={level} value={`h${level}`}>
            {t(RICH_TEXT_LABELS.heading, { level })}
          </option>
        ))}
      </select>

      {SEPARATOR}

      <ToolbarButton
        label={t(RICH_TEXT_LABELS.bold)}
        isActive={state.isBold}
        disabled={disabled || !editor}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <BoldIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label={t(RICH_TEXT_LABELS.italic)}
        isActive={state.isItalic}
        disabled={disabled || !editor}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label={t(RICH_TEXT_LABELS.underline)}
        isActive={state.isUnderline}
        disabled={disabled || !editor}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      {SEPARATOR}

      <RichTextColorControl
        editor={editor}
        disabled={disabled}
        role="text"
        activeColor={state.textColor}
      />
      <RichTextColorControl
        editor={editor}
        disabled={disabled}
        role="background"
        activeColor={state.backgroundColor}
      />

      {SEPARATOR}

      <ToolbarButton
        label={t(RICH_TEXT_LABELS.bulletList)}
        isActive={state.isBulletList}
        disabled={disabled || !editor}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <ListIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label={t(RICH_TEXT_LABELS.orderedList)}
        isActive={state.isOrderedList}
        disabled={disabled || !editor}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      {SEPARATOR}

      <RichTextLinkControl
        editor={editor}
        disabled={disabled || !editor}
        isActive={state.isLink}
        currentHref={state.linkHref}
      />

      {SEPARATOR}

      <ToolbarButton
        label={t(RICH_TEXT_LABELS.undo)}
        disabled={disabled || !editor || !state.canUndo}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        <UndoIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label={t(RICH_TEXT_LABELS.redo)}
        disabled={disabled || !editor || !state.canRedo}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        <RedoIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      {actions && <div className="ms-auto flex items-center gap-2 ps-2">{actions}</div>}
    </div>
  );
};

export default RichTextEditorToolbar;
