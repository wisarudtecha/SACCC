// src/cms/case-escalation/components/CaseEscalationFormModal.tsx
/**
 * Create / Edit a Configuration, in a modal - the same shape the Email Template screen
 * uses: a titled dialog, the fields in the body, and the actions in a footer.
 *
 * THE PAIR IS PICKED HERE. `SaveCaseEscalationRule` identifies the group by
 * `typeId + sTypeId`, so the dialog asks for it instead of inheriting it from the page:
 *
 *   - CREATE: both pickers are editable and empty until the admin chooses, and Save stays
 *     disabled until the pair is complete. They are the SAME two searchable pickers the
 *     list filters use, and they follow the same rules
 *     (`applyCaseEscalationScopeChange`): either half may be picked first, choosing a
 *     Sub-Type fills in its Type, and a Sub-Type that does not belong to the chosen Type
 *     is cleared rather than kept.
 *   - EDIT: the pair is LOCKED. Changing it would point the next Save at a DIFFERENT
 *     group - writing one configuration over another while leaving the original alone.
 *     A new pair is a new configuration, which is what Create is for.
 *
 * SAVE IS A TWO-STEP ACTION ON PURPOSE. The footer's Save does not submit: it asks the
 * screen to open a confirmation, and only that confirmation calls the API.
 * `SaveCaseEscalationRule` replaces the WHOLE group, so an accidental click would delete
 * every level the payload omits - a data change with no undo on this screen.
 *
 * Not a `<form>` element: inside a modal an Enter keypress must never save.
 */
