// src/cms/case-escalation/components/EscalationSubjectInput.tsx
/**
 * One Level's Email Subject field, with the shared Placeholder Selector beside it.
 *
 * WHAT THE ADMIN SEES vs WHAT IS STORED. The subject is a plain string that may contain
 * `{{key}}` tokens (that is the contract the API examples use). Showing those tokens as
 * raw braces is exactly what the Email Template screen does not do, so this field uses
 * the same badge mechanism (`PlaceholderChipInput`, built on the shared token-chip
 * decoration): an inserted field reads as its translated label and can be deleted with
 * its own ×, while the STORED value keeps the literal `{{key}}` - the badge is a
 * decoration, not a conversion, so `getText()` still returns the token.
 *
 * Insertion is at the CARET (or over the selection), never appended to the end: the
 * selector reports a token and this component hands it to the field's own inserter.
 *
 * One value per Level: the caller keeps one value per Level, so one subject can never
 * leak into another. The placeholder DEFINITIONS are shared - `source` is the single
 * `useEmailPlaceholders()` read, passed down, so ten Levels cost one request.
 */
import React, { useRef } from "react";
import PlaceholderSelector from "@/core/components/email-placeholder/PlaceholderSelector";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import PlaceholderChipInput, {
  type PlaceholderChipInputHandle
} from "@/core/components/rich-text/PlaceholderChipInput";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";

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
  const fieldRef = useRef<PlaceholderChipInputHandle>(null);

  // Memoised `{{key}}` -> label; the badge decoration refreshes whenever it changes.
  const labels = useEscalationPlaceholderLabels(source);

  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
        {label}
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PlaceholderChipInput
            ref={fieldRef}
            id={id}
            value={value}
            onChange={onChange}
            labels={labels}
            removeLabel={tokenLabel =>
              t("crud.case_escalation.field.subject.remove_token", { label: tokenLabel })
            }
            disabled={disabled}
            hasError={hasError}
            ariaLabel={label}
            ariaDescribedBy={hintId}
            placeholder={t("crud.case_escalation.field.subject.placeholder")}
          />
        </div>

        <PlaceholderSelector
          source={source}
          onSelect={token => fieldRef.current?.insert(token)}
          disabled={disabled}
          fieldLabel={label}
          // Lines the trigger up with the h-11 field beside it.
          triggerClassName="h-11"
        />
      </div>

      <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
        {t("crud.case_escalation.field.subject.hint")}
      </p>
    </div>
  );
};

export default EscalationSubjectInput;
