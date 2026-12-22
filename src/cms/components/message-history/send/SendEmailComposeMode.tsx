// src/cms/components/message-history/send/SendEmailComposeMode.tsx
//
// Manual compose: a new email for the case, with an OPTIONAL template that prefills the body.
//
// THREE RULES FROM THE CONTRACT THAT THIS FILE ENFORCES
// ----------------------------------------------------
// 1. RECIPIENTS DEPEND ON THE SOURCE. Manual compose (no Message Template) lets the sender enter
//    To / CC / BCC themselves, including a `;` batch. Once a Message Template is selected the email
//    follows Case Escalation Management only, so recipients are shown read-only from what that
//    management prepared for this case (the first active level's email).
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
import {
  readMessageTemplateListTotals,
  toMessageTemplate,
  toMessageTemplateList
} from "@/core/utils/messageTemplate";
import EscalationTemplateSelect from "@/cms/components/admin/system-configuration/case-escalation/EscalationTemplateSelect";
import { buildTokenDisplayMap } from "./placeholderDisplay";
import { useSendEmailPlaceholderValues } from "./useSendEmailPlaceholderValues";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";
import { createPreviewTokenResolver } from "@/core/utils/messageTemplatePreview";
import SendEmailBodyEditor, {
  resolveBodyHtml,
  type SendEmailBodyDraft
} from "./SendEmailBodyEditor";
import SendEmailConfirmation from "./SendEmailConfirmation";
import SendEmailFields from "./SendEmailFields";
import type { SendEmailDraft } from "./previewDraftState";
import {
  hasDraftErrors,
  validateSendEmailDraft,
  type SendEmailDraftErrors,
  type SendEmailNotify
} from "./sendEmailModel";
import { useEscalationPreview } from "./useEscalationPreview";
import { useSendEmailSubmission } from "./useSendEmailSubmission";

export interface SendEmailComposeModeProps {
  caseId: string;
  source: EmailPlaceholderSource;
  onSent: () => void;
  notify?: SendEmailNotify;
}

const EMPTY_DRAFT: SendEmailDraft = { to: [], cc: [], bcc: [], subject: "", body: "" };
const EMPTY_BODY: SendEmailBodyDraft = { mode: "html", html: "", text: "" };

/** How many templates the picker offers. The list API is paginated and has no "all" contract. */
const TEMPLATE_PAGE_SIZE = 50;

const SendEmailComposeMode: React.FC<SendEmailComposeModeProps> = ({ caseId, source, onSent, notify }) => {
  const { t } = useTranslation();
  const submission = useSendEmailSubmission(caseId);

  const [draft, setDraft] = useState<SendEmailDraft>(EMPTY_DRAFT);
  const [body, setBody] = useState<SendEmailBodyDraft>(EMPTY_BODY);
  const [errors, setErrors] = useState<SendEmailDraftErrors>({});
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);

  // With a Message Template selected recipients follow Case Escalation Management only and are
  // displayed read-only; without a template the sender edits them (manual compose).
  const recipientsLocked = templateId !== null;
  // A Message Template send reads the recipients that Case Escalation Management prepared for this
  // case (the first active level with recipients); the same cached query preview mode reads, so it
  // adds no second key. Manual compose ignores these recipients and sends the typed ones.
  const escalationPreview = useEscalationPreview(caseId);
  const configuredEmail = recipientsLocked
    ? (
        escalationPreview.items.find(
          item =>
            item.email.to.length + item.email.cc.length + item.email.bcc.length > 0
        ) ?? escalationPreview.items[0]
      )?.email
    : undefined;
  const configuredRecipients = useMemo(
    () => ({
      to: configuredEmail ? [...configuredEmail.to] : [],
      cc: configuredEmail ? [...configuredEmail.cc] : [],
      bcc: configuredEmail ? [...configuredEmail.bcc] : []
    }),
    [configuredEmail]
  );
  const labels = useEscalationPlaceholderLabels(source);
  const templatePreviewResolver = useMemo(
    () => createPreviewTokenResolver(labels),
    [labels]
  );
  // Same rule as the preview mode: a badge shows the value this case makes known.
  const caseValues = useSendEmailPlaceholderValues(caseId);
  const displayLabels = useMemo(
    () => buildTokenDisplayMap(labels, source.placeholders, caseId, caseValues),
    [caseId, caseValues, labels, source.placeholders]
  );
  const removeLabel = useMemo(
    () => (label: string) => t("message_history.send.field.placeholder_remove", { label }),
    [t]
  );

  const effectiveDraft: SendEmailDraft = recipientsLocked
    ? {
        ...draft,
        to: configuredRecipients.to,
        cc: configuredRecipients.cc,
        bcc: configuredRecipients.bcc
      }
    : draft;

  const templatesQuery = useGetMessageTemplatesQuery({
    type: "email",
    start: 0,
    length: TEMPLATE_PAGE_SIZE
  });
  const templates = useMemo(
    () => toMessageTemplateList(templatesQuery.currentData?.data).filter((template) => template.active),
    [templatesQuery.currentData]
  );
  const totalRecords = useMemo(
    () => readMessageTemplateListTotals(templatesQuery.currentData, TEMPLATE_PAGE_SIZE).totalFiltered,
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
    const nextErrors = validateSendEmailDraft(effectiveDraft, { bodyIsHtml: body.mode === "html" });
    setErrors(nextErrors);
    if (hasDraftErrors(nextErrors)) {
      return;
    }
    submission.requestSend(effectiveDraft, {
      onSuccess: () => {
        // Only after the backend confirmed: until then the reader's words stay on screen.
        setDraft(EMPTY_DRAFT);
        setBody(EMPTY_BODY);
        setErrors({});
        setTemplateId(null);
        appliedRef.current = null;
        onSent();
        notify?.("success", t("message_history.send.result.success"));
      },
      onFailure: (message) => notify?.("error", message || t("message_history.send.result.failure"))
    });
  };

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {/* The SHARED searchable template picker (the one the escalation form uses): the list is long
          and a native select cannot be typed into. Choosing a template fills the BODY only. */}
      <EscalationTemplateSelect
        id="send-email-template"
        label={t("message_history.send.template.label")}
        value={templateId}
        onChange={chooseTemplate}
        templates={templates}
        isLoading={templatesQuery.isLoading}
        isError={templatesQuery.isError}
        totalRecords={totalRecords}
        disabled={submission.isSending}
        resolvePreviewToken={templatePreviewResolver}
      />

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
          displayLabels={displayLabels}
          isSending={submission.isSending}
          onCancel={submission.cancel}
          onConfirm={() => void submission.confirm()}
        />
      ) : (
        <>
          <SendEmailFields
            idPrefix="send-email"
            draft={effectiveDraft}
            errors={errors}
            onPatch={patchDraft}
            source={source}
            displayLabels={displayLabels}
            disabled={submission.isSending}
            recipientsReadOnly={recipientsLocked}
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
                labels={displayLabels}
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
