// src/core/components/admin/message-template/MessageTemplateFormModal.tsx
//
// Create/Edit one Email Template.
//
// Editable fields follow the verified `MessageTemplateUpdateInput` (name, body,
// active; id in the URL) and `MessageTemplateInput` (name, type, body, active).
// `type` is fixed to "email" here and is never submitted on update: this module
// owns email templates only, so letting the kind change would move the record out
// from under this screen. Nothing else is sent - no fabricated input fields.
//
// The body is edited in the shared Rich Text Editor and submitted exactly as the
// editor serialized it (no trim, no HTML rewriting) so placeholders such as
// {{caseId}} reach the backend unchanged, inside the `body: String` field it has
// always used. The backend contract is untouched.
//
// One record can be too old for the editor: a template stored through the previous
// Textarea may contain markup the editor's schema drops (`<div>`, `<span style>`,
// tables...). Such a record opens in the raw HTML field instead, with a warning
// naming what would be lost, so an existing template is never silently rewritten.
// `inspectRichTextHtml` decides that, and the "open in the editor anyway" action
// keeps the lossy path available but explicit.
import React, { useEffect, useMemo, useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { PermissionGate } from "@/core/components/auth/PermissionGate";
import Input from "@/core/components/form/input/InputField";
import TextArea from "@/core/components/form/input/TextArea";
import Switch from "@/core/components/form/switch/Switch";
import { RichTextEditor, RichTextPreview } from "@/core/components/rich-text";
import PlaceholderSelector from "@/core/components/email-placeholder/PlaceholderSelector";
import { useEmailPlaceholders } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useTranslation } from "@/core/hooks/useTranslation";
import { readEnvelopeMessage, readMutationError } from "@/core/utils/apiResponseStatus";
import { capitalizeWords } from "@/core/utils/stringFormatters";
import Select from "@/core/components/form/Select";
import { describeRichTextInspection, inspectRichTextHtml, isRichTextHtmlEmpty, type RichTextHtmlInspection } from "@/core/utils/richTextSchema";
import { resolveEmailPlaceholderLabel } from "@/core/utils/emailPlaceholder";
import { createPreviewTokenResolver } from "@/core/utils/messageTemplatePreview";
import {
  useCreateMessageTemplateMutation,
  useGetMessageTemplateByIdQuery,
  useUpdateMessageTemplateMutation,
} from "@/core/store/api/messageTemplateApi";
import { toMessageTemplate } from "@/core/utils/messageTemplate";
import { MESSAGE_TEMPLATE_DELETE_PERMISSION } from "./permissions";

/**
 * Template kinds this form offers even before any record exists.
 *
 * `email` is the only one the BFF currently accepts: a create with `type: "sms"`
 * was refused with `status: "-1"` on 2026-12-09, which is why this is a picker over
 * a known list rather than free text. Add a kind here once the backend accepts it.
 */
const MESSAGE_TEMPLATE_TYPES = ["email"] as const;

/** Ids that tie the body label, hint and error to the editor's editable element. */
const BODY_FIELD_ID = "message-template-body";
const BODY_HINT_ID = "message-template-body-hint";
const BODY_ERROR_ID = "message-template-body-error";

interface MessageTemplateFormModalProps {
  mode: "create" | "edit";
  /** Required for edit; the latest record is re-read before the form is shown. */
  templateId?: string;
  /**
   * Kinds already in use, so the picker also offers a type another feature created.
   * Ignored when it is just `email` — `MESSAGE_TEMPLATE_TYPES` already covers it.
   */
  availableTypes?: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Edit only: hand the record to the delete confirmation dialog. */
  onDelete: (template: { id: string; name: string }) => void;
  onError: (message: string) => void;
}

