// src/cms/components/message-history/send/SendEmailFields.tsx
//
// To / CC / BCC (read-only or editable) and Subject plus a slot for the body, shared by BOTH sending
// modes. Both panels render this, so a field cannot exist in one mode and be missing in the other,
// and both get the same validation errors from the same `sendEmailModel`.
//
// Recipients are read-only on the Preview and Message Template paths (they follow Case Escalation
// Management only) and editable on manual compose.
import React, { type ReactNode } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import EmailRecipientInput from "./EmailRecipientInput";
import SendEmailRecipients from "./SendEmailRecipients";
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
  /** `{{key}}` -> badge text, resolved for this case by the panel that owns it. */
  displayLabels?: Record<string, string>;
  disabled?: boolean;
  /**
   * Shown read-only when recipients come from Case Escalation Management (Preview / Message
   * Template); omitted on manual compose, where the sender enters them.
   */
  recipientsReadOnly?: boolean;
  /** The body editor, rendered last: recipients, subject, then the message. */
  bodySlot?: ReactNode;
}

const SendEmailFields: React.FC<SendEmailFieldsProps> = ({
  idPrefix,
  draft,
  errors,
  onPatch,
  source,
  displayLabels,
  disabled = false,
  recipientsReadOnly = false,
  bodySlot
}) => {
  const { t } = useTranslation();

  const recipients = recipientsReadOnly ? (
    <SendEmailRecipients to={draft.to} cc={draft.cc} bcc={draft.bcc} errors={errors} />
  ) : (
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
      displayLabels={displayLabels}
      disabled={disabled}
      hasError={errors.subject === "required"}
    />
  );

  // Recipients, then subject, then the message: the order the mail itself reads in, and the order a
  // reader fills a forwarded message in. One order for both modes, so neither can drift.
  return (
    <div className="flex flex-col gap-3">
      {recipients}
      {subject}
      {bodySlot}
    </div>
  );
};

export default SendEmailFields;
