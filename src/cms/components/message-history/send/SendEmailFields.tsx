// src/cms/components/message-history/send/SendEmailFields.tsx
//
// To / CC / BCC / Subject plus a slot for the body, shared by BOTH sending modes. Both panels render
// this, so a field cannot exist in one mode and be missing in the other, and both get the same
// validation errors from the same `sendEmailModel`.
import React, { type ReactNode } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import EmailRecipientInput from "./EmailRecipientInput";
import SendEmailSubjectInput from "./SendEmailSubjectInput";
import type { SendEmailDraft } from "./previewDraftState";
import type { SendEmailDraftErrors } from "./sendEmailModel";

export interface SendEmailFieldsProps {
  /** Field ids are derived from this, so two mounted forms never share an id. */
  idPrefix: string;
  draft: SendEmailDraft;
  errors: SendEmailDraftErrors;
  onPatch: (patch: Partial<SendEmailDraft>) => void;
  source: EmailPlaceholderSource;
  disabled?: boolean;
  /** The body editor, rendered between the subject and the recipient fields. */
  bodySlot?: ReactNode;
  /** Recipients first (as in the mail they are copying from), then subject, then the body. */
  layout?: "to-first" | "subject-first";
}

const SendEmailFields: React.FC<SendEmailFieldsProps> = ({
  idPrefix,
  draft,
  errors,
  onPatch,
  source,
  disabled = false,
  bodySlot,
  layout = "subject-first"
}) => {
  const { t } = useTranslation();

  const recipients = (
    <>
      <EmailRecipientInput
        id={`${idPrefix}-to`}
        label={t("message_history.send.field.to.label")}
        value={draft.to}
        onChange={(to) => onPatch({ to })}
        error={errors.to}
        disabled={disabled}
        hint={t("message_history.send.field.recipients_hint")}
        placeholder={t("message_history.send.field.to.placeholder")}
      />
      <EmailRecipientInput
        id={`${idPrefix}-cc`}
        label={t("message_history.send.field.cc.label")}
        value={draft.cc}
        onChange={(cc) => onPatch({ cc })}
        error={errors.cc}
        disabled={disabled}
        placeholder={t("message_history.send.field.cc.placeholder")}
      />
      <EmailRecipientInput
        id={`${idPrefix}-bcc`}
        label={t("message_history.send.field.bcc.label")}
        value={draft.bcc}
        onChange={(bcc) => onPatch({ bcc })}
        error={errors.bcc}
        disabled={disabled}
        placeholder={t("message_history.send.field.bcc.placeholder")}
      />
    </>
  );

  const subject = (
    <SendEmailSubjectInput
      id={`${idPrefix}-subject`}
      value={draft.subject}
      onChange={(nextSubject) => onPatch({ subject: nextSubject })}
      source={source}
      disabled={disabled}
      hasError={errors.subject === "required"}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {layout === "subject-first" ? subject : recipients}
      {bodySlot}
      {layout === "subject-first" ? recipients : subject}
    </div>
  );
};

export default SendEmailFields;