const MessageTemplateFormModal: React.FC<MessageTemplateFormModalProps> = ({
  mode,
  templateId,
  availableTypes,
  onClose,
  onSaved,
  onDelete,
  onError
}) => {
  const { t, language } = useTranslation();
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
  const [templateType, setTemplateType] = useState<string>(MESSAGE_TEMPLATE_TYPES[0]);
  const [isPopulated, setIsPopulated] = useState(!isEdit);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState({ name: "", body: "" });
  // Values the form opened with: Reset returns here, and Delete names the record
  // by its stored name rather than by an unsaved edit.
  const [initialValues, setInitialValues] = useState({ name: "", body: "", active: true });
  // What the editor would drop from the record as loaded. `null` until a record has
  // been read (and always `null` for a new template, which starts empty).
  const [bodyInspection, setBodyInspection] = useState<RichTextHtmlInspection | null>(null);
  // Which field the body is edited in. A record the editor cannot represent opens in
  // the raw HTML field, so nothing is lost without the admin seeing it first.
  const [usesRawBody, setUsesRawBody] = useState(false);
  // Preview is a read-only view of the same `body`, not a second field: nothing is
  // written back from it.
  const [isPreview, setIsPreview] = useState(false);

  // The one placeholder read, shared with Email Escalation through RTK Query's
  // cache: this component never fetches the definitions itself.
  const placeholderSource = useEmailPlaceholders();

  // Key -> label in the active language, so a token already in the body is shown as
  // "Country"/"ประเทศ" inside the editor instead of `{{country}}`. The document
  // keeps the raw token, so what the backend receives is unchanged.
  const tokenLabels = useMemo(() => {
    const labels: Record<string, string> = {};
    for (const placeholder of placeholderSource.placeholders) {
      labels[placeholder.key] = resolveEmailPlaceholderLabel(placeholder, language);
    }
    return labels;
  }, [placeholderSource.placeholders, language]);

  // Rebuilt per render on purpose: the editor reads it through a ref and only
  // redraws the badges when `labels` changes, so a fresh object costs nothing —
  // whereas memoising on `t` would either warn or freeze the remove wording.
  const tokenChips = {
    labels: tokenLabels,
    removeLabel: (label: string) => t("crud.email_placeholder.chip.remove", { label })
  };

  // What the preview puts where a field sits: a demo value for the fields a case
  // escalation uses, `[label]` for anything else (see messageTemplatePreview.ts).
  const resolvePreviewToken = useMemo(
    () => createPreviewTokenResolver(tokenLabels),
    [tokenLabels]
  );

  // Known kinds plus whatever is already stored, so a template made by another
  // feature can still be opened and saved without changing its type.
  const typeOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { value: string; label: string }[] = [];
    for (const type of [...MESSAGE_TEMPLATE_TYPES, ...(availableTypes ?? []), templateType]) {
      const value = typeof type === "string" ? type.trim() : "";
      if (!value || seen.has(value)) {
        continue;
      }
      seen.add(value);
      options.push({ value, label: capitalizeWords(value) });
    }
    return options;
  }, [availableTypes, templateType]);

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
    const inspection = inspectRichTextHtml(template.body);
    setName(template.name);
    setBody(template.body);
    setActive(template.active);
    setTemplateType(template.type || MESSAGE_TEMPLATE_TYPES[0]);
    setInitialValues({ name: template.name, body: template.body, active: template.active });
    setBodyInspection(inspection);
    setUsesRawBody(!inspection.isRepresentable);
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
    // Back to the field the record opened in: the safe one for its markup.
    setUsesRawBody(Boolean(bodyInspection && !bodyInspection.isRepresentable));
  };

  const handleDelete = () => {
    if (!templateId || isSaving) {
      return;
    }
    onDelete({ id: templateId, name: initialValues.name || name });
  };

  const validate = (): boolean => {
    const next = {
      name: name.trim() ? "" : t("crud.message_template.form.name.required"),
      // The body is only checked for content; the submitted value stays untouched.
      // The editor serializes an untouched document as "<p></p>", which is not
      // content - a plain trim() would accept it and create an empty template. A
      // placeholder token does count, because it is text in the body.
      body: isRichTextHtmlEmpty(body) ? t("crud.message_template.form.body.required") : ""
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
          // `type` is part of `MessageTemplateUpdateInput`, and the field is now
          // editable, so the chosen kind travels with the rest of the record.
          data: { name: name.trim(), type: templateType, body, active }
        }).unwrap();
        onSaved(readEnvelopeMessage(response) || t("crud.message_template.toast.updated"));
      }
      else {
        const response = await createMessageTemplate({
          name: name.trim(),
          type: templateType,
          body,
          active
        }).unwrap();
        onSaved(readEnvelopeMessage(response) || t("crud.message_template.toast.created"));
      }
    }
    catch (error) {
      // A conclusive backend failure is already an RTK rejection here, so the
      // server's own wording (e.g. the deactivation restriction) is what shows.
      onError(readMutationError(error) || t("crud.message_template.toast.save_error"));
    }
    finally {
      setIsSaving(false);
    }
  };

  const title = isEdit
    ? t("crud.message_template.form.header.edit")
    : t("crud.message_template.form.header.create");

  const isWaitingForDetail = isEdit && isLoadingDetail;

  // A record whose markup the editor cannot keep stays in the raw HTML field until
  // the admin explicitly opts into the editor, so opening a template and saving it
  // can never quietly delete part of it.
  const isBodyIncompatible = Boolean(bodyInspection && !bodyInspection.isRepresentable);
  const isRawBodyField = isBodyIncompatible && usesRawBody;

  return (
    <Modal isOpen onClose={handleClose} className="max-w-3xl p-6 max-h-[85vh] overflow-y-auto">
      <h3 className="mb-6 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {title}
      </h3>

      {isWaitingForDetail ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">
          {t("crud.message_template.form.loading")}
        </p>
      ) : isEdit && isDetailError ? (
        <div className="py-10 text-center">
          <p className="mb-4 text-red-500 dark:text-red-400">
            {t("crud.message_template.toast.load_error")}
          </p>
          <Button onClick={() => refetchDetail()} variant="primary">
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="message-template-name" className="text-sm font-medium text-gray-700 dark:text-gray-200">
              {t("crud.message_template.form.name.label")}
            </label>
            <Input
              id="message-template-name"
              value={name}
              placeholder={t("crud.message_template.form.name.placeholder")}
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
              {t("crud.message_template.form.type.label")}
            </label>
            {/* Editable, because this module is meant to serve more than email later.
                The options are the types this backend actually accepts plus the ones
                already in use — a free Text input would let a typo create a template
                no feature can find, and the API rejects kinds it does not know
                (`sms` was refused with status "-1" on 2026-12-09). */}
            <Select
              options={typeOptions}
              value={templateType}
              onChange={setTemplateType}
              disabled={isSaving}
              placeholder={t("crud.message_template.form.type.label")}
              className="text-sm"
            />
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t("crud.message_template.form.type.hint")}
            </span>
          </div>

          <div>
            {/* The editor's editable element carries this id, so the label is
                associated; the raw HTML fallback field has no id prop, so the label
                then points at nothing rather than at a missing element. */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={isRawBodyField ? undefined : BODY_FIELD_ID}
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                {t("crud.message_template.form.body.label")}
              </label>

              {/* Preview stays available for the raw-HTML fallback too: it is the one
                  way to see what the stored markup turns into. */}
              <Button
                size="xxs"
                variant={isPreview ? "outline-primary" : "outline"}
                onClick={() => setIsPreview((current) => !current)}
                disabled={isSaving}
                aria-pressed={isPreview}
              >
                {isPreview
                  ? t("crud.message_template.form.body.preview.action.edit")
                  : t("crud.message_template.form.body.preview.action.preview")}
              </Button>
            </div>

            {isBodyIncompatible && (
              <div className="mt-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 dark:border-yellow-500/40 dark:bg-yellow-500/10">
                <p className="text-xs font-medium text-yellow-800 dark:text-yellow-300">
                  {t("crud.message_template.form.body.incompatible.title")}
                </p>
                <p className="mt-1 break-words text-xs text-yellow-700 dark:text-yellow-200/80">
                  {t("crud.message_template.form.body.incompatible.detail", {
                    elements: bodyInspection ? describeRichTextInspection(bodyInspection) : ""
                  })}
                </p>
                <Button
                  size="xxs"
                  variant="outline-warning"
                  className="mt-2"
                  onClick={() => setUsesRawBody((current) => !current)}
                  disabled={isSaving}
                >
                  {usesRawBody
                    ? t("crud.message_template.form.body.incompatible.use_editor")
                    : t("crud.message_template.form.body.incompatible.use_raw")}
                </Button>
              </div>
            )}

            <div className="mt-2">
              {/* The editor stays MOUNTED while previewing (hidden) so the draft and
                  its undo history survive a toggle; the preview is a read-only view
                  of the same `body` string. */}
              {!isPreview && (isRawBodyField ? (
                <TextArea
                  value={body}
                  rows={12}
                  placeholder={t("crud.message_template.form.body.placeholder")}
                  onChange={setBody}
                  error={Boolean(errors.body)}
                  disabled={isSaving}
                  className="font-mono text-xs"
                />
              ) : (
                <RichTextEditor
                  id={BODY_FIELD_ID}
                  value={body}
                  onChange={setBody}
                  disabled={isSaving}
                  placeholder={t("crud.message_template.form.body.placeholder")}
                  ariaLabel={t("crud.message_template.form.body.label")}
                  ariaDescribedBy={errors.body ? BODY_ERROR_ID : BODY_HINT_ID}
                  isInvalid={Boolean(errors.body)}
                  tokenChips={tokenChips}
                  renderToolbarActions={(insertText) => (
                    // The same selector and the same placeholder source as Email
                    // Escalation; only the field it inserts into is different.
                    <PlaceholderSelector
                      source={placeholderSource}
                      onSelect={insertText}
                      disabled={isSaving}
                      fieldLabel={t("crud.message_template.form.body.label")}
                      // The trigger sits at the right end of the toolbar, so the
                      // panel must grow leftwards to stay inside the modal.
                      align="end"
                    />
                  )}
                  renderFooterActions={(insertText) => (
                    // The most-used fields, one click each, outside the toolbar.
                    <PlaceholderSelector
                      source={placeholderSource}
                      onSelect={insertText}
                      disabled={isSaving}
                      variant="chips"
                    />
                  )}
                />
              ))}

              {isPreview && (
                <div className="rounded-lg border border-gray-300 bg-white shadow-theme-xs dark:border-gray-700 dark:bg-gray-900">
                  {isRichTextHtmlEmpty(body) ? (
                    <p className="px-4 py-3 text-sm text-gray-400 dark:text-gray-500">
                      {t("crud.message_template.form.body.preview.empty")}
                    </p>
                  ) : (
                    <RichTextPreview
                      html={body}
                      resolveToken={resolvePreviewToken}
                      ariaLabel={t("crud.message_template.form.body.preview.action.preview")}
                    />
                  )}
                  <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    {t("crud.message_template.form.body.preview.hint")}
                  </p>
                </div>
              )}
            </div>

            {errors.body && (
              <span
                id={BODY_ERROR_ID}
                role="alert"
                className="mt-1 block text-xs text-red-500 dark:text-red-400"
              >
                {errors.body}
              </span>
            )}
            <p id={BODY_HINT_ID} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.message_template.form.body.hint")}
            </p>
          </div>

          <div>
            <Switch
              label={t("crud.message_template.form.active.label")}
              checked={active}
              onChange={setActive}
              disabled={isSaving}
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.message_template.form.active.hint")}
            </p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-6 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {/* Edit only: hand off to the delete confirmation instead of saving. */}
          {isEdit && templateId && (
            <PermissionGate permission={MESSAGE_TEMPLATE_DELETE_PERMISSION}>
              <Button
                onClick={handleDelete}
                variant="outline-error"
                disabled={isSaving || !isPopulated}
              >
                {t("crud.message_template.action.delete")}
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
            {t("crud.message_template.action.reset")}
          </Button>
          <Button onClick={handleClose} variant="outline" disabled={isSaving}>
            {t("crud.message_template.action.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            variant="primary"
            disabled={isSaving || (isEdit && (!isPopulated || isDetailError))}
          >
            {isSaving
              ? t("crud.message_template.action.saving")
              : t("crud.message_template.action.save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default MessageTemplateFormModal;
