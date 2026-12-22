// src/cms/components/message-history/send/SendEmailPreviewMode.tsx
//
// Preview-based send: the emails the backend prepared from the case's escalation configuration, one
// draft each (subject and body editable), one send action each, and no way to send them together.
//
// WHY THE LIST IS LABELLED "EMAIL 1..N" AND NOT "LEVEL 1..N"
// ---------------------------------------------------------
// The response excludes inactive levels and carries no level number (§3.1, confirmed by the
// backend), so the position in the array is not the level. The only honest label is the position.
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
import MessageBodyRenderer from "@/cms/components/message-history/MessageBodyRenderer";
import SendEmailBodyEditor, { type SendEmailBodyDraft } from "./SendEmailBodyEditor";
import SendEmailConfirmation from "./SendEmailConfirmation";
import SendEmailFields from "./SendEmailFields";
import { canSendPreviewItem, isDraftDirty, type PreviewSendStatus } from "./previewDraftState";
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

const STATUS_KEY: Record<PreviewSendStatus, string> = {
  ready: "message_history.send.state.ready",
  sending: "message_history.send.state.sending",
  sent: "message_history.send.state.sent",
  failed: "message_history.send.state.failed"
};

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

  const openSelected = (clientId: string) => {
    preview.select(clientId);
    // Errors belong to the item that produced them, so opening another item clears the refusal.
    setErrors({});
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
      <ul className="flex flex-col gap-1.5">
        {preview.items.map((item) => {
          const status = preview.statuses[item.clientId] ?? "ready";
          const isSelected = item.clientId === preview.selectedId;
          const draft = preview.drafts[item.clientId];
          return (
            <li
              key={item.clientId}
              className={`rounded-lg border p-2 transition ${
                isSelected
                  ? "border-brand-300 bg-brand-25 dark:border-brand-700 dark:bg-brand-500/[0.08]"
                  : "border-gray-200 dark:border-gray-800"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  data-preview-index={item.index}
                  onClick={() => openSelected(item.clientId)}
                  aria-current={isSelected ? "true" : undefined}
                  className="min-w-0 flex-1 text-left focus:outline-hidden focus:ring-3 focus:ring-brand-500/20"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {/* Position in the response, never a level: see the file header. */}
                      {t("message_history.send.preview.item_label", { index: String(item.index) })}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[0.65rem] font-medium ${
                        status === "sent"
                          ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                          : status === "failed"
                            ? "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300"
                            : "bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300"
                      }`}
                    >
                      {t(STATUS_KEY[status])}
                    </span>
                    <span className="text-[0.65rem] text-gray-500 dark:text-gray-400">
                      {t("message_history.send.preview.recipients", {
                        count: String(item.email.to.length)
                      })}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm font-medium text-gray-900 dark:text-white">
                    {draft?.subject || t("message_history.send.preview.no_subject")}
                  </span>
                  {draft && (
                    <span className="mt-1 block max-h-10 overflow-hidden text-xs text-gray-500 dark:text-gray-400">
                      <MessageBodyRenderer
                        body={draft.body}
                        ariaLabel={t("message_history.send.preview.body_label", {
                          index: String(item.index)
                        })}
                      />
                    </span>
                  )}
                </button>


              </div>
            </li>
          );
        })}
      </ul>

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
              <div className="flex flex-col gap-1">
                <SendEmailBodyEditor
                  id={`preview-body-${selected.index}`}
                  fieldLabel={t("message_history.send.field.body.label")}
                  value={bodyValue}
                  onChange={(next) => patchDraft({ body: next.html })}
                  source={source}
                  labels={displayLabels}
                  removeLabel={removeLabel}
                  allowPlainText={false}
                  hasError={errors.body === "required"}
                  disabled={selectedStatus === "sent" || submission.isSending}
                />
                {isDraftDirty(selectedDraft, selected) && (
                  <button
                    type="button"
                    onClick={() => {
                      preview.resetDraft(selected.clientId);
                      setErrors({});
                    }}
                    className="self-start rounded-lg px-2 py-1 text-xs font-medium text-gray-600 underline-offset-2 hover:underline focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300"
                  >
                    {t("message_history.send.preview.discard")}
                  </button>
                )}
              </div>
            }
          />

          {/* The send action sits at the BOTTOM of the form, the same place it sits in manual
              compose: the reader fills the email in, then sends it. It is still one email - there is
              no control anywhere that sends more than the open item. */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={requestSend}
              disabled={submission.isSending || !canSendPreviewItem(selectedStatus)}
              className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60"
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
