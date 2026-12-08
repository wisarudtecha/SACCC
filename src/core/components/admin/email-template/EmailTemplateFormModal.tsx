// src/core/components/admin/email-template/EmailTemplateFormModal.tsx
//
// Create/Edit one Email Template.
//
// Editable fields follow the verified `MessageTemplateUpdateInput` (name, body,
// active; id in the URL) and `MessageTemplateInput` (name, type, body, active).
// `type` is fixed to "email" here and is never submitted on update: this module
// owns email templates only, so letting the kind change would move the record out
// from under this screen. Nothing else is sent - no fabricated input fields.
//
// The body is submitted exactly as typed (no trim, no HTML rewriting) so
// placeholders such as {{caseId}} reach the backend unchanged.
import React, { useEffect, useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { PermissionGate } from "@/core/components/auth/PermissionGate";
import Input from "@/core/components/form/input/InputField";
import TextArea from "@/core/components/form/input/TextArea";
import Switch from "@/core/components/form/switch/Switch";
import { useTranslation } from "@/core/hooks/useTranslation";
import { readEnvelopeMessage, readMutationError } from "@/core/utils/apiResponseStatus";
import { capitalizeWords } from "@/core/utils/stringFormatters";
import {
  useCreateMessageTemplateMutation,
  useGetMessageTemplateByIdQuery,
  useUpdateMessageTemplateMutation,
} from "@/core/store/api/messageTemplateApi";
import { toMessageTemplate } from "@/core/utils/messageTemplate";
import { EMAIL_TEMPLATE_DELETE_PERMISSION } from "./permissions";

/** The only template kind this module manages. */
const TEMPLATE_TYPE = "email";

interface EmailTemplateFormModalProps {
  mode: "create" | "edit";
  /** Required for edit; the latest record is re-read before the form is shown. */
  templateId?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Edit only: hand the record to the delete confirmation dialog. */
  onDelete: (template: { id: string; name: string }) => void;
  onError: (message: string) => void;
}

const EmailTemplateFormModal: React.FC<EmailTemplateFormModalProps> = ({
  mode,
  templateId,
  onClose,
  onSaved,
  onDelete,
  onError
}) => {
  const { t } = useTranslation();
  const isEdit = mode === "edit";

  const [createMessageTemplate] = useCreateMessageTemplateMutation();
  const [updateMessageTemplate] = useUpdateMessageTemplateMutation();

  // "Load the latest data before editing" - refetchOnMountOrArgChange keeps a
  // cached copy from an earlier View from being edited in place.
  const {
    data: detail,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    refetch: refetchDetail
  } = useGetMessageTemplateByIdQuery(templateId ?? "", {
    skip: !isEdit || !templateId,
    refetchOnMountOrArgChange: true
  });

  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [active, setActive] = useState(true);
  const [templateType, setTemplateType] = useState(TEMPLATE_TYPE);
  const [isPopulated, setIsPopulated] = useState(!isEdit);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState({ name: "", body: "" });
  // Values the form opened with: Reset returns here, and Delete names the record
  // by its stored name rather than by an unsaved edit.
  const [initialValues, setInitialValues] = useState({ name: "", body: "", active: true });

  useEffect(() => {
    // Populate once: a tag invalidation from an unrelated mutation would
    // otherwise overwrite what the user has typed since the first load.
    if (!isEdit || isPopulated) {
      return;
    }
    const template = toMessageTemplate(detail?.data, templateId);
    if (!template) {
      return;
    }
    setName(template.name);
    setBody(template.body);
    setActive(template.active);
    setTemplateType(template.type || TEMPLATE_TYPE);
    setInitialValues({ name: template.name, body: template.body, active: template.active });
    setIsPopulated(true);
  }, [detail, isEdit, isPopulated, templateId]);

  const handleClose = () => {
    if (isSaving) {
      return;
    }
    onClose();
  };

  /** Create: back to a blank form. Edit: back to the values loaded from the server. */
  const handleReset = () => {
    if (isSaving) {
      return;
    }
    setName(initialValues.name);
    setBody(initialValues.body);
    setActive(initialValues.active);
    setErrors({ name: "", body: "" });
  };

  const handleDelete = () => {
    if (!templateId || isSaving) {
      return;
    }
    onDelete({ id: templateId, name: initialValues.name || name });
  };

  const validate = (): boolean => {
    const next = {
      name: name.trim() ? "" : t("crud.email_template.form.name.required"),
      // The body is only checked for content; the submitted value stays untouched.
      body: body.trim() ? "" : t("crud.email_template.form.body.required")
    };
    setErrors(next);
    return !next.name && !next.body;
  };

  const handleSubmit = async () => {
    if (isSaving || (isEdit && (!isPopulated || !templateId))) {
      return;
    }
    if (!validate()) {
      return;
    }

    setIsSaving(true);
    try {
      if (isEdit && templateId) {
        const response = await updateMessageTemplate({
          id: templateId,
          data: { name: name.trim(), body, active }
        }).unwrap();
        onSaved(readEnvelopeMessage(response) || t("crud.email_template.toast.updated"));
      }
      else {
        const response = await createMessageTemplate({
          name: name.trim(),
          type: TEMPLATE_TYPE,
          body,
          active
        }).unwrap();
        onSaved(readEnvelopeMessage(response) || t("crud.email_template.toast.created"));
      }
    }
    catch (error) {
      // A conclusive backend failure is already an RTK rejection here, so the
      // server's own wording (e.g. the deactivation restriction) is what shows.
      onError(readMutationError(error) || t("crud.email_template.toast.save_error"));
    }
    finally {
      setIsSaving(false);
    }
  };

  const title = isEdit
    ? t("crud.email_template.form.header.edit")
    : t("crud.email_template.form.header.create");

  const isWaitingForDetail = isEdit && isLoadingDetail;

  return (
    <Modal isOpen onClose={handleClose} className="max-w-3xl p-6 max-h-[85vh] overflow-y-auto">
      <h3 className="mb-6 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {title}
      </h3>

      {isWaitingForDetail ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">
          {t("crud.email_template.form.loading")}
        </p>
      ) : isEdit && isDetailError ? (
        <div className="py-10 text-center">
          <p className="mb-4 text-red-500 dark:text-red-400">
            {t("crud.email_template.toast.load_error")}
          </p>
          <Button onClick={() => refetchDetail()} variant="primary">
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="message-template-name" className="text-sm font-medium text-gray-700 dark:text-gray-200">
              {t("crud.email_template.form.name.label")}
            </label>
            <Input
              id="message-template-name"
              value={name}
              placeholder={t("crud.email_template.form.name.placeholder")}
              onChange={(e) => setName(e.target.value)}
              error={Boolean(errors.name)}
              disabled={isSaving}
            />
            {errors.name && (
              <span className="text-xs text-red-500 dark:text-red-400">{errors.name}</span>
            )}
          </div>

          <div>
            <label htmlFor="message-template-type" className="text-sm font-medium text-gray-700 dark:text-gray-200">
              {t("crud.email_template.form.type.label")}
            </label>
            {/* Fixed, not a picker: Email is the only kind this module manages. */}
            <Input
              id="message-template-type"
              value={capitalizeWords(templateType)}
              disabled
              readOnly
            />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t("crud.email_template.form.type.hint")}
            </span>
          </div>

          <div>
            {/* TextArea has no id/aria props, so the label stays unassociated
                rather than pointing htmlFor at a non-existent element. */}
            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
              {t("crud.email_template.form.body.label")}
            </span>
            <TextArea
              value={body}
              rows={12}
              placeholder={t("crud.email_template.form.body.placeholder")}
              onChange={setBody}
              error={Boolean(errors.body)}
              disabled={isSaving}
              className="font-mono text-xs"
            />
            {errors.body && (
              <span className="text-xs text-red-500 dark:text-red-400">{errors.body}</span>
            )}
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.email_template.form.body.hint")}
            </p>
          </div>

          <div>
            <Switch
              label={t("crud.email_template.form.active.label")}
              checked={active}
              onChange={setActive}
              disabled={isSaving}
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.email_template.form.active.hint")}
            </p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-6 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {/* Edit only: hand off to the delete confirmation instead of saving. */}
          {isEdit && templateId && (
            <PermissionGate permission={EMAIL_TEMPLATE_DELETE_PERMISSION}>
              <Button
                onClick={handleDelete}
                variant="outline-error"
                disabled={isSaving || !isPopulated}
              >
                {t("crud.email_template.action.delete")}
              </Button>
            </PermissionGate>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button
            onClick={handleReset}
            variant="outline"
            disabled={isSaving || (isEdit && !isPopulated)}
          >
            {t("crud.email_template.action.reset")}
          </Button>
          <Button onClick={handleClose} variant="outline" disabled={isSaving}>
            {t("crud.email_template.action.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            variant="primary"
            disabled={isSaving || (isEdit && (!isPopulated || isDetailError))}
          >
            {isSaving
              ? t("crud.email_template.action.saving")
              : t("crud.email_template.action.save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default EmailTemplateFormModal;
