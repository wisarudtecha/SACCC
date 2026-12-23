// src/cms/components/message-history/send/SendEmailDrawer.tsx
//
// The overlay the shared send form lives in, mounted by both entry points (Case Detail and the
// case-scoped Message History). A drawer on a wide screen and a full-screen sheet on a phone, which
// is the pattern the rest of this application uses for a task that should not replace the page.
//
// FOUR THINGS THE SHARED `Modal` DOES NOT DO, AND THIS WRAPPER DOES
// ----------------------------------------------------------------
//   - it closes on Escape WITHOUT the dialog underneath also closing: the listener is registered in
//     the capture phase and stops the event, so the case message-history dialog (whose `Modal` closes
//     on any Escape) keeps its place while the send drawer is what goes away;
//   - it moves focus into the panel on open and returns it to whatever opened the drawer on close, so
//     a keyboard user is not dropped back at the top of the case screen;
//   - it renders NOTHING while closed. That is what keeps a closed drawer from asking the backend for
//     a preview: `SharedSendEmail` mounts the preview query, and a hidden-but-mounted panel would
//     spend a request the reader never asked for;
//   - it says it is a dialog (role, aria-modal, aria-labelledby) instead of relying on the backdrop.
//
// It deliberately does not trap the tab key: the panel is rendered last in this subtree and the
// application has one other focusable region behind it, which is the same trade the case message
// history dialog already makes. Closing returns the focus, so the escape hatch exists.
import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { useToast } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import SharedSendEmail from "./SharedSendEmail";

export interface SendEmailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** The case the email belongs to. Sending is never reachable without one. */
  caseId: string;
  /** Called after a confirmed, successful send (the caller refreshes the Sent list). */
  onSent?: () => void;
}

const TITLE_ID = "send-email-drawer-title";

const SendEmailDrawer: React.FC<SendEmailDrawerProps> = ({ isOpen, onClose, caseId, onSent }) => {
  const { t } = useTranslation();
  // The result of a send has to be visible where the reader is looking: a toast over the drawer, and
  // not a banner they might scroll away from. The stack lives here because this is the layer that is
  // mounted for as long as the send is possible.
  const { toasts, addToast, removeToast } = useToast();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Focus in on open, back out on close.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    panelRef.current?.focus();
    return () => {
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      previous?.focus();
    };
  }, [isOpen]);

  // Escape closes THIS layer only. Capture phase + stopPropagation keeps the dialog underneath (the
  // case message history) from treating the same keypress as its own close.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[100000] flex justify-end" role="presentation">
      <div
        data-testid="send-email-backdrop"
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="relative flex h-full w-full flex-col bg-white shadow-theme-xl outline-none dark:bg-gray-900 sm:w-1/2"
      >
        <header className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 id={TITLE_ID} className="text-base font-semibold text-gray-900 dark:text-white">
                {t("message_history.send.title")}
              </h2>
              <span
                data-testid="send-email-case"
                className="min-w-0 break-words text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("message_history.send.scope_case", { caseId })}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {t("message_history.send.subtitle")}
            </p>
          </div>
          <button
            type="button"
            data-testid="send-email-close"
            onClick={onClose}
            aria-label={t("message_history.send.action.close")}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col p-4">
          <SharedSendEmail caseId={caseId} onSent={() => onSent?.()} notify={addToast} />
        </div>
      </div>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
};

export default SendEmailDrawer;
