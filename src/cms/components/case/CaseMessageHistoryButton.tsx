// src/cms/components/case/CaseMessageHistoryButton.tsx
//
// The trigger for the read-only Message History, on the case screen next to Attach File.
//
// Extracted rather than inlined in `CaseCard` so its wording and spacing are testable without
// rendering the whole card (which needs permissions, IndexedDB seeds and the upload API).
//
// `startIcon` is not cosmetic: `Button` treats an element CHILD as "icon only" and wraps the
// children in a gapless span, so passing <Mail/> as a child put the icon hard against the label.
// `startIcon` plus a string child keeps the button's own `gap-2`.
import React from "react";
import { Mail } from "lucide-react";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";

export interface CaseMessageHistoryButtonProps {
  onClick: () => void;
}

const CaseMessageHistoryButton: React.FC<CaseMessageHistoryButtonProps> = ({ onClick }) => {
  const { t } = useTranslation();

  return (
    <Button
      onClick={onClick}
      size="sm"
      variant="outline"
      className="border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300"
      startIcon={<Mail className="w-4 h-4" />}
    >
      {t("message_history.action.open")}
    </Button>
  );
};

export default CaseMessageHistoryButton;
