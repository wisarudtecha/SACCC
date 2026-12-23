// src/cms/components/message-history/send/SendEmailRecipients.tsx
//
// To / CC / BCC as READ-ONLY recipient lists for the Send Email panel's Preview and Message
// Template paths.
//
// On those paths recipient addresses are managed in Case Escalation Management only, so nothing may
// add, edit or remove one here. This renders plain badges inline with the field label - no input, no
// Add control and no remove buttons - and keeps the same field labels and validation messages the
// screen already used so a missing or malformed configured address is still reported before sending.
// Manual compose renders the editable `EmailRecipientInput` instead.
//
// Default collapsed: To is kept to one line; all CC, all BCC and the management note live behind one
// Expand/Collapse control. A validation error in a hidden row opens the disclosure so the message is
// never hidden.
import React, { useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import Badge from "@/core/components/ui/badge/Badge";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { SendEmailDraftErrors } from "./sendEmailModel";

export interface SendEmailRecipientsProps {
  to: string[];
  cc: string[];
  bcc: string[];
  errors: SendEmailDraftErrors;
}

type RecipientField = "to" | "cc" | "bcc";

const FIELD_LABEL_KEYS: Record<RecipientField, string> = {
  to: "message_history.send.field.to.label",
  cc: "message_history.send.field.cc.label",
  bcc: "message_history.send.field.bcc.label"
};

const RecipientFieldRow: React.FC<{
  field: RecipientField;
  values: string[];
  error?: SendEmailDraftErrors["to"];
  /** Keep every badge on one clipped line (used for To while collapsed). */
  singleLine?: boolean;
  /** Inline control rendered right after the badges (the disclosure arrow on the To row). */
  trailing?: React.ReactNode;
}> = ({ field, values, error, singleLine = false, trailing }) => {
  const { t } = useTranslation();
  const labelId = useId();
  const errorId = useId();
  const message = error === "required"
    ? t("message_history.send.field.required")
    : error === "invalid"
      ? t("message_history.send.field.invalid_email")
      : "";

  return (
    <div data-testid={`recipient-${field}-row`} className="flex flex-col gap-1">
      <div className="flex items-start gap-2 text-sm">
        <span
          id={labelId}
          className="shrink-0 whitespace-nowrap font-medium text-gray-700 dark:text-gray-200"
        >
          {t(FIELD_LABEL_KEYS[field])}
        </span>

        <div
          role="group"
          aria-labelledby={labelId}
          aria-describedby={message ? errorId : undefined}
          className="min-w-0 flex-1"
        >
          {values.length === 0 ? (
            <div className="flex items-center gap-1">
              <span aria-hidden="true" className="text-sm text-gray-400 dark:text-gray-500">
                —
              </span>
              {trailing && <span className="shrink-0">{trailing}</span>}
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-1">
              <ul
                data-testid={`recipient-${field}-list`}
                className={`min-w-0 flex items-center gap-1.5 ${
                  singleLine ? "flex-nowrap overflow-hidden" : "flex-wrap"
                }`}
              >
                {values.map((address, index) => (
                  <li key={`${address}-${index}`} className={singleLine ? "shrink-0" : "min-w-0"}>
                    <Badge
                      variant="light"
                      color="secondary"
                      size="xs"
                      className="max-w-full"
                    >
                      <span className="max-w-[16rem] truncate" title={address}>
                        {address}
                      </span>
                    </Badge>
                  </li>
                ))}
              </ul>
              {trailing && <span className="shrink-0">{trailing}</span>}
            </div>
          )}
        </div>
      </div>

      {message && (
        <p id={errorId} role="alert" className="text-xs text-error-500 dark:text-error-400">
          {message}
        </p>
      )}
    </div>
  );
};

const SendEmailRecipients: React.FC<SendEmailRecipientsProps> = ({ to, cc, bcc, errors }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  // A malformed CC/BCC must be named even while the extra rows are collapsed.
  const hasHiddenError = Boolean(errors.cc || errors.bcc);
  const isOpen = expanded || hasHiddenError;

  // Icon-only disclosure, placed right after the last address on the To row - the same arrow
  // control and placement as the Message Detail info block.
  const disclosureToggle = (
    <button
      type="button"
      data-testid="send-email-recipients-toggle"
      aria-expanded={isOpen}
      aria-controls={detailsId}
      aria-label={t(
        isOpen
          ? "message_history.send.field.recipients_collapse"
          : "message_history.send.field.recipients_expand"
      )}
      onClick={() => setExpanded(!isOpen)}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
    >
      {isOpen ? (
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
      <RecipientFieldRow
        field="to"
        values={to}
        error={errors.to}
        singleLine={!isOpen}
        trailing={disclosureToggle}
      />

      <div
        id={detailsId}
        data-testid="recipient-extra"
        hidden={!isOpen}
        className={isOpen ? "flex flex-col gap-2" : "hidden"}
      >
        <RecipientFieldRow field="cc" values={cc} error={errors.cc} />
        <RecipientFieldRow field="bcc" values={bcc} error={errors.bcc} />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("message_history.send.field.recipients_managed_hint")}
        </p>
      </div>
    </div>
  );
};

export default SendEmailRecipients;
