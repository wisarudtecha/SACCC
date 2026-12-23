// src/cms/components/message-history/send/SendEmailPreviewMode.tsx
//
// Preview-based send: the backend-prepared email for the case's escalation configuration, with its
// subject and body editable and one send action - there is no way to send more than one together.
//
// THE PREVIEW ITEM LIST IS NOT RENDERED HERE
// ------------------------------------------
// The form opens directly on the first prepared email; the list of prepared emails above the fields
// was removed on purpose. The hook still keeps every draft separately so turning the list back on
// cannot leak an edit between items.
//
// WHY EACH DRAFT IS EDITED THROUGH THE SHARED FIELD SET
// ---------------------------------------------------
// The same `SendEmailFields` the manual composer uses: To/CC/BCC are displayed read-only (they are
// managed in Case Escalation Management only), while the subject with placeholder chips and the rich
// text body stay editable. A preview email is a real email the reader may correct before it goes out.
import React, { useMemo, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";
import SendEmailBodyEditor, { type SendEmailBodyDraft } from "./SendEmailBodyEditor";
import SendEmailConfirmation from "./SendEmailConfirmation";
import SendEmailFields from "./SendEmailFields";
import { canSendPreviewItem, isDraftDirty } from "./previewDraftState";
import { buildTokenDisplayMap } from "./placeholderDisplay";
import { useSendEmailPlaceholderValues } from "./useSendEmailPlaceholderValues";
import {
  hasDraftErrors,
  validateSendEmailDraft,
  type SendEmailDraftErrors,
  type SendEmailNotify
} from "./sendEmailModel";
import { useEscalationPreview } from "./useEscalationPreview";
import { useSendEmailSubmission } from "./useSendEmailSubmission";

export interface SendEmailPreviewModeProps {
  caseId: string;
  source: EmailPlaceholderSource;
  onSent: () => void;
  notify?: SendEmailNotify;
}

const SendEmailPreviewMode: React.FC<SendEmailPreviewModeProps> = ({ caseId, source, onSent, notify }) => {
  const { t } = useTranslation();
  const preview = useEscalationPreview(caseId);
  const submission = useSendEmailSubmission(caseId);
  const labels = useEscalationPlaceholderLabels(source);
  // Badges show the VALUE this case makes known (the case id), and the label only where the value is
  // not available to the frontend - never the `{{key}}` wire format.
  const caseValues = useSendEmailPlaceholderValues(caseId);
  const displayLabels = useMemo(
    () => buildTokenDisplayMap(labels, source.placeholders, caseId, caseValues),
    [caseId, caseValues, labels, source.placeholders]
  );
  const removeLabel = useMemo(
    () => (label: string) => t("message_history.send.field.placeholder_remove", { label }),
    [t]
  );

  const [errors, setErrors] = useState<SendEmailDraftErrors>({});

  const selected = preview.selectedItem;
  const selectedDraft = preview.selectedDraft;
  const selectedStatus = selected ? preview.statuses[selected.clientId] : undefined;

  // The editor's value is DERIVED from the selected draft, never a second copy of it: a local mirror
  // is exactly how one item's text ends up under another item's heading.
  const bodyValue: SendEmailBodyDraft = {
    mode: "html",
    html: selectedDraft?.body ?? "",
    text: ""
  };

  const patchDraft = (patch: Parameters<typeof preview.patchDraft>[1]) => {
    if (!selected) {
      return;
    }
    preview.patchDraft(selected.clientId, patch);
  };

  const requestSend = () => {
    if (!selected || !selectedDraft) {
      return;
    }
    const nextErrors = validateSendEmailDraft(selectedDraft, { bodyIsHtml: true });
    setErrors(nextErrors);
    if (hasDraftErrors(nextErrors)) {
      return;
    }
    const clientId = selected.clientId;
    submission.requestSend(selectedDraft, {
      onStart: () => preview.markStatus(clientId, "sending"),
      onSuccess: () => {
        preview.markStatus(clientId, "sent");
        onSent();
        notify?.("success", t("message_history.send.result.success"));
      },
      onFailure: (message) => {
        preview.markStatus(clientId, "failed");
        notify?.("error", message || t("message_history.send.result.failure"));
      }
    });
  };

  if (preview.state === "loading") {
    return (
      <p role="status" className="p-4 text-sm text-gray-500 dark:text-gray-400">
        {t("message_history.send.preview.loading")}
      </p>
    );
  }

  if (preview.state === "error") {
    return (
      <div className="flex flex-col items-start gap-2 p-4 text-sm text-error-600 dark:text-error-400">
        <p role="alert">{preview.errorMessage || t("message_history.send.preview.error")}</p>
        <button
          type="button"
          onClick={preview.retry}
          className="rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:ring-gray-700 dark:hover:bg-white/[0.05]"
        >
          {t("message_history.send.preview.retry")}
        </button>
      </div>
    );
  }

  if (preview.state === "empty") {
    return (
      <p className="p-4 text-sm text-gray-500 dark:text-gray-400">
        {t("message_history.send.preview.empty")}
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {submission.result && (
        <p
          role="status"
          aria-live="polite"
          className={`text-xs ${
            submission.result.ok
              ? "text-success-600 dark:text-success-400"
              : "text-error-600 dark:text-error-400"
          }`}
        >
          {submission.result.message
            || (submission.result.ok
              ? t("message_history.send.result.success")
              : t("message_history.send.result.failure"))}
        </p>
      )}

      {submission.pendingDraft && selected && (
        <SendEmailConfirmation
          caseId={caseId}
          draft={submission.pendingDraft}
          mode="preview"
          displayLabels={displayLabels}
          isSending={submission.isSending}
          onCancel={submission.cancel}
          onConfirm={() => void submission.confirm()}
        />
      )}

      {selected && selectedDraft && !submission.pendingDraft && (
        <div className="flex min-h-0 flex-col gap-3">
          <SendEmailFields
            idPrefix={`preview-${selected.index}`}
            draft={selectedDraft}
            errors={errors}
            onPatch={patchDraft}
            source={source}
            disabled={selectedStatus === "sent" || submission.isSending}
            recipientsReadOnly
            bodySlot={
              <SendEmailBodyEditor
                id={`preview-body-${selected.index}`}
                fieldLabel={t("message_history.send.field.body.label")}
                value={bodyValue}
                onChange={(next) => patchDraft({ body: next.html })}
                labels={displayLabels}
                removeLabel={removeLabel}
                allowPlainText={false}
                hasError={errors.body === "required"}
                disabled={selectedStatus === "sent" || submission.isSending}
              />
            }
          />

          {/* The send action sits at the BOTTOM of the form, the same place it sits in manual
              compose: the reader fills the email in, then sends it. It is still one email - there is
              no control anywhere that sends more than the open item. Discard sits on the left of the
              same row, warning-toned because it throws the reader's edits away. */}
          <div className="flex items-center gap-2">
            {isDraftDirty(selectedDraft, selected) && (
              <button
                type="button"
                onClick={() => {
                  preview.resetDraft(selected.clientId);
                  setErrors({});
                }}
                disabled={submission.isSending || selectedStatus === "sent"}
                className="rounded-lg border border-warning-300 bg-warning-50 px-3 py-1.5 text-xs font-semibold text-warning-700 transition hover:bg-warning-100 focus:outline-hidden focus:ring-3 focus:ring-warning-500/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-300 dark:hover:bg-warning-500/25"
              >
                {t("message_history.send.preview.discard")}
              </button>
            )}
            <button
              type="button"
              onClick={requestSend}
              disabled={submission.isSending || !canSendPreviewItem(selectedStatus)}
              className="ml-auto rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t("message_history.send.action.send")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SendEmailPreviewMode;