import React, { useEffect, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import { Modal } from "@/core/components/ui/modal";
import type {
  CaseEscalationLevel,
  CaseEscalationScope
} from "@/cms/types/caseEscalation";
import type { CaseEscalationValidationResult } from "@/cms/utils/caseEscalationValidator";
import {
  applyCaseEscalationScopeChange,
  isCaseEscalationScopeComplete,
  readCaseEscalationSubTypeOptions,
  readCaseEscalationTypeOptions,
  type CaseEscalationScopeIndex,
  type CaseEscalationScopeSelection
} from "@/cms/utils/caseEscalationScope";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import CaseEscalationForm from "./CaseEscalationForm";

/**
 * A picker option for "no choice".
 *
 * The pickers must be CLEARABLE: a half-chosen pair is a legitimate state, and someone who
 * picked the wrong Type needs a way back to "not chosen" (which also clears the Sub-Type,
 * per the pair rules).
 */
const EMPTY_OPTION_VALUE = "";

export interface CaseEscalationFormModalProps {
  isOpen: boolean;
  /** The pair the draft is bound to (`null` until Create picks one). */
  draftScope: CaseEscalationScope | null;
  onScopeChange: (selection: CaseEscalationScopeSelection) => void;
  scopeIndex: CaseEscalationScopeIndex;
  isThai: boolean;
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
  draftScope,
  onScopeChange,
  scopeIndex,
  isThai,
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
  const isEdit = selectedGroupId !== null;
  const title = isEdit
    ? t("crud.case_escalation.form.edit_title")
    : t("crud.case_escalation.form.create_title");

  /**
   * Validation is computed live, but the admin only sees its presentation after an
   * explicit Save attempt. Otherwise a freshly opened form reads as broken before
   * anything was asked of it.
   */
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(true);

  useEffect(() => {
    setHasSubmitted(false);
  }, [isOpen, selectedGroupId]);

  const selection: CaseEscalationScopeSelection = {
    typeId: draftScope?.typeId ?? "",
    sTypeId: draftScope?.sTypeId ?? ""
  };
  const isScopeComplete = isCaseEscalationScopeComplete(selection);

  const typeOptions = [
    { value: EMPTY_OPTION_VALUE, label: t("crud.case_escalation.scope.any_type") },
    ...readCaseEscalationTypeOptions(scopeIndex, isThai)
  ];
  const subTypeOptions = [
    { value: EMPTY_OPTION_VALUE, label: t("crud.case_escalation.scope.any_sub_type") },
    ...readCaseEscalationSubTypeOptions(scopeIndex, isThai, selection.typeId)
  ];

  /**
   * Why Save is unavailable, as the button's tooltip.
   *
   * A disabled button with no explanation reads as a broken screen, and the validation
   * list can be scrolled out of view in a long configuration.
   */
  const saveBlockedReason = !isScopeComplete
    ? t("crud.case_escalation.form.scope_required")
    : hasSubmitted && !validation.isValid
      ? t("crud.case_escalation.action.save_blocked")
      : t("crud.case_escalation.action.save");

  const handleSaveClick = () => {
    setHasSubmitted(true);
    if (!validation.isValid) {
      return;
    }
    onRequestSave();
  };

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
      // would lay out that single wrapper and nothing else.
      className="max-w-5xl p-0 overflow-hidden"
    >
      <div className="flex max-h-[85vh] w-full flex-col">
        <div className="px-6 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="mb-1 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
              {title}
            </h3>
            {isDirty && (
              <span className="inline-flex items-center rounded-md bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700 ring-1 ring-inset ring-warning-200 dark:bg-warning-500/15 dark:text-warning-300 dark:ring-warning-800">
                {t("crud.case_escalation.form.unsaved")}
              </span>
            )}
          </div>
          <p className="mb-4 pr-10 text-sm text-gray-500 dark:text-gray-400">
            {t("crud.case_escalation.form.scope_hint")}
          </p>

          {/* --------------------------------------------------- setup guide */}
          <section className="mb-5 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-white/[0.03]">
            <button
              type="button"
              id="case-escalation-guide-toggle"
              aria-expanded={isGuideOpen}
              aria-controls="case-escalation-guide-steps"
              onClick={() => setIsGuideOpen(open => !open)}
              className="flex min-h-8 w-full items-center justify-between gap-2 rounded-md text-left focus:outline-hidden focus:ring-3 focus:ring-brand-500/20"
            >
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                {t("crud.case_escalation.form.guide.title")}
              </span>
              <span aria-hidden="true" className="text-xs text-gray-400">
                {isGuideOpen ? "▾" : "▸"}
              </span>
            </button>
            {isGuideOpen && (
              <ol
                id="case-escalation-guide-steps"
                className="mt-1 list-decimal space-y-1 ps-5 text-xs text-gray-600 dark:text-gray-300"
              >
                <li>{t("crud.case_escalation.form.guide.step_scope")}</li>
                <li>{t("crud.case_escalation.form.guide.step_add")}</li>
                <li>{t("crud.case_escalation.form.guide.step_fill")}</li>
                <li>{t("crud.case_escalation.form.guide.step_save")}</li>
              </ol>
            )}
          </section>

          {/* ------------------------------------------------------ the pair */}
          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="case-escalation-draft-type"
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                {t("crud.case_escalation.scope.type")}
              </label>
              <CustomizableSelect
                id="case-escalation-draft-type"
                // Same reason as the template picker: overlay, not in-flow.
                placement="fixed"
                multiple={false}
                options={typeOptions}
                value={selection.typeId}
                disabled={isEdit || isBusy}
                onChange={next => {
                  const chosen = typeof next === "string" ? next : next[0] ?? "";
                  onScopeChange(
                    applyCaseEscalationScopeChange(selection, { typeId: chosen }, scopeIndex)
                  );
                }}
                placeholder={t("crud.case_escalation.scope.type_placeholder")}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="case-escalation-draft-sub-type"
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                {t("crud.case_escalation.scope.sub_type")}
              </label>
              <CustomizableSelect
                id="case-escalation-draft-sub-type"
                placement="fixed"
                multiple={false}
                options={subTypeOptions}
                value={selection.sTypeId}
                disabled={isEdit || isBusy}
                onChange={next => {
                  const chosen = typeof next === "string" ? next : next[0] ?? "";
                  onScopeChange(
                    applyCaseEscalationScopeChange(selection, { sTypeId: chosen }, scopeIndex)
                  );
                }}
                placeholder={t("crud.case_escalation.scope.sub_type_placeholder")}
              />
            </div>
          </div>

          {isEdit && (
            <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.case_escalation.form.pair_locked")}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          <CaseEscalationForm
            levels={levels}
            validation={validation}
            showValidation={hasSubmitted}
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
              onClick={handleSaveClick}
              disabled={isBusy || !isScopeComplete}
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
