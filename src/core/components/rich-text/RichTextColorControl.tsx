// src/core/components/rich-text/RichTextColorControl.tsx
//
// One toolbar control: the text-colour picker or the background-highlight picker.
// Both render the same fixed palette and a "remove colour" action; the only
// difference is which palette and which Tiptap command they use.
//
// Why fixed positioning rather than the link control's `absolute` popover: this
// control lives inside the email-template dialog, whose body scrolls. An absolutely
// positioned panel can be clipped by that scroll box, while a fixed panel anchored to
// the trigger's measured rect stays visible. The same reason the Placeholder Selector
// was moved to fixed positioning (see the anti-regression note on focus/scroll).
//
// Keyboard: the trigger is a button with aria-haspopup/aria-expanded; the panel is a
// dialog labelled by the trigger's name; swatch buttons are real buttons with an
// accessible colour name and aria-pressed; Escape closes and returns focus to the
// trigger with preventScroll so opening/closing never scrolls the dialog.
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Baseline, Eraser, Highlighter } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  RICH_TEXT_BACKGROUND_COLORS,
  RICH_TEXT_TEXT_COLORS,
  normalizeRichTextColor,
  type RichTextColorOption,
  type RichTextColorRole
} from "@/core/utils/richTextColors";
import { RICH_TEXT_LABELS } from "./richTextLabels";
import ToolbarButton from "./ToolbarButton";

export interface RichTextColorControlProps {
  editor: Editor | null;
  disabled: boolean;
  role: RichTextColorRole;
  /** The palette colour currently applied at the selection/caret, or null. */
  activeColor: string | null;
}

const PANEL_WIDTH = 236;
const VIEWPORT_MARGIN = 8;
const PANEL_ESTIMATED_HEIGHT = 190;

const RichTextColorControl: React.FC<RichTextColorControlProps> = ({
  editor,
  disabled,
  role,
  activeColor
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [panelPosition, setPanelPosition] = useState({ top: VIEWPORT_MARGIN, left: VIEWPORT_MARGIN });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);

  const isTextRole = role === "text";
  const palette: readonly RichTextColorOption[] = isTextRole
    ? RICH_TEXT_TEXT_COLORS
    : RICH_TEXT_BACKGROUND_COLORS;
  const label = t(isTextRole ? RICH_TEXT_LABELS.colorTextLabel : RICH_TEXT_LABELS.colorBackgroundLabel);

  const focusTrigger = () => {
    triggerRef.current?.querySelector("button")?.focus({ preventScroll: true });
  };

  const close = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) {
      focusTrigger();
    }
  };

  const readPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - PANEL_WIDTH - VIEWPORT_MARGIN);
    const left = Math.min(Math.max(VIEWPORT_MARGIN, rect.left), maxLeft);
    const belowTop = rect.bottom + 6;
    const opensAbove =
      belowTop + PANEL_ESTIMATED_HEIGHT > window.innerHeight
      && rect.top > PANEL_ESTIMATED_HEIGHT + 6;
    setPanelPosition({
      top: opensAbove ? Math.max(VIEWPORT_MARGIN, rect.top - PANEL_ESTIMATED_HEIGHT - 6) : belowTop,
      left
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    readPosition();
    window.addEventListener("resize", readPosition);
    window.addEventListener("scroll", readPosition, true);
    return () => {
      window.removeEventListener("resize", readPosition);
      window.removeEventListener("scroll", readPosition, true);
    };
  }, [isOpen, readPosition]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  const apply = (value: string) => {
    if (!editor || disabled) {
      return;
    }
    const normalized = normalizeRichTextColor(role, value);
    if (!normalized) {
      return;
    }
    if (isTextRole) {
      editor.chain().focus().setRichTextTextColor(normalized).run();
    }
    else {
      editor.chain().focus().setRichTextBackgroundColor(normalized).run();
    }
    setIsOpen(false);
  };

  const remove = () => {
    if (!editor || disabled) {
      return;
    }
    if (isTextRole) {
      editor.chain().focus().unsetRichTextTextColor().run();
    }
    else {
      editor.chain().focus().unsetRichTextBackgroundColor().run();
    }
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          // Keep Escape from reaching the surrounding modal, which would close the
          // whole form while the user is only dismissing this palette.
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <span ref={triggerRef} className="inline-flex">
        <ToolbarButton
          label={label}
          onClick={() => {
            if (isOpen) {
              close(false);
              return;
            }
            // Measure before opening so the panel appears at the trigger on its
            // very first paint (the effect keeps it anchored on scroll/resize).
            readPosition();
            setIsOpen(true);
          }}
          disabled={disabled || !editor}
          ariaHasPopup="dialog"
          ariaExpanded={isOpen}
        >
          {isTextRole ? (
            <Baseline className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Highlighter className="h-4 w-4" aria-hidden="true" />
          )}
        </ToolbarButton>
      </span>

      {isOpen && (
        <div
          role="dialog"
          aria-label={label}
          className="rounded-xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark"
          style={{
            position: "fixed",
            top: panelPosition.top,
            left: panelPosition.left,
            width: PANEL_WIDTH,
            zIndex: 100000
          }}
        >
          <p className="mb-2 text-xs font-medium text-gray-700 dark:text-gray-300">{label}</p>

          <div className="flex flex-wrap gap-1.5">
            {palette.map((option) => {
              const isSelected = activeColor === option.value;
              const optionLabel = t(option.labelKey);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-label={optionLabel}
                  title={optionLabel}
                  aria-pressed={isSelected}
                  onClick={() => apply(option.value)}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs font-semibold transition focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 ${
                    isSelected
                      ? "border-brand-500 ring-2 ring-brand-500/30"
                      : "border-gray-300 dark:border-gray-700"
                  }`}
                >
                  {isTextRole ? (
                    <span aria-hidden="true" style={{ color: option.value }}>
                      A
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 rounded-sm"
                      style={{ backgroundColor: option.value }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={remove}
              disabled={disabled || !editor}
              className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300 dark:hover:text-white"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              {t(RICH_TEXT_LABELS.colorRemove)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RichTextColorControl;
