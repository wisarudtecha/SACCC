// src/cms/components/message-history/send/SendEmailConfirmation.tsx
//
// The step between "send" and sending. A send leaves the building — it cannot be recalled, corrected
// or deleted by this product — so the reader sees what is about to go out and to whom, and only then
// confirms.
//
// It is rendered INSIDE the send panel rather than as a third dialog: the panel already lives in a
// dialog (the case message history) or over one (the case screen), and another modal layer would be a
// focus trap inside a focus trap. The buttons stay in the same tab order the reader is already in.
//
// What it shows, and nothing more: the case, the mode, the subject, the primary recipients and how
// many addresses in total. No message id, no template id, no internal status — a person confirming a
// send does not need the wire format.
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { resolveTokenTextForDisplay } from "./placeholderDisplay";
import type { SendEmailDraft } from "./previewDraftState";

export interface SendEmailConfirmationProps {
  caseId: string;
  draft: SendEmailDraft;
  mode: "preview" | "compose";
  /**
   * `{{key}}` -> badge text for this case. The subject is shown as the reader will send it, so a data
   * field shows its value here too - a confirmation that says "Case number" confirms nothing.
   */
  displayLabels?: Record<string, string>;
  isSending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const SendEmailConfirmation: React.FC<SendEmailConfirmationProps> = ({
  caseId,
  draft,
  mode,
  displayLabels = {},
  isSending,
  onCancel,
  onConfirm
}) => {
  const { t } = useTranslation();

  const recipientCount = draft.to.length + draft.cc.length + draft.bcc.length;
  const primaryRecipients = draft.to.join(", ");
  const subjectForDisplay = resolveTokenTextForDisplay(draft.subject, displayLabels, caseId);

  return (
    <section
      aria-labelledby="send-email-confirmation-title"
      className="rounded-lg border border-warning-200 bg-warning-25 p-4 dark:border-warning-500/30 dark:bg-warning-500/[0.06]"
    >
      <h3
        id="send-email-confirmation-title"
        className="text-sm font-semibold text-gray-900 dark:text-white"
      >
        {t("message_history.send.confirmation.title")}
      </h3>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
        {t("message_history.send.confirmation.body")}
      </p>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="font-medium text-gray-500 dark:text-gray-400">
          {t("message_history.send.confirmation.case")}
        </dt>
        <dd className="text-gray-900 dark:text-gray-100">{caseId}</dd>

        <dt className="font-medium text-gray-500 dark:text-gray-400">
          {t("message_history.send.confirmation.subject")}
        </dt>
        <dd className="break-words text-gray-900 dark:text-gray-100">{subjectForDisplay}</dd>

        <dt className="font-medium text-gray-500 dark:text-gray-400">
          {t("message_history.send.confirmation.recipients")}
        </dt>
        <dd className="break-words text-gray-900 dark:text-gray-100">{primaryRecipients}</dd>

        <dt className="font-medium text-gray-500 dark:text-gray-400">
          {t("message_history.send.confirmation.recipient_count")}
        </dt>
        <dd className="text-gray-900 dark:text-gray-100">{recipientCount}</dd>

        <dt className="font-medium text-gray-500 dark:text-gray-400">
          {t("message_history.send.confirmation.mode")}
        </dt>
        <dd className="text-gray-900 dark:text-gray-100">
          {t(
            mode === "preview"
              ? "message_history.send.mode.preview"
              : "message_history.send.mode.compose"
          )}
        </dd>
      </dl>

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSending}
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:ring-gray-700 dark:hover:bg-white/[0.05]"
        >
          {t("message_history.send.confirmation.cancel")}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isSending}
          className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSending
            ? t("message_history.send.state.sending")
            : t("message_history.send.confirmation.send")}
        </button>
      </div>
    </section>
  );
};

export default SendEmailConfirmation;
