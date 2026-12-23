// src/cms/components/message-history/send/SendEmailSubjectInput.tsx
//
// The subject field: one line, with placeholder tokens shown as badges and inserted at the caret.
//
// It is a thin composition on purpose. `PlaceholderChipInput` already solves "a one-line field whose
// `{{token}}` renders as a label while the stored value keeps the literal token". The Insert data
// picker is deliberately not mounted here (it belongs to the Management screens); tokens that arrive
// in a backend-prepared preview still render as badges.
//
// The subject is NOT tied to a template: Email Template Management owns bodies only, so a template
// selection must never write here (§6.3).
import React, { useMemo } from "react";
import PlaceholderChipInput from "@/core/components/rich-text/PlaceholderChipInput";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";

export interface SendEmailSubjectInputProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
  source: EmailPlaceholderSource;
  /**
   * `{{key}}` -> what the badge shows. The send screen passes the placeholder's VALUE where the case
   * makes it known, so the reader checks the subject they will actually send; the label is only the
   * fallback (see `placeholderDisplay.ts`).
   */
  displayLabels?: Record<string, string>;
  disabled?: boolean;
  hasError?: boolean;
}

const SendEmailSubjectInput: React.FC<SendEmailSubjectInputProps> = ({
  id,
  value,
  onChange,
  source,
  displayLabels,
  disabled = false,
  hasError = false
}) => {
  const { t } = useTranslation();

  // The SAME `{{key}}` -> label map the escalation subjects use (memoised there on the
  // placeholders and the language), so a badge reads the same on both surfaces.
  const fallbackLabels = useEscalationPlaceholderLabels(source);
  const labels = displayLabels ?? fallbackLabels;
  const removeLabel = useMemo(
    () => (label: string) => t("message_history.send.field.placeholder_remove", { label }),
    [t]
  );

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
        {t("message_history.send.field.subject.label")}
      </label>

      <PlaceholderChipInput
        id={id}
        ariaLabel={t("message_history.send.field.subject.label")}
        value={value}
        onChange={onChange}
        labels={labels}
        removeLabel={removeLabel}
        disabled={disabled}
        hasError={hasError}
        // Top-aligned and wrapping: a long subject has to read like the email it belongs to.
        alignTop
        placeholder={t("message_history.send.field.subject.placeholder")}
      />

      {hasError && (
        <p role="alert" className="text-xs text-error-500 dark:text-error-400">
          {t("message_history.send.field.required")}
        </p>
      )}
    </div>
  );
};

export default SendEmailSubjectInput;
