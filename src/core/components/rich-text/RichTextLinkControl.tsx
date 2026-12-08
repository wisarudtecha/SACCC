// src/core/components/rich-text/RichTextLinkControl.tsx
//
// The toolbar's Hyperlink control: a small popover with one URL field, plus the
// "remove link" action when the caret sits inside a link.
//
// Two rules it keeps, both of which are easy to get wrong:
//
//   1. The URL passes `normalizeSafeLinkUrl` before it becomes an href, so
//      `javascript:` and friends never enter the document. A rejected value shows
//      a message and changes nothing.
//   2. Opening the popover moves focus into its input, which blurs the editor.
//      ProseMirror keeps its selection across that blur, and every command below
//      starts with `.focus()` so the mark is applied to the text the user
//      selected, not to the document start.
import React, { useEffect, useId, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Link2Icon, Link2OffIcon } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { normalizeSafeLinkUrl } from "@/core/utils/richTextLink";
import { RICH_TEXT_LABELS } from "./richTextLabels";
import ToolbarButton from "./ToolbarButton";

export interface RichTextLinkControlProps {
  editor: Editor | null;
  disabled: boolean;
  /** True when the caret/selection already carries the link mark. */
  isActive: boolean;
  /** Current href of that link, if any — used to prefill the field. */
  currentHref: string | null;
}

const RichTextLinkControl: React.FC<RichTextLinkControlProps> = ({
  editor,
  disabled,
  isActive,
  currentHref
}) => {
  const { t } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  const urlId = useId();
  const errorId = useId();

  const containerRef = useRef<HTMLDivElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);

  const close = () => {
    setIsOpen(false);
    setError("");
  };

  const open = () => {
    if (disabled) {
      return;
    }
    setUrl(currentHref ?? "");
    setError("");
    setIsOpen(true);
  };

  // Focus the field so a keyboard user lands where they can type.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      urlRef.current?.focus();
      urlRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  // Click outside closes, in line with the Placeholder Selector. The trigger is
  // inside the container, so its own click toggles instead of closing first.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setError("");
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  const applyLink = () => {
    if (!editor) {
      return;
    }
    const safeUrl = normalizeSafeLinkUrl(url);
    if (!safeUrl) {
      setError(t(RICH_TEXT_LABELS.linkInvalid));
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: safeUrl }).run();
    close();
  };

  const removeLink = () => {
    if (!editor) {
      return;
    }
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    close();
  };

  const triggerLabel = isActive ? t(RICH_TEXT_LABELS.linkEdit) : t(RICH_TEXT_LABELS.linkAdd);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          // Keep Escape from reaching the surrounding modal, which would close the
          // whole form while the user is only dismissing this popover.
          event.stopPropagation();
          close();
        }
      }}
    >
      <ToolbarButton
        label={triggerLabel}
        onClick={() => (isOpen ? close() : open())}
        disabled={disabled}
        isActive={isOpen}
      >
        <Link2Icon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      {isOpen && (
        <div
          role="dialog"
          aria-label={triggerLabel}
          className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-3rem))] rounded-xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark"
        >
          <label
            htmlFor={urlId}
            className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
          >
            {t(RICH_TEXT_LABELS.linkUrlLabel)}
          </label>
          <input
            ref={urlRef}
            id={urlId}
            type="text"
            inputMode="url"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
            placeholder={t(RICH_TEXT_LABELS.linkUrlPlaceholder)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="h-9 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-brand-800"
          />
          {error && (
            <p id={errorId} role="alert" className="mt-1 text-xs text-red-500 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="mt-3 flex items-center justify-between gap-2">
            {isActive ? (
              <button
                type="button"
                onClick={removeLink}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-red-400 dark:hover:text-red-300"
              >
                <Link2OffIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {t(RICH_TEXT_LABELS.linkRemove)}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={close}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300 dark:hover:bg-white/[0.05]"
              >
                {t(RICH_TEXT_LABELS.linkCancel)}
              </button>
              <button
                type="button"
                onClick={applyLink}
                className="rounded-md bg-brand-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20"
              >
                {t(RICH_TEXT_LABELS.linkApply)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RichTextLinkControl;
