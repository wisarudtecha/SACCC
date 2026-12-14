// src/cms/case-escalation/components/CaseEscalationFormModal.tsx
/**
 * Create / Edit a Configuration, in a modal - the same shape the Email Template screen
 * uses (`MessageTemplateFormModal`): a titled dialog, the fields in the body, and the
 * actions in a footer.
 *
 * The editor itself is `CaseEscalationForm`, unchanged in style; only its surroundings
 * moved into a dialog so the list screen stays a list.
 *
 * SAVE IS A TWO-STEP ACTION ON PURPOSE. The footer's Save does not submit: it asks the
 * screen to open a confirmation, and only that confirmation calls the API. `SaveCaseEscalationRule`
 * replaces the WHOLE group, so an accidental click would delete every level the payload
 * omits - a data change with no undo on this screen. The button is also disabled while
 * the configuration is invalid, so the only way to reach the confirmation is with
 * something the server will accept.
 *
 * Not a `<form>` element: see the note in `CaseEscalationForm`. Inside a modal an Enter
 * keypress must never save.
 */
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { Modal } from "@/core/components/ui/modal";
import type {
  CaseEscalationLevel,
  CaseEscalationScope
} from "@/cms/case-escalation/types/caseEscalation.types";
import type { CaseEscalationValidationResult } from "@/cms/case-escalation/utils/caseEscalationValidator";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import CaseEscalationForm from "@/cms/case-escalation/components/CaseEscalationForm";

export interface CaseEscalationFormModalProps {
  isOpen: boolean;
  scope: CaseEscalationScope;
  typeLabel: string;
  subTypeLabel: string;
  /** The stored group being edited, or `null` when creating. */
  selectedGroupId: string | null;
  levels: CaseEscalationLevel[];
  validation: CaseEscalationValidationResult;
  isDirty: boolean;
  canAddLevel: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  isDetailLoading: boolean;
  isDetailError: boolean;
  onRefreshDetail: () => void;
  onAddLevel: () => void;
  onRemoveLevel: (index: number) => void;
  onChangeLevel: (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  /** Opens the confirmation; it does NOT save. */
  onRequestSave: () => void;
  /** Opens the delete confirmation for the open group. */
  onRequestDelete: (groupId: string) => void;
  /** Asks to close. The screen decides whether to warn about unsaved changes. */
  onRequestClose: () => void;
  placeholderSource: EmailPlaceholderSource;
  templates: MessageTemplate[];
  isTemplatesLoading: boolean;
  isTemplatesError: boolean;
  templateTotalRecords: number;
  templateNamesById: Map<string, string>;
  templateHasMore: boolean;
  onShowMoreTemplates: () => void;
}

const CaseEscalationFormModal: React.FC<CaseEscalationFormModalProps> = ({
  isOpen,
  scope,
  typeLabel,
  subTypeLabel,
  selectedGroupId,
  levels,
  validation,
  isDirty,
  canAddLevel,
  isSaving,
  isDeleting,
  isDetailLoading,
  isDetailError,
  onRefreshDetail,
  onAddLevel,
  onRemoveLevel,
  onChangeLevel,
  onRequestSave,
  onRequestDelete,
  onRequestClose,
  placeholderSource,
  templates,
  isTemplatesLoading,
  isTemplatesError,
  templateTotalRecords,
  templateNamesById,
  templateHasMore,
  onShowMoreTemplates
}) => {
  const { t } = useTranslation();

  const isBusy = isSaving || isDeleting;
  const title = selectedGroupId
    ? t("crud.case_escalation.form.edit_title")
    : t("crud.case_escalation.form.create_title");

  /**
   * Why Save is unavailable, as the button's tooltip.
   *
   * A disabled button with no explanation reads as a broken screen, and the validation
   * list can be scrolled out of view in a long configuration.
   */
  const saveBlockedReason = validation.isValid
    ? t("crud.case_escalation.action.save")
    : t("crud.case_escalation.action.save_blocked");

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isBusy) {
          onRequestClose();
        }
      }}
      // The height cap and the column layout live on the ROOT MARKUP below, not here:
      // `Modal` wraps its children in an extra `<div>`, so a `flex` on the modal surface
      // would lay out that single wrapper and nothing else - the header and footer would
      // then sit inside one scrolling block, which is what this fixes.
      className="max-w-5xl p-0 overflow-hidden"
    >
      <div className="flex max-h-[85vh] w-full flex-col">
        <div className="px-6 pt-6">
          <h3 className="mb-1 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
            {title}
          </h3>
          <p className="mb-4 pr-10 text-sm text-gray-500 dark:text-gray-400">
            {t("crud.case_escalation.form.subtitle", {
              type: typeLabel,
              subType: subTypeLabel
            })}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
        <CaseEscalationForm
          scope={scope}
          typeLabel={typeLabel}
          subTypeLabel={subTypeLabel}
          selectedGroupId={selectedGroupId}
          levels={levels}
          validation={validation}
          isDirty={isDirty}
          canAddLevel={canAddLevel}
          isBusy={isBusy}
          isDetailLoading={isDetailLoading}
          isDetailError={isDetailError}
          onRefreshDetail={onRefreshDetail}
          onAddLevel={onAddLevel}
          onRemoveLevel={onRemoveLevel}
          onChangeLevel={onChangeLevel}
          placeholderSource={placeholderSource}
          templates={templates}
          isTemplatesLoading={isTemplatesLoading}
          isTemplatesError={isTemplatesError}
          templateTotalRecords={templateTotalRecords}
          templateNamesById={templateNamesById}
          templateHasMore={templateHasMore}
          onShowMoreTemplates={onShowMoreTemplates}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-6 py-4 dark:border-gray-800">
        <div>
          {selectedGroupId && (
            <Button
              variant="outline-error"
              onClick={() => onRequestDelete(selectedGroupId)}
              disabled={isBusy}
            >
              {isDeleting
                ? t("crud.case_escalation.action.deleting")
                : t("crud.case_escalation.action.delete_configuration")}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onRequestClose} disabled={isBusy}>
            {t("crud.case_escalation.action.cancel")}
          </Button>
          <Button
            variant="primary"
            onClick={onRequestSave}
            disabled={isBusy || !validation.isValid || levels.length === 0}
            title={saveBlockedReason}
          >
            {isSaving
              ? t("crud.case_escalation.action.saving")
              : t("crud.case_escalation.action.save")}
          </Button>
        </div>
      </div>
      </div>
    </Modal>
  );
};

export default CaseEscalationFormModal;
