// src/core/components/admin/message-template/MessageTemplateViewModal.tsx
//
// Read-only inspection of one message template, re-read from the backend on open
// (`GetMessageTemplateById`) so the panel shows the current record rather than a
// possibly stale list row.
//
// The body opens as a PREVIEW: what the message will read like once the backend
// substitutes its data fields. The stored markup is one click away behind the
// "HTML source" toggle. Neither view ever shows a raw `{{key}}`: the preview prints
// the field's value (or `[label]`), and the source replaces every token with
// `[label]` before it is displayed as text. Nothing is injected as HTML — the
// preview re-emits allowlisted elements and the source stays escaped text.
import React, { useMemo, useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { PermissionGate } from "@/core/components/auth/PermissionGate";
import { RichTextPreview } from "@/core/components/rich-text";
import { useEmailPlaceholders } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { CheckLineIcon, TimeIcon } from "@/core/icons";
import { useTranslation } from "@/core/hooks/useTranslation";
import { capitalizeWords } from "@/core/utils/stringFormatters";
import { useGetMessageTemplateByIdQuery } from "@/core/store/api/messageTemplateApi";
import { toMessageTemplate } from "@/core/utils/messageTemplate";
import { resolveEmailPlaceholderLabel } from "@/core/utils/emailPlaceholder";
import {
  createPreviewTokenResolver,
  maskTokensForPreviewSource
} from "@/core/utils/messageTemplatePreview";
import { isRichTextHtmlEmpty } from "@/core/utils/richTextSchema";
import { MESSAGE_TEMPLATE_MANAGE_PERMISSION } from "./permissions";

interface MessageTemplateViewModalProps {
  templateId: string;
  onClose: () => void;
  /** Switch to the edit form for this template. */
  onEdit: () => void;
}

const MessageTemplateViewModal: React.FC<MessageTemplateViewModalProps> = ({
  templateId,
  onClose,
  onEdit
}) => {
  const { t, language } = useTranslation();

  const [showSource, setShowSource] = useState(false);

  const {
    data: detail,
    isLoading,
    isError,
    refetch
  } = useGetMessageTemplateByIdQuery(templateId, { refetchOnMountOrArgChange: true });

  // The same cached placeholder read the form and the selector use: no extra request.
  const placeholderSource = useEmailPlaceholders();
  const labels = useMemo(() => {
    const byKey: Record<string, string> = {};
    for (const placeholder of placeholderSource.placeholders) {
      byKey[placeholder.key] = resolveEmailPlaceholderLabel(placeholder, language);
    }
    return byKey;
  }, [placeholderSource.placeholders, language]);

  const resolvePreviewToken = useMemo(() => createPreviewTokenResolver(labels), [labels]);

  const template = toMessageTemplate(detail?.data, templateId);
  const StatusIcon = template?.active ? CheckLineIcon : TimeIcon;
  const hasBody = Boolean(template?.body) && !isRichTextHtmlEmpty(template?.body ?? "");

  return (
    <Modal isOpen onClose={onClose} className="max-w-3xl p-6 max-h-[85vh] overflow-y-auto">
      <h3 className="mb-6 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {t("crud.message_template.view.title")}
      </h3>

      {isLoading ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">
          {t("crud.message_template.form.loading")}
        </p>
      ) : isError || !template ? (
        <div className="py-10 text-center">
          <p className="mb-4 text-red-500 dark:text-red-400">
            {t("crud.message_template.toast.load_error")}
          </p>
          <Button onClick={() => refetch()} variant="primary">
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <dt className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("crud.message_template.list.header.name")}
              </dt>
              <dd className="mt-1 break-words text-sm font-medium text-gray-900 dark:text-white">
                {template.name || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("crud.message_template.list.header.type")}
              </dt>
              <dd className="mt-1 text-sm text-gray-900 dark:text-white">
                {capitalizeWords(template.type) || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("crud.message_template.list.header.status")}
              </dt>
              <dd className="mt-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
                    template.active
                      ? "bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100"
                      : "bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-100"
                  }`}
                >
                  <StatusIcon className="h-4 w-4" />
                  {template.active ? t("common.active") : t("common.inactive")}
                </span>
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-200">
                {t("crud.message_template.view.body")}
              </h4>
              <Button
                size="xxs"
                variant={showSource ? "outline-primary" : "outline"}
                onClick={() => setShowSource((current) => !current)}
                aria-pressed={showSource}
              >
                {showSource
                  ? t("crud.message_template.view.tab.preview")
                  : t("crud.message_template.view.tab.source")}
              </Button>
            </div>

            {!showSource ? (
              <div className="mt-2 rounded-lg border border-gray-200 bg-white shadow-theme-xs dark:border-gray-700 dark:bg-gray-900">
                {hasBody ? (
                  <RichTextPreview
                    html={template.body}
                    resolveToken={resolvePreviewToken}
                    ariaLabel={t("crud.message_template.view.tab.preview")}
                  />
                ) : (
                  <p className="px-4 py-3 text-sm text-gray-400 dark:text-gray-500">
                    {t("crud.message_template.view.body_empty")}
                  </p>
                )}
                <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {t("crud.message_template.view.preview_hint")}
                </p>
              </div>
            ) : (
              <>
                {/* Escaped text, not innerHTML — and every field token is shown as
                    its label, because the raw `{{key}}` is never displayed. */}
                <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-gray-50 p-4 font-mono text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                  {template.body
                    ? maskTokensForPreviewSource(template.body, labels)
                    : t("crud.message_template.view.body_empty")}
                </pre>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t("crud.message_template.view.source_hint")}
                </p>
              </>
            )}
          </div>
        </>
      )}

      <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-6 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
        <PermissionGate permission={MESSAGE_TEMPLATE_MANAGE_PERMISSION}>
          <Button onClick={onEdit} variant="primary" disabled={!template}>
            {t("crud.message_template.action.edit")}
          </Button>
        </PermissionGate>

        <Button onClick={onClose} variant="outline">
          {t("crud.message_template.action.close")}
        </Button>
      </div>
    </Modal>
  );
};

export default MessageTemplateViewModal;
