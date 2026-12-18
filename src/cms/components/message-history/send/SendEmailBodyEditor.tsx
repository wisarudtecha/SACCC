// src/cms/components/message-history/send/SendEmailBodyEditor.tsx
//
// The body of the email, in the two input modes the feature supports, with ONE output: HTML.
//
//   html mode  -> the shared RichTextEditor (Tiptap). What it reports is already HTML.
//   text mode  -> a textarea. What it holds is plain text and is ESCAPED into paragraphs on the way
//                 out, by `plainTextToHtml`, because the Send API has no `contentType` field and the
//                 frontend is what guarantees the submitted body is HTML.
//
// BOTH FIELDS ARE ALWAYS KEPT
// ---------------------------
// The value carries `html` AND `text`, and a mode switch converts one into the other rather than
// discarding it, so a reader can look at their message the other way and come back. The conversion
// is lossy in exactly one direction (formatting is dropped when going to plain text), which the
// hint under the switch says out loud — silently losing bold text on a click would be the bug this
// design exists to prevent.
//
// A PLACEHOLDER IS INSERTED, NEVER TYPED. The token comes from the Placeholder Selector and lands at
// the caret: `insertPlaceholderToken` replaces the selection, and the caret is restored afterwards so
// the reader can carry on typing. In rich mode the selector rides in the editor's toolbar, where the
// shared editor's `renderToolbarActions` seam puts it.
import React, { useCallback, useId, useRef } from "react";
import RichTextEditor from "@/core/components/rich-text/RichTextEditor";
import PlaceholderSelector from "@/core/components/email-placeholder/PlaceholderSelector";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import { insertPlaceholderToken } from "@/core/utils/emailPlaceholderInsertion";
import { htmlToPlainText, plainTextToHtml } from "@/core/utils/plainTextToHtml";

/** Which field is being edited, and both contents so a switch can keep them. */
export interface SendEmailBodyDraft {
  mode: "html" | "text";
  /** The rich text document, as the editor serializes it. */
  html: string;
  /** The plain text, as typed. */
  text: string;
}

export const EMPTY_BODY_DRAFT: SendEmailBodyDraft = { mode: "html", html: "", text: "" };

/** The HTML that goes on the wire, whichever mode produced it. */
export const resolveBodyHtml = (value: SendEmailBodyDraft): string =>
  value.mode === "html" ? value.html : plainTextToHtml(value.text);

export interface SendEmailBodyEditorProps {
  id: string;
  /** Accessible name of the writing area, e.g. "Email body". */
  fieldLabel: string;
  value: SendEmailBodyDraft;
  onChange: (next: SendEmailBodyDraft) => void;
  source: EmailPlaceholderSource;
  /** `{{key}}` -> label, for the token badges in rich mode. Must be memoised. */
  labels: Record<string, string>;
  removeLabel: (label: string) => string;
  disabled?: boolean;
  hasError?: boolean;
  /**
   * Whether the reader may switch to plain text. Off for a preview email, whose body the backend
   * produced as HTML: offering a "plain text" view of it would invite a conversion the contract does
   * not ask for, and the two-mode switch belongs to manual compose (§6.5).
   */
  allowPlainText?: boolean;
}

