// src/cms/components/message-history/send/SendEmailRecipients.tsx
//
// To / CC / BCC as READ-ONLY recipient lists for the Send Email panel's Preview and Message
// Template paths.
//
// On those paths recipient addresses are managed in Case Escalation Management only, so nothing may
// add, edit or remove one here. This renders plain chips - no input, no Add control and no remove
// buttons - and keeps the same field labels and validation messages the screen already used so a
// missing or malformed configured address is still reported before sending. Manual compose renders
// the editable `EmailRecipientInput` instead.
import React, { useId } from "react";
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

const RecipientRow: React.FC<{
  field: RecipientField;
  values: string[];
  errors: SendEmailDraftErrors;
}> = ({ field, values, errors }) => {
  const { t } = useTranslation();
  const labelId = useId();
  const errorId = useId();
  const error = errors[field];
  const message = error === "required"
    ? t("message_history.send.field.required")
    : error === "invalid"
      ? t("message_history.send.field.invalid_email")
      : "";

  return (
    <div className="flex flex-col gap-1">
      <span
        id={labelId}
        className="text-sm font-medium text-gray-700 dark:text-gray-200"
      >
        {t(FIELD_LABEL_KEYS[field])}
      </span>

      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={message ? errorId : undefined}
        className={`flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border bg-gray-50 px-2 py-1.5 dark:bg-white/[0.03] ${
          message
            ? "border-error-500 dark:border-error-500"
            : "border-gray-200 dark:border-gray-700"
        }`}
      >
        {values.length === 0 ? (
          <span aria-hidden="true" className="text-sm text-gray-400 dark:text-gray-500">
            —
          </span>
        ) : (
          <ul className="flex flex-wrap items-center gap-1.5">
            {values.map((address, index) => (
              <li key={`${address}-${index}`}>
                <span
                  title={address}
                  className="inline-flex max-w-full items-center rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-700 dark:bg-white/[0.06] dark:text-gray-200"
                >
                  <span className="max-w-[16rem] truncate">{address}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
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

  return (
    <div className="flex flex-col gap-3">
      <RecipientRow field="to" values={to} errors={errors} />
      <RecipientRow field="cc" values={cc} errors={errors} />
      <RecipientRow field="bcc" values={bcc} errors={errors} />
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t("message_history.send.field.recipients_managed_hint")}
      </p>
    </div>
  );
};

export default SendEmailRecipients;
