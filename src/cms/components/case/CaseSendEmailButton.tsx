// src/cms/components/case/CaseSendEmailButton.tsx
//
// The Send Email trigger on the case screen, beside the Message History trigger.
//
// TWO CONDITIONS, BOTH CHECKED HERE
// --------------------------------
//   1. a real case id — the backend takes `caseId` and there is no "no case" send;
//   2. the permission that guards Case Escalation (`SEND_EMAIL_PERMISSION`), because sending an
//      escalation email by hand is the same capability as configuring the rules that raise one.
//
// Keeping the check inside the component means `sopCard` renders it unconditionally and nobody has to
// remember a second gate; when either condition fails the control is simply absent (not disabled),
// which is the project's convention for an action a reader may not take.
//
// `startIcon` rather than an element child: `Button` treats an element child as "icon only" and wraps
// it in a gapless span, which puts the icon hard against the label.
import React from "react";
import { Send } from "lucide-react";
import Button from "@/core/components/ui/button/Button";
import { usePermissions } from "@/core/hooks/usePermissions";
import { useTranslation } from "@/core/hooks/useTranslation";
import { canSendEmail } from "@/cms/components/message-history/send/sendEmailPermission";

export interface CaseSendEmailButtonProps {
  /** The case the email will belong to. Empty or blank hides the control. */
  caseId: string;
  onClick: () => void;
}

const CaseSendEmailButton: React.FC<CaseSendEmailButtonProps> = ({ caseId, onClick }) => {
  const { t } = useTranslation();
  const permissions = usePermissions();

  if (caseId.trim() === "" || !canSendEmail(permissions.hasPermission)) {
    return null;
  }

  return (
    <Button
      onClick={onClick}
      size="sm"
      variant="outline"
      className="border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300"
      startIcon={<Send className="w-4 h-4" />}
    >
      {t("message_history.send.action.open")}
    </Button>
  );
};

export default CaseSendEmailButton;
