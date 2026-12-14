// src/cms/case-escalation/components/CaseEscalationConfirmDialog.tsx
/**
 * The one confirmation dialog this feature uses.
 *
 * Used for BOTH destructive steps - saving a configuration and deleting one - because
 * each of them replaces or removes data the admin cannot get back from this screen:
 *
 *   - Save sends the whole group and the backend deletes every level the payload
 *     omits, so a mis-click is a data change, not a form state;
 *   - Delete removes the whole configuration.
 *
 * That is why the screen never submits directly from the form: the action always lands
 * here first, with the scope named, and only `confirm` calls the API.
 *
 * Presentational: it owns no request state and never closes itself. `isBusy` blocks
 * both buttons while the mutation is in flight, so the dialog cannot be dismissed into
 * an ambiguous state, and a double click cannot submit twice.
 */
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { Modal } from "@/core/components/ui/modal";

export interface CaseEscalationConfirmDialogProps {
  isOpen: boolean;
  title: string;
  /** The consequence, naming the scope and what will change. */
  body: string;
  /** A smaller line under the body, e.g. "this cannot be undone". */
  note?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** `error` for a destructive action, `primary` for a save. */
  confirmVariant?: "error" | "primary";
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const CaseEscalationConfirmDialog: React.FC<CaseEscalationConfirmDialogProps> = ({
  isOpen,
  title,
  body,
  note,
  confirmLabel,
  cancelLabel,
  confirmVariant = "primary",
  isBusy = false,
  onConfirm,
  onCancel
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isBusy) {
          onCancel();
        }
      }}
      className="max-w-md p-6"
    >
      <h3 className="pr-10 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>

      {/* `pr-10` keeps the first line clear of the close button, which sits at the
          top-right of the modal surface. */}
      <p className="mt-2 pr-10 text-sm text-gray-600 dark:text-gray-300">{body}</p>

      {note && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{note}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <Button variant="outline" onClick={onCancel} disabled={isBusy}>
          {cancelLabel ?? t("crud.case_escalation.dialog.cancel")}
        </Button>
        <Button variant={confirmVariant} onClick={onConfirm} disabled={isBusy}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};

export default CaseEscalationConfirmDialog;
