// src/cms/components/message-history/send/EmailRecipientInput.tsx
//
// One recipient field (To / CC / BCC) as a tag input: committed addresses are chips, the field takes
// the next one, and every chip has its own remove control.
//
// BATCH INPUT
// -----------
// Several addresses may be typed at once separated by `;` (e.g. `a@x.com; b@y.com`). Every entry is
// trimmed and blanks are ignored, the same rule Case Escalation Management applies to its recipient
// fields. A batch is accepted or refused as a whole.
//
// WHY `type="text"` AND NOT `type="email"`
// ----------------------------------------
// A native `type="email"` constraint blocks the form's submit event before any handler runs, so the
// app's own message — which names the address that is wrong — would never appear, and the browser
// bubble would be the only feedback. Validation lives in `sendEmailModel`, and this component repeats
// only the two rules it needs to keep a bad chip out of the field (format and duplicate).
//
// WHY THE REMOVE CONTROL IS A REAL BUTTON
// ---------------------------------------
// A clickable icon span is invisible to a keyboard and to a screen reader. Each chip is therefore a
// pair: the address as text, and a `<button type="button">` whose accessible name names the address
// it removes.
import React, { useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { isValidEmailAddress, normalizeRecipients } from "./sendEmailModel";

export interface EmailRecipientInputProps {
  /** Id of the `<input>`, so an external label or an error summary can point at it. */
  id: string;
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** From `validateSendEmailDraft`. `cc`/`bcc` never carry `required`. */
  error?: "required" | "invalid";
  disabled?: boolean;
  /** Optional helper line, associated with the input through `aria-describedby`. */
  hint?: string;
  placeholder?: string;
}

const EmailRecipientInput: React.FC<EmailRecipientInputProps> = ({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  hint,
  placeholder
}) => {
  const { t } = useTranslation();
  const [entry, setEntry] = useState("");
  // The refusal is cleared as soon as the reader types again, so the message cannot outlive the
  // value it described.
  const [refusal, setRefusal] = useState<"invalid" | "duplicate" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const errorId = useId();
  const chipsId = useId();

  const describedBy = [
    hint ? hintId : null,
    error ? errorId : null,
    refusal ? errorId : null
  ].filter(Boolean).join(" ") || undefined;

  const message = error === "required"
    ? t("message_history.send.field.required")
    : error === "invalid" || refusal === "invalid"
      ? t("message_history.send.field.invalid_email")
      : refusal === "duplicate"
        ? t("message_history.send.field.duplicate_email")
        : "";

  const parseBatch = (raw: string): string[] =>
    raw
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part !== "");

  const commit = () => {
    const candidates = parseBatch(entry);
    if (candidates.length === 0) {
      return;
    }

    const existing = new Set(normalizeRecipients(value).map((address) => address.toLowerCase()));
    const seen = new Set<string>();

    for (const candidate of candidates) {
      if (!isValidEmailAddress(candidate)) {
        setRefusal("invalid");
        inputRef.current?.focus();
        return;
      }
      const key = candidate.toLowerCase();
      if (existing.has(key) || seen.has(key)) {
        setRefusal("duplicate");
        inputRef.current?.focus();
        return;
      }
      seen.add(key);
    }

    onChange([...value, ...candidates]);
    setEntry("");
    setRefusal(null);
    // The field keeps the focus, so several addresses can be typed without reaching for the mouse.
    inputRef.current?.focus();
  };

  const removeAt = (index: number) => {
    onChange(value.filter((_, position) => position !== index));
    setRefusal(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      // A recipient field inside a form must not submit the form when the reader is adding an
      // address.
      event.preventDefault();
      commit();
      return;
    }
    if (event.key === "Backspace" && entry === "" && value.length > 0) {
      // Only when the input is empty: a Backspace that is editing text belongs to the text.
      event.preventDefault();
      removeAt(value.length - 1);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
        {label}
      </label>

      <div
        className={`flex flex-wrap items-center gap-1.5 rounded-lg border bg-transparent px-2 py-1.5 shadow-theme-xs focus-within:ring-3 dark:bg-gray-900 ${
          error || refusal
            ? "border-error-500 focus-within:border-error-300 focus-within:ring-error-500/20"
            : "border-gray-300 focus-within:border-brand-300 focus-within:ring-brand-500/20 dark:border-gray-700"
        } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
      >
        <ul id={chipsId} className="flex flex-wrap items-center gap-1.5">
          {value.map((address, index) => (
            <li key={`${address}-${index}`}>
              <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 py-1 pe-1 ps-2 text-xs text-gray-700 dark:bg-white/[0.06] dark:text-gray-200">
                <span className="max-w-[16rem] truncate" title={address}>
                  {address}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeAt(index)}
                  aria-label={t("message_history.send.recipient.remove", { address })}
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 disabled:cursor-not-allowed dark:text-gray-400 dark:hover:bg-white/[0.1] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>

        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="email"
          autoComplete="off"
          value={entry}
          disabled={disabled}
          onChange={(event) => {
            setEntry(event.target.value);
            setRefusal(null);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            // Losing the field must not silently drop a complete batch: commit when every entry is
            // an address, and leave a malformed one visible in the field with its message.
            const candidates = parseBatch(entry);
            if (
              candidates.length > 0 &&
              candidates.every((candidate) => isValidEmailAddress(candidate))
            ) {
              commit();
            }
          }}
          placeholder={value.length === 0 ? placeholder : undefined}
          aria-invalid={error || refusal ? true : undefined}
          aria-describedby={describedBy}
          className="h-7 min-w-[10rem] flex-1 bg-transparent px-1 text-sm text-gray-900 outline-hidden placeholder:text-gray-400 disabled:cursor-not-allowed dark:text-white"
        />

        <button
          type="button"
          disabled={disabled}
          onClick={commit}
          className="rounded-md px-2 py-1 text-xs font-medium text-brand-600 transition hover:bg-brand-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
        >
          {t("message_history.send.recipient.add")}
        </button>
      </div>

      {hint && (
        <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
          {hint}
        </p>
      )}

      {message && (
        <p id={errorId} role="alert" className="text-xs text-error-500 dark:text-error-400">
          {message}
        </p>
      )}
    </div>
  );
};

export default EmailRecipientInput;
