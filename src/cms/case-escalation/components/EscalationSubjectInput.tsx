// src/cms/case-escalation/components/EscalationSubjectInput.tsx
/**
 * One Level's Email Subject field, with the shared Placeholder Selector beside it.
 *
 * The caret contract (the reason this is a component and not an `<Input>` with a
 * button next to it): the selector reports a token and THIS component decides where
 * it goes - at the current cursor position, or over the current selection - keeping
 * the text on both sides, then restoring focus with the caret after the inserted
 * token. Appending every placeholder to the end of the field is explicitly not
 * acceptable.
 *
 * Controlled by the caller: `value` in, `onChange` out. There is no subject state
 * here and no persistence, which is what makes each Level's subject independent by
 * construction - the caller keeps one value per Level, so one subject can never
 * leak into another.
 *
 * The placeholder DEFINITIONS are shared: `source` is the single
 * `useEmailPlaceholders()` read, passed down. This component never fetches, so ten
 * Levels still cost one request.
 *
 * The placeholder syntax is never shown or rewritten: the token is inserted exactly
 * as the backend defines it, and any token the admin typed is preserved.
 */
import React, { useEffect, useRef, useState } from "react";
import Input from "@/core/components/form/input/InputField";
import PlaceholderSelector from "@/core/components/email-placeholder/PlaceholderSelector";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import { insertPlaceholderToken } from "@/core/utils/emailPlaceholderInsertion";

export interface EscalationSubjectInputProps {
  id: string;
  /** Accessible label, e.g. "Level 2 — Email Subject". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The shared placeholder collection - the same object for every Level. */
  source: EmailPlaceholderSource;
  disabled?: boolean;
  hasError?: boolean;
}

interface CaretPosition {
  start: number;
  end: number;
}

const EscalationSubjectInput: React.FC<EscalationSubjectInputProps> = ({
  id,
  label,
  value,
  onChange,
  source,
  disabled = false,
  hasError = false
}) => {
  const { t } = useTranslation();

  const inputRef = useRef<HTMLInputElement>(null);
  // `null` = the field has never held a caret, so the token is appended.
  const caretRef = useRef<CaretPosition | null>(null);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);

  const hintId = `${id}-hint`;

  const rememberCaret = () => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    caretRef.current = {
      start: input.selectionStart ?? input.value.length,
      end: input.selectionEnd ?? input.value.length
    };
  };

  const handleSelectPlaceholder = (token: string) => {
    const insertion = insertPlaceholderToken(
      value,
      token,
      caretRef.current?.start,
      caretRef.current?.end
    );

    // The next placeholder in this field continues from after the one just
    // inserted, even if the field only regains focus afterwards.
    caretRef.current = { start: insertion.caret, end: insertion.caret };
    setPendingCaret(insertion.caret);
    onChange(insertion.value);
  };

  // Apply the caret once the new value is in the DOM, and put focus back on the
  // field so the admin can keep typing where they left off.
  useEffect(() => {
    if (pendingCaret === null) {
      return;
    }
    const input = inputRef.current;
    if (input) {
      input.focus();
      input.setSelectionRange(pendingCaret, pendingCaret);
      // `focus()` fires this field's onFocus, which re-reads the caret from the DOM
      // (the browser's focus selection, not ours) - re-assert the intended position
      // so the next insertion starts where this one ended.
      caretRef.current = { start: pendingCaret, end: pendingCaret };
    }
    setPendingCaret(null);
  }, [pendingCaret, value]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
        {label}
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <Input
            ref={inputRef}
            id={id}
            value={value}
            disabled={disabled}
            error={hasError}
            placeholder={t("crud.case_escalation.field.subject.placeholder")}
            onChange={event => onChange(event.target.value)}
            // Every way the caret can move, so the insertion point is never stale.
            onKeyUp={rememberCaret}
            onClick={rememberCaret}
            onFocus={rememberCaret}
            aria-describedby={hintId}
            wrapperClassName="w-full"
          />
        </div>

        <PlaceholderSelector
          source={source}
          onSelect={handleSelectPlaceholder}
          disabled={disabled}
          fieldLabel={label}
        />
      </div>

      <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
        {t("crud.case_escalation.field.subject.hint")}
      </p>
    </div>
  );
};

export default EscalationSubjectInput;
