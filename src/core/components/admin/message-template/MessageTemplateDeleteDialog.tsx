// src/core/components/admin/message-template/MessageTemplateDeleteDialog.tsx
//
// Confirmation before deleting one Email Template.
//
// The row is never removed optimistically: the list only re-runs after the
// mutation resolves and invalidates the "MessageTemplate" tag. A template that is
// currently selected by Email Escalation cannot be deleted - the backend owns that
// rule (there is no reference-count field to check here), so its rejection is
// surfaced verbatim and the dialog stays open with the record still in the list.
import React, { useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  readDeleteOutcome,
  readEnvelopeMessage,
  readMutationError
} from "@/core/utils/apiResponseStatus";
import { useDeleteMessageTemplateMutation } from "@/core/store/api/messageTemplateApi";

interface MessageTemplateDeleteDialogProps {
  template: { id: string; name: string };
  onClose: () => void;
  onDeleted: (message: string) => void;
  onError: (message: string) => void;
}

const MessageTemplateDeleteDialog: React.FC<MessageTemplateDeleteDialogProps> = ({
  template,
  onClose,
  onDeleted,
  onError
}) => {
  const { t } = useTranslation();
  const [deleteMessageTemplate, { isLoading }] = useDeleteMessageTemplateMutation();
  const [isDeleting, setIsDeleting] = useState(false);

  const isBusy = isDeleting || isLoading;

  const handleClose = () => {
    if (isBusy) {
      return;
    }
    onClose();
  };

  const handleConfirm = async () => {
    // Guards a double click as well as a repeated Enter before the first request
    // settles - one dialog must never issue two DELETEs.
    if (isBusy) {
      return;
    }

    setIsDeleting(true);
    try {
      const response = await deleteMessageTemplate(template.id).unwrap();
      if (!readDeleteOutcome(response)) {
        // Conclusive failures arrive as rejections, so this is the rare
        // unresolved-envelope case; treat it as a failure rather than pretend.
        onError(readEnvelopeMessage(response) || t("crud.message_template.toast.delete_error"));
        return;
      }
      onDeleted(readEnvelopeMessage(response) || t("crud.message_template.toast.deleted"));
    }
    catch (error) {
      onError(readMutationError(error) || t("crud.message_template.toast.delete_error"));
    }
    finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal isOpen onClose={handleClose} className="max-w-lg p-6">
      <h3 className="mb-4 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {t("crud.message_template.delete.title")}
      </h3>

      <p className="text-sm text-gray-700 dark:text-gray-300">
        {t("crud.message_template.delete.message", { name: template.name || template.id })}
      </p>
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
        {t("crud.message_template.delete.notice")}
      </p>

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-gray-200 pt-6 dark:border-gray-700">
        <Button onClick={handleClose} variant="outline" disabled={isBusy}>
          {t("crud.message_template.action.cancel")}
        </Button>
        <Button onClick={handleConfirm} variant="error" disabled={isBusy}>
          {isBusy
            ? t("crud.message_template.delete.deleting")
            : t("crud.message_template.action.delete")}
        </Button>
      </div>
    </Modal>
  );
};

export default MessageTemplateDeleteDialog;