const SendEmailBodyEditor: React.FC<SendEmailBodyEditorProps> = ({
  id,
  fieldLabel,
  value,
  onChange,
  source,
  labels,
  removeLabel,
  disabled = false,
  hasError = false,
  allowPlainText = true
}) => {
  const { t } = useTranslation();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const errorId = useId();
  const describedBy = `${hintId}${hasError ? ` ${errorId}` : ""}`;

  const switchMode = (next: "html" | "text") => {
    if (next === value.mode) {
      return;
    }
    if (next === "text") {
      // Keep the html in the value AND seed the textarea with its readable text, so the two views can
      // be compared and the rich one comes back unchanged.
      onChange({ ...value, mode: "text", text: htmlToPlainText(value.html) });
      return;
    }
    // Back to rich text: when the plain text was never edited, restore the ORIGINAL document (bold,
    // links, lists and all). Only an actually edited textarea is converted, because that text is what
    // the reader meant to keep.
    const wasEdited = value.text !== htmlToPlainText(value.html);
    onChange({
      ...value,
      mode: "html",
      html: wasEdited ? plainTextToHtml(value.text) : value.html
    });
  };

  const insertIntoText = useCallback(
    (token: string) => {
      const element = textareaRef.current;
      const result = insertPlaceholderToken(
        value.text,
        token,
        element?.selectionStart ?? null,
        element?.selectionEnd ?? null
      );
      onChange({ ...value, text: result.value });
      // Restore the caret after React has written the new value, so the next keystroke continues
      // after the token instead of at the end of the field.
      requestAnimationFrame(() => {
        element?.focus();
        element?.setSelectionRange(result.caret, result.caret);
      });
    },
    [onChange, value]
  );

  const modeButton = (mode: "html" | "text", labelKey: string) => (
    <button
      type="button"
      data-mode={mode}
      aria-pressed={value.mode === mode}
      disabled={disabled}
      onClick={() => switchMode(mode)}
      className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 ${
        value.mode === mode
          ? "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-800"
          : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/[0.05]"
      }`}
    >
      {t(labelKey)}
    </button>
  );

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
          {t("message_history.send.field.body.label")}
        </label>
        {allowPlainText && (
          <div
            role="group"
            aria-label={t("message_history.send.body.mode.label")}
            className="inline-flex items-center gap-1 rounded-lg bg-gray-50 p-0.5 dark:bg-white/[0.04]"
          >
            {modeButton("html", "message_history.send.body.mode.html")}
            {modeButton("text", "message_history.send.body.mode.text")}
          </div>
        )}
      </div>

      {value.mode === "html" ? (
        <RichTextEditor
          id={id}
          ariaLabel={`${fieldLabel}`}
          ariaDescribedBy={describedBy}
          isInvalid={hasError}
          disabled={disabled}
          value={value.html}
          onChange={(html) => onChange({ ...value, html })}
          tokenChips={{ labels, removeLabel }}
          renderToolbarActions={(insertText) => (
            <PlaceholderSelector
              source={source}
              onSelect={insertText}
              disabled={disabled}
              fieldLabel={fieldLabel}
              // The editor toolbar sits at the right edge of a bounded panel: a 24rem panel opening
              // to the right of it would run past the drawer.
              align="end"
            />
          )}
        />
      ) : (
        <textarea
          ref={textareaRef}
          id={id}
          value={value.text}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, text: event.target.value })}
          rows={10}
          aria-label={`${fieldLabel}`}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          placeholder={t("message_history.send.field.body.placeholder")}
          className={`w-full rounded-lg border bg-transparent px-3 py-2 text-sm text-gray-900 shadow-theme-xs outline-hidden placeholder:text-gray-400 focus:ring-3 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-900 dark:text-white ${
            hasError
              ? "border-error-500 focus:border-error-300 focus:ring-error-500/20"
              : "border-gray-300 focus:border-brand-300 focus:ring-brand-500/20 dark:border-gray-700"
          }`}
        />
      )}

      {value.mode === "text" && allowPlainText && (
        <div className="flex flex-wrap items-center gap-2">
          <PlaceholderSelector
            source={source}
            onSelect={insertIntoText}
            disabled={disabled}
            fieldLabel={fieldLabel}
          />
        </div>
      )}

      <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
        {t("message_history.send.body.mode.switch_hint")}
      </p>

      {hasError && (
        <p id={errorId} role="alert" className="text-xs text-error-500 dark:text-error-400">
          {t("message_history.send.field.required")}
        </p>
      )}
    </div>
  );
};

export default SendEmailBodyEditor;
