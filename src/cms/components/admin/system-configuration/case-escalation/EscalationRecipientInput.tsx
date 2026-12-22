// src/cms/case-escalation/components/EscalationRecipientInput.tsx
/**
 * One recipient field (TO / CC / BCC) as a token field.
 *
 * Accepted addresses render as inline pills INSIDE the field box, beside a borderless
 * auto-wrapping textarea - the same idea as a token input, so the field itself shows
 * everything the admin has added instead of a separate list above it.
 *
 * The value is the string array `CaseEscalationRuleLevelInput` expects - this
 * component never joins addresses into a delimited string, because the wire format
 * for this feature is an array.
 *
 * Rules, and why each one is where it is:
 *   - The field accepts a BATCH: addresses separated by `;`, and every entry is
 *     trimmed (`"a@x.com ; b@y.com"` -> two addresses). Blank entries (a trailing
 *     `;`, `;;`) are ignored. A batch is accepted or refused as a whole, so an
 *     invalid entry cannot slip a partly-applied batch into the draft.
 *   - A NEW address is validated before it is accepted. An invalid one is refused
 *     with a message instead of being stored, so the draft never gains a bad entry
 *     from typing.
 *   - An address that is ALREADY in the draft is never removed silently. Entries
 *     loaded from the server are kept verbatim, including any the backend holds in
 *     a shape this input would not accept: the admin has to see what the record
 *     contains, and the validator reports them.
 *   - A duplicate inside the same field is refused (case-insensitively), the same
 *     rule the project already applies to address lists in
 *     `@/cms/utils/storeEmailList`.
 *   - Addresses are only ever added or removed here; the array is never reordered
 *     or rewritten, so a save cannot quietly change an address the admin did not
 *     touch.
 */
import React, { useId, useRef, useState } from "react";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import { isValidEmail } from "@/cms/utils/storeEmailList";

export interface EscalationRecipientInputProps {
  /** Element id base, so the label and hint are associated with the field. */
  id: string;
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  /** Marks the field when the validator has reported it. */
  hasError?: boolean;
  /** Explanatory line under the field (format hint, or the validator's message). */
  hint?: string;
  /**
   * Hides the visible label because a section header already names the field; the
   * textarea keeps the same accessible name through `aria-label`.
   */
  hideLabel?: boolean;
  /** Other recipient lists on the same level, for the cross-field duplicate check. */
  otherRecipients?: { label: string; values: string[] }[];
}

