// src/cms/case-escalation/components/EscalationRecipientInput.tsx
/**
 * One recipient field (TO / CC / BCC) as a tag input.
 *
 * The value is the string array `CaseEscalationRuleLevelInput` expects - this
 * component never joins addresses into a delimited string, because the wire format
 * for this feature is an array.
 *
 * Rules, and why each one is where it is:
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
import Input from "@/core/components/form/input/InputField";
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
}

const EscalationRecipientInput: React.FC<EscalationRecipientInputProps> = ({
  id,
  label,
  value,
  onChange,
  disabled = false,
  hasError = false,
  hint
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hintId = useId();
  const errorId = useId();

  const commit = () => {
    const candidate = draft.trim();
    if (!candidate) {
      return;
    }

    if (!isValidEmail(candidate)) {
      setError(t("crud.case_escalation.recipient.invalid", { email: candidate }));
      return;
    }

    // Duplicate check within this field only: the same address may legitimately
    // appear in TO and in CC, but not twice in one list.
    if (value.some(entry => entry.toLowerCase() === candidate.toLowerCase())) {
      setError(t("crud.case_escalation.recipient.duplicate", { email: candidate }));
      return;
    }

    setError(null);
    setDraft("");
    onChange([...value, candidate]);
    inputRef.current?.focus();
  };

  const remove = (index: number) => {
    setError(null);
    onChange(value.filter((_, position) => position !== index));
  };

  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={`${id}-input`}
        className="text-sm font-medium text-gray-700 dark:text-gray-200"
      >
        {label}
      </label>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {value.map((email, index) => {
            const invalid = !isValidEmail(email);
            return (
              <li key={`${email}-${index}`}>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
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
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Input
            ref={inputRef}
            id={`${id}-input`}
            type="email"
            value={draft}
            disabled={disabled}
            error={hasError || Boolean(error)}
            placeholder={t("crud.case_escalation.recipient.placeholder")}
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
          />
        </div>
        <Button
          variant="outline"
          size="xs"
          // Same height as the input beside it, so the pair reads as one control row.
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
