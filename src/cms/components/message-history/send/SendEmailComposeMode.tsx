// src/cms/components/message-history/send/SendEmailComposeMode.tsx
//
// Manual compose: a new email for the case, with an OPTIONAL template that prefills the body.
//
// THREE RULES FROM THE CONTRACT THAT THIS FILE ENFORCES
// ----------------------------------------------------
// 1. COMPOSE IS INDEPENDENT OF THE PREVIEW. It never mounts `useEscalationPreview`, so opening it
//    costs no preview request (§6).
// 2. A TEMPLATE PREFILLS THE BODY ONLY. Email Template Management does not own a subject, so the
//    subject the reader typed is never touched by a template selection, and the template id is never
//    sent (§6.2, §9).
// 3. REPLACING AN EDITED BODY IS A CHOICE, NOT A SIDE EFFECT. If the body already has content, the
//    replacement is offered inline (Replace / Keep) instead of happening silently.
//
// The body offers both input modes; what leaves the browser is always HTML (see SendEmailBodyEditor).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import {
  useGetMessageTemplateByIdQuery,
  useGetMessageTemplatesQuery
} from "@/core/store/api/messageTemplateApi";
import { toMessageTemplate, toMessageTemplateList } from "@/core/utils/messageTemplate";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";
import SendEmailBodyEditor, {
  resolveBodyHtml,
  type SendEmailBodyDraft
} from "./SendEmailBodyEditor";
import SendEmailConfirmation from "./SendEmailConfirmation";
import SendEmailFields from "./SendEmailFields";
import type { SendEmailDraft } from "./previewDraftState";
import { hasDraftErrors, validateSendEmailDraft, type SendEmailDraftErrors } from "./sendEmailModel";
import { useSendEmailSubmission } from "./useSendEmailSubmission";

export interface SendEmailComposeModeProps {
  caseId: string;
  source: EmailPlaceholderSource;
  onSent: () => void;
}

const EMPTY_DRAFT: SendEmailDraft = { to: [], cc: [], bcc: [], subject: "", body: "" };
const EMPTY_BODY: SendEmailBodyDraft = { mode: "html", html: "", text: "" };

/** How many templates the picker offers. The list API is paginated and has no "all" contract. */
const TEMPLATE_PAGE_SIZE = 50;