const EscalationRecipientInput: React.FC<EscalationRecipientInputProps> = ({
  id,
  label,
  value,
  onChange,
  disabled = false,
  hasError = false,
  hint,
  hideLabel = false,
  otherRecipients
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const hintId = useId();
  const errorId = useId();

  /**
   * Split the typed batch on `;` and trim every entry. Empty entries (a trailing
   * separator, `;;`) carry no address and are dropped rather than reported invalid.
   */
  const parseBatch = (raw: string): string[] =>
    raw
      .split(";")
      .map(entry => entry.trim())
      .filter(entry => entry !== "");

  const commit = () => {
    const candidates = parseBatch(draft);
    if (candidates.length === 0) {
      return;
    }

    // Validate the WHOLE batch before accepting any of it: a valid entry beside an
    // invalid one must not leave half the batch in the draft and half in the field.
    // The first offending entry decides the message, in the order it was typed.
    const existing = new Set(value.map(entry => entry.trim().toLowerCase()));
    const accepted = new Set<string>();

    for (const candidate of candidates) {
      if (!isValidEmail(candidate)) {
        setError(t("crud.case_escalation.recipient.invalid", { email: candidate }));
        return;
      }

      const key = candidate.toLowerCase();

      // Duplicate check within this field first (including a repeat inside the same
      // batch): an address may not repeat in this list. Then check the other recipient
      // fields on the same level, naming which list already holds the address.
      if (existing.has(key) || accepted.has(key)) {
        setError(t("crud.case_escalation.recipient.duplicate", { email: candidate }));
        return;
      }

      const duplicateIn = otherRecipients?.find(other =>
        other.values.some(entry => entry.trim().toLowerCase() === key)
      );
      if (duplicateIn) {
        setError(
          t("crud.case_escalation.recipient.duplicate_in", {
            email: candidate,
            field: duplicateIn.label
          })
        );
        return;
      }

      accepted.add(key);
    }

    setError(null);
    setDraft("");
    onChange([...value, ...candidates]);
    textareaRef.current?.focus();
  };

  const remove = (index: number) => {
    setError(null);
    onChange(value.filter((_, position) => position !== index));
  };

  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ") || undefined;

  const hasFieldError = hasError || Boolean(error);

  return (
    <div className="flex flex-col gap-1">
      {!hideLabel && (
        <label
          htmlFor={`${id}-input`}
          className="text-sm font-medium text-gray-700 dark:text-gray-200"
        >
          {label}
        </label>
      )}

      <div className="flex items-start gap-2">
        <div
          className={`flex min-h-11 min-w-0 flex-1 flex-wrap items-start gap-1.5 rounded-lg border bg-transparent px-3 py-2 text-sm shadow-theme-xs transition focus-within:ring-3 ${
            hasFieldError
              ? "border-error-500 focus-within:border-error-300 focus-within:ring-error-500/20 dark:border-error-500 dark:focus-within:border-error-800"
              : "border-gray-300 focus-within:border-brand-300 focus-within:ring-brand-500/20 dark:border-gray-700 dark:focus-within:border-brand-800"
          } ${
            disabled
              ? "cursor-not-allowed border-gray-300 bg-gray-100 opacity-40 dark:bg-gray-800 dark:border-gray-700"
              : ""
          }`}
        >
          {value.map((email, index) => {
            const invalid = !isValidEmail(email);
            return (
              <span
                key={`${email}-${index}`}
                className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                  invalid
                    ? "bg-error-50 text-error-700 ring-error-300 dark:bg-error-500/15 dark:text-error-300 dark:ring-error-700"
                    : "bg-gray-50 text-gray-700 ring-gray-200 dark:bg-white/[0.04] dark:text-gray-300 dark:ring-gray-700"
                }`}
              >
                <span className="max-w-56 truncate" title={email}>
                  {email}
                </span>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={disabled}
                  // The address is in the name: "Remove" repeated for every chip is
                  // useless to a screen-reader user moving through the list.
                  aria-label={t("crud.case_escalation.recipient.remove", { email })}
                  className="rounded p-0.5 text-gray-400 transition hover:bg-gray-200 hover:text-gray-700 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            );
          })}

          <textarea
            ref={textareaRef}
            id={`${id}-input`}
            rows={1}
            value={draft}
            disabled={disabled}
            placeholder={
              value.length === 0 ? t("crud.case_escalation.recipient.placeholder") : ""
            }
            aria-label={hideLabel ? label : undefined}
            aria-describedby={describedBy}
            onChange={event => {
              setDraft(event.target.value);
              if (error) {
                setError(null);
              }
            }}
            onKeyDown={event => {
              if (event.key !== "Enter") {
                return;
              }
              // Enter here commits the address. It must never bubble into a submit:
              // the surrounding form saves the whole configuration.
              event.preventDefault();
              event.stopPropagation();
              commit();
            }}
            className="min-h-6 min-w-[8rem] flex-1 resize-none border-0 bg-transparent p-0 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-hidden focus:ring-0 disabled:cursor-not-allowed dark:bg-transparent dark:text-white/90 dark:placeholder:text-white/30"
          />
        </div>

        <Button
          variant="outline"
          size="xs"
          // Same height as the field beside it, so the pair reads as one control row.
          className="h-11 px-4"
          disabled={disabled || draft.trim() === ""}
          onClick={commit}
          startIcon={<span aria-hidden="true">+</span>}
        >
          {t("crud.case_escalation.recipient.add")}
        </Button>
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-error-500">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
            {hint}
          </p>
        )
      )}
    </div>
  );
};

export default EscalationRecipientInput;
