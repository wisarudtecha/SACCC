// src/cms/components/message-history/CaseMessageHistoryModal.tsx
//
// The case-scoped Message History, opened from the case screen next to "Assign Officer".
//
// The workspace is the same component the global page renders — only `caseId` and the layout mode
// differ, so the two entry points cannot drift apart.
//
// Two things the shared `Modal` (src/core/components/ui/modal) does not do, and this wrapper does:
//   - it gives the dialog a role, an accessible name and a focus target, because the shared
//     component renders a plain div;
//   - it moves focus into the dialog on open and RESTORES it to whatever opened the dialog on
//     close, so a keyboard user is not dropped back at the top of the case screen.
// Escape-to-close comes from `Modal` itself. The shared component is deliberately left untouched:
// changing its focus behaviour would move every dialog in the application.
//
// `Modal` also wraps its children in an extra div, so the column layout lives on this component's
// own root element rather than on `Modal`'s className.
import React, { useEffect, useRef, useState } from "react";
import { Modal } from "@/core/components/ui/modal";
import { usePermissions } from "@/core/hooks/usePermissions";
import { useTranslation } from "@/core/hooks/useTranslation";
import MessageHistoryWorkspace from "./MessageHistoryWorkspace";
import SendEmailDrawer from "./send/SendEmailDrawer";
import { canSendEmail } from "./send/sendEmailPermission";

export interface CaseMessageHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The case whose messages are shown. Never empty: the global history has its own page. */
  caseId: string;
}

const CaseMessageHistoryModal: React.FC<CaseMessageHistoryModalProps> = ({
  isOpen,
  onClose,
  caseId
}) => {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [isSendOpen, setIsSendOpen] = useState(false);

  // The permission is checked HERE, where the reader's session is known, not in the workspace: a
  // history without a handler renders no send control at all.
  const canSend = caseId.trim() !== "" && canSendEmail(permissions.hasPermission);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      dialogRef.current?.focus();
      return;
    }
    const previous = previousFocusRef.current;
    previousFocusRef.current = null;
    previous?.focus();
  }, [isOpen]);

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} className="max-w-6xl">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="message-history-dialog-title"
        className="flex h-[85vh] flex-col gap-3 overflow-hidden p-4 outline-none sm:p-6"
      >
        <span id="message-history-dialog-title" className="sr-only">
          {t("message_history.title")}
        </span>
        <div className="flex min-h-0 flex-1 flex-col">
          <MessageHistoryWorkspace
            caseId={caseId}
            layout="modal"
            onSendEmail={canSend ? () => setIsSendOpen(true) : undefined}
          />
        </div>
      </div>
      </Modal>

      {/* A sibling of the dialog, not a child: the drawer is its own overlay layer (z-index above the
          dialog) and closing it must leave the history exactly where it was. */}
      {canSend && (
        <SendEmailDrawer
          isOpen={isSendOpen}
          onClose={() => setIsSendOpen(false)}
          caseId={caseId}
        />
      )}
    </>
  );
};

export default CaseMessageHistoryModal;
