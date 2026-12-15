// src/cms/case-escalation/components/EscalationPreviewModal.tsx
/**
 * The per-Level preview dialog: what this Level's email will read like.
 *
 * A thin `Modal` wrapper around `EscalationLevelPreview` (the same panel the View dialog
 * renders inline), so the two surfaces cannot word or format the preview differently.
 */
import React from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import EscalationLevelPreview from "./EscalationLevelPreview";

export interface EscalationPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** e.g. "Level 2" - named so the admin knows which Level the preview belongs to. */
  levelLabel: string;
  subject: string;
  labels: Record<string, string>;
  templateBody: string | null;
  noTemplateLabel: string;
}

const EscalationPreviewModal: React.FC<EscalationPreviewModalProps> = ({
  isOpen,
  onClose,
  levelLabel,
  subject,
  labels,
  templateBody,
  noTemplateLabel
}) => {
  const { t } = useTranslation();

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-2xl p-6 max-h-[85vh] overflow-y-auto">
      <h3 className="mb-1 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {t("crud.case_escalation.preview.title", { level: levelLabel })}
      </h3>
      <p className="mb-5 pr-10 text-sm text-gray-500 dark:text-gray-400">
        {t("crud.case_escalation.preview.subtitle")}
      </p>

      <EscalationLevelPreview
        subject={subject}
        labels={labels}
        templateBody={templateBody}
        noTemplateLabel={noTemplateLabel}
      />

      <div className="mt-6 flex justify-end border-t border-gray-200 pt-4 dark:border-gray-700">
        <Button onClick={onClose} variant="outline">
          {t("crud.case_escalation.action.close")}
        </Button>
      </div>
    </Modal>
  );
};

export default EscalationPreviewModal;