const SendEmailComposeMode: React.FC<SendEmailComposeModeProps> = ({ caseId, source, onSent }) => {
  const { t } = useTranslation();
  const submission = useSendEmailSubmission(caseId);
  const labels = useEscalationPlaceholderLabels(source);
  const removeLabel = useMemo(
    () => (label: string) => t("message_history.send.field.placeholder_remove", { label }),
    [t]
  );

  const [draft, setDraft] = useState<SendEmailDraft>(EMPTY_DRAFT);
  const [body, setBody] = useState<SendEmailBodyDraft>(EMPTY_BODY);
  const [errors, setErrors] = useState<SendEmailDraftErrors>({});
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);

  const templatesQuery = useGetMessageTemplatesQuery({
    type: "email",
    start: 0,
    length: TEMPLATE_PAGE_SIZE
  });
  const templates = useMemo(
    () => toMessageTemplateList(templatesQuery.currentData?.data).filter((template) => template.active),
    [templatesQuery.currentData]
  );

  // The selected template's LATEST body: a list row may predate an edit made in Email Template
  // Management, so the body is read by id.
  const detailQuery = useGetMessageTemplateByIdQuery(templateId ?? "", { skip: !templateId });
  const templateBody = useMemo(() => {
    if (!templateId || detailQuery.currentData === undefined) {
      return "";
    }
    return toMessageTemplate(detailQuery.currentData.data, templateId)?.body ?? "";
  }, [detailQuery.currentData, templateId]);

  // Applied once per chosen template, so a re-render cannot overwrite what the reader typed after
  // the prefill.
  const appliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!templateId || appliedRef.current === templateId) {
      return;
    }
    const bodyText = templateBody || templates.find((template) => template.id === templateId)?.body || "";
    if (bodyText === "") {
      // The detail read has not answered yet; applying an empty body would wipe the field.
      return;
    }
    appliedRef.current = templateId;
    setBody({ mode: "html", html: bodyText, text: "" });
    setDraft((previous) => ({ ...previous, body: bodyText }));
  }, [templateBody, templateId, templates]);

  const patchDraft = (patch: Partial<SendEmailDraft>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
  };

  const chooseTemplate = (nextId: string | null) => {
    if (nextId === null) {
      // Clearing the selection keeps the body: it is the reader's text now.
      setTemplateId(null);
      appliedRef.current = null;
      return;
    }
    if (body.html.trim() !== "" || body.text.trim() !== "") {
      setPendingTemplateId(nextId);
      return;
    }
    appliedRef.current = null;
    setTemplateId(nextId);
  };

  const applyPendingTemplate = () => {
    if (!pendingTemplateId) {
      return;
    }
    appliedRef.current = null;
    setTemplateId(pendingTemplateId);
    setPendingTemplateId(null);
  };

  const requestSend = () => {
    const nextErrors = validateSendEmailDraft(draft, { bodyIsHtml: body.mode === "html" });
    setErrors(nextErrors);
    if (hasDraftErrors(nextErrors)) {
      return;
    }
    submission.requestSend(draft, {
      onSuccess: () => {
        // Only after the backend confirmed: until then the reader's words stay on screen.
        setDraft(EMPTY_DRAFT);
        setBody(EMPTY_BODY);
        setErrors({});
        setTemplateId(null);
        appliedRef.current = null;
        onSent();
      }
    });
  };

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="send-email-template" className="text-sm font-medium text-gray-700 dark:text-gray-200">
          {t("message_history.send.template.label")}
        </label>
        <select
          id="send-email-template"
          data-testid="template-select"
          value={templateId ?? ""}
          disabled={submission.isSending}
          onChange={(event) => chooseTemplate(event.target.value === "" ? null : event.target.value)}
          className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-900 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
        >
          <option value="">{t("message_history.send.template.none")}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {templatesQuery.isError
            ? t("message_history.send.template.error")
            : t("message_history.send.template.hint")}
        </p>
      </div>

      {pendingTemplateId && (
        <div
          role="alertdialog"
          aria-labelledby="send-email-template-replace-title"
          className="rounded-lg border border-warning-200 bg-warning-25 p-3 dark:border-warning-500/30 dark:bg-warning-500/[0.06]"
        >
          <p id="send-email-template-replace-title" className="text-xs text-gray-800 dark:text-gray-100">
            {t("message_history.send.template.replace_body")}
          </p>
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingTemplateId(null)}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-200 dark:ring-gray-700"
            >
              {t("message_history.send.template.replace_keep")}
            </button>
            <button
              type="button"
              onClick={applyPendingTemplate}
              className="rounded-lg bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30"
            >
              {t("message_history.send.template.replace_confirm")}
            </button>
          </div>
        </div>
      )}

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

      {submission.pendingDraft ? (
        <SendEmailConfirmation
          caseId={caseId}
          draft={submission.pendingDraft}
          mode="compose"
          isSending={submission.isSending}
          onCancel={submission.cancel}
          onConfirm={() => void submission.confirm()}
        />
      ) : (
        <>
          <SendEmailFields
            idPrefix="send-email"
            draft={draft}
            errors={errors}
            onPatch={patchDraft}
            source={source}
            disabled={submission.isSending}
            bodySlot={
              <SendEmailBodyEditor
                id="send-email-body"
                fieldLabel={t("message_history.send.field.body.label")}
                value={body}
                onChange={(next) => {
                  setBody(next);
                  patchDraft({ body: resolveBodyHtml(next) });
                }}
                source={source}
                labels={labels}
                removeLabel={removeLabel}
                hasError={errors.body === "required"}
                disabled={submission.isSending}
              />
            }
          />

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={requestSend}
              disabled={submission.isSending}
              className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t("message_history.send.action.send")}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default SendEmailComposeMode;
