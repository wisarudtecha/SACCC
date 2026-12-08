// src/core/components/email-escalation/EscalationSubjectInput.tsx
//
// One level's Email Subject field, with a Placeholder Selector beside it.
//
// The caret contract: the selector reports a token, and THIS component decides
// where it goes — at the current cursor position (or over the current selection),
// preserving the text on both sides, and then restores focus with the caret after
// the inserted token. Appending every placeholder to the end of the field is
// explicitly not acceptable, so the caret is remembered from the real input.
//
// Controlled by the caller: `value` in, `onChange` out. No escalation state, no
// API call, no persistence — the subject is a local draft.
import React, { useEffect, useRef, useState } from "react";
import Input from "@/core/components/form/input/InputField";
import PlaceholderSelector from "@/core/components/email-placeholder/PlaceholderSelector";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import { insertPlaceholderToken } from "@/core/utils/emailPlaceholderInsertion";
import type { EscalationLevel } from "@/core/types/emailEscalation";

export interface EscalationSubjectInputProps {
  level: EscalationLevel;
  /** Current subject text. */
  value: string;
  /** Receives the whole next value (insertion already applied). */
  onChange: (value: string) => void;
  /** The shared placeholder collection — the same object for every level. */
  source: EmailPlaceholderSource;
}

interface CaretPosition {
  start: number;
  end: number;
}

const EscalationSubjectInput: React.FC<EscalationSubjectInputProps> = ({
  level,
  value,
  onChange,
  source
}) => {
  const { t } = useTranslation();

  const inputRef = useRef<HTMLInputElement>(null);
  // `null` = the field has never held a caret, so the token is appended.
  const caretRef = useRef<CaretPosition | null>(null);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);

  const fieldId = `escalation-level-${level}-subject`;
  const hintId = `${fieldId}-hint`;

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
  // field so the user can keep typing where they left off.
  useEffect(() => {
    if (pendingCaret === null) {
      return;
    }
    const input = inputRef.current;
    if (input) {
      input.focus();
      input.setSelectionRange(pendingCaret, pendingCaret);
      // `focus()` fires this field's onFocus, which re-reads the caret from the
      // DOM (the browser's focus selection, not ours) — re-assert the intended
      // position so the next insertion starts where this one ended.
      caretRef.current = { start: pendingCaret, end: pendingCaret };
    }
    setPendingCaret(null);
  }, [pendingCaret, value]);

  const levelLabel = t("crud.email_escalation.level", { level });

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={fieldId}
        className="text-sm font-medium text-gray-700 dark:text-gray-200"
      >
        {t("crud.email_escalation.field.subject.label")}
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <Input
            ref={inputRef}
            id={fieldId}
            value={value}
            placeholder={t("crud.email_escalation.field.subject.placeholder")}
            onChange={(event) => onChange(event.target.value)}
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
          fieldLabel={`${levelLabel} — ${t("crud.email_escalation.field.subject.label")}`}
        />
      </div>

      <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
        {t("crud.email_escalation.field.subject.hint")}
      </p>
    </div>
  );
};

export default EscalationSubjectInput;
