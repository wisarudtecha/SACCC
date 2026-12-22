// src/core/components/rich-text/ToolbarButton.tsx
//
// One square, icon-only control in the editor toolbar.
//
// Why not the shared `Button` (`@/core/components/ui/button/Button`): a toolbar
// needs (a) `type="button"`, because the editor may be mounted inside a form and
// a bare <button> submits it; (b) `aria-pressed`, so a screen-reader user is told
// whether Bold is currently ON; and (c) fixed icon-only sizing, which `Button`
// cannot express because its size presets own the padding utilities and a
// `className` override would compete with them in the same CSS layer.
//
// The colours and radii are the app's existing tokens, copied from `Button`'s
// `outline` variant and from the Placeholder Selector's trigger, so the toolbar
// looks like the rest of the design system without introducing a new one.
import React from "react";

export interface ToolbarButtonProps {
  /** Accessible name and tooltip, already translated. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /**
   * Toggle state. Omit for a plain action (undo, colour picker) so the button is
   * not announced as a toggle that is currently off.
   */
  isActive?: boolean;
  /** Set when the button opens a popover/dialog, so assistive tech announces it. */
  ariaHasPopup?: "dialog" | "menu" | "listbox";
  /** Expanded state of the popover/dialog this button controls. */
  ariaExpanded?: boolean;
  children: React.ReactNode;
}

const BASE_CLASSES =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md ring-1 ring-inset transition " +
  "focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-40";

const INACTIVE_CLASSES =
  "bg-white text-gray-700 ring-gray-300 hover:bg-gray-50 " +
  "dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-white/[0.03]";

const ACTIVE_CLASSES =
  "bg-brand-50 text-brand-700 ring-brand-300 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-700";

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  label,
  onClick,
  disabled = false,
  isActive,
  ariaHasPopup,
  ariaExpanded,
  children
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={label}
    aria-label={label}
    aria-pressed={isActive}
    aria-haspopup={ariaHasPopup}
    aria-expanded={ariaExpanded}
    className={`${BASE_CLASSES} ${isActive ? ACTIVE_CLASSES : INACTIVE_CLASSES}`}
  >
    {children}
  </button>
);

export default ToolbarButton;
