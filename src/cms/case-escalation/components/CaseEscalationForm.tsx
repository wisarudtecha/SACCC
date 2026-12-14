// src/cms/case-escalation/components/CaseEscalationForm.tsx
/**
 * The Configuration editor: the scope it belongs to, the dynamic rule list, and the
 * validation messages.
 *
 * It is the BODY of `CaseEscalationFormModal`. The card chrome, the title and the
 * actions (Save / Cancel / Delete) belong to the modal, so this component stays about
 * the rules themselves and the screen keeps one place that decides when a write is
 * allowed to happen.
 *
 * The scope is shown and stays visible while editing, because a Configuration only
 * means anything in relation to the Case Type and Sub-Type it belongs to - and Save
 * identifies the group by that pair, not by anything on this form.
 *
 * Two layers of validation are shown and only one of them blocks:
 *   - ERRORS   (red)   refuse Save. Rendered here for group-level rules (no rule at
 *                      all, no Assign rule, over the limit, level numbering) and inside
 *                      each Level card for that Level's own fields.
 *   - WARNINGS (amber) never block. There is exactly one: a configuration whose only
 *                      Assign rule is inactive may be saved, and saying so without
 *                      refusing is the difference between a hint and a wall.
 *
 * DELIBERATELY NOT A `<form>` ELEMENT. The shared `Button` renders a bare `<button>`,
 * i.e. `type="submit"`, and this editor has several buttons that must not submit (add
 * a level, remove a level, the placeholder trigger). It also lives inside a `Modal`,
 * where an Enter keypress must not be able to save a whole configuration by accident
 * - the modal footer's Save is the only path, and it opens a confirmation.
 */
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import type {
  CaseEscalationLevel,
  CaseEscalationScope
} from "@/cms/case-escalation/types/caseEscalation.types";
import type { CaseEscalationValidationResult } from "@/cms/case-escalation/utils/caseEscalationValidator";
import { describeCaseEscalationIssue } from "@/cms/case-escalation/utils/caseEscalationMessages";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import EscalationLevelList from "@/cms/case-escalation/components/EscalationLevelList";

export interface CaseEscalationFormProps {
  scope: CaseEscalationScope;
  /** Labels for the scope, for the header. */
  typeLabel: string;
  subTypeLabel: string;
  /** The stored group being edited, or `null` for a new Configuration. */
  selectedGroupId: string | null;
  levels: CaseEscalationLevel[];
  validation: CaseEscalationValidationResult;
  isDirty: boolean;
  canAddLevel: boolean;
  /** A save or a delete is in flight: every control in here is disabled. */
  isBusy: boolean;
  isDetailLoading: boolean;
  isDetailError: boolean;
  onRefreshDetail: () => void;
  onAddLevel: () => void;
  onRemoveLevel: (index: number) => void;
  onChangeLevel: (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  placeholderSource: EmailPlaceholderSource;
  templates: MessageTemplate[];
  isTemplatesLoading: boolean;
  isTemplatesError: boolean;
  templateTotalRecords: number;
  templateNamesById: Map<string, string>;
  /** True when the template list the pickers share is not fully loaded yet. */
  templateHasMore: boolean;
  onShowMoreTemplates: () => void;
}

const CaseEscalationForm: React.FC<CaseEscalationFormProps> = ({
  scope,
  typeLabel,
  subTypeLabel,
  selectedGroupId,
  levels,
  validation,
  isDirty,
  canAddLevel,
  isBusy,
  isDetailLoading,
  isDetailError,
  onRefreshDetail,
  onAddLevel,
  onRemoveLevel,
  onChangeLevel,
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

  const groupIssues = validation.errors.filter(issue => issue.levelIndex === undefined);
  const levelIssuesCount = validation.errors.length - groupIssues.length;

  return (
    <div className="flex flex-col gap-4">
      {/* ------------------------------------------------------------ scope meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/[0.03]">
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
          <div className="flex gap-1">
            <dt className="font-medium">{t("crud.case_escalation.scope.type")}:</dt>
            <dd>{typeLabel}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium">{t("crud.case_escalation.scope.sub_type")}:</dt>
            <dd>{subTypeLabel}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium">{t("crud.case_escalation.scope.ids")}:</dt>
            <dd className="font-mono">
              {scope.typeId.slice(0, 8)} / {scope.sTypeId.slice(0, 8)}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium">{t("crud.case_escalation.form.group")}:</dt>
            <dd className="font-mono">
              {selectedGroupId
                ? selectedGroupId.slice(0, 8)
                : t("crud.case_escalation.form.new")}
            </dd>
          </div>
        </dl>

        {isDirty && (
          <span className="inline-flex items-center rounded-md bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700 ring-1 ring-inset ring-warning-200 dark:bg-warning-500/15 dark:text-warning-300 dark:ring-warning-800">
            {t("crud.case_escalation.form.unsaved")}
          </span>
        )}
      </div>

      {/* ---------------------------------------------------- detail read failure */}
      {isDetailError && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-error-300 bg-error-50 p-3 dark:border-error-700 dark:bg-error-500/15">
          <p role="alert" className="text-sm text-error-800 dark:text-error-200">
            {t("crud.case_escalation.form.detail_error")}
          </p>
          <Button variant="outline" size="xs" onClick={onRefreshDetail}>
            {t("common.retry")}
          </Button>
        </div>
      )}

      {/* -------------------------------------------------------------- messages */}
      {groupIssues.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-error-300 bg-error-50 p-3 dark:border-error-700 dark:bg-error-500/15"
        >
          <ul className="flex flex-col gap-1">
            {groupIssues.map((issue, position) => (
              <li
                key={`${issue.code}-${position}`}
                className="flex items-start gap-1.5 text-sm text-error-800 dark:text-error-200"
              >
                <span aria-hidden="true">•</span>
                <span>{describeCaseEscalationIssue(issue, t)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {levelIssuesCount > 0 && (
        <p role="alert" className="text-sm text-error-600 dark:text-error-400">
          {t("crud.case_escalation.form.level_errors", {
            count: String(levelIssuesCount)
          })}
        </p>
      )}

      {validation.warnings.map((warning, position) => (
        <div
          key={`${warning.code}-${position}`}
          role="status"
          className="rounded-lg border border-warning-300 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-700 dark:bg-warning-500/15 dark:text-warning-200"
        >
          {describeCaseEscalationIssue(warning, t)}
        </div>
      ))}

      {/* ------------------------------------------------------------- the rules */}
      {isDetailLoading && levels.length === 0 ? (
        <p role="status" className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.form.loading")}
        </p>
      ) : (
        <>
          {/* The Email Template list is paginated and SHARED by every level, so its
              paging control lives here once rather than beside each of up to ten
              pickers - and pressing it grows the list every level sees. */}
          {templateHasMore && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
              <p className="text-xs text-gray-600 dark:text-gray-300">
                {t("crud.case_escalation.field.template.partial", {
                  shown: String(templates.length),
                  total: String(templateTotalRecords)
                })}
              </p>
              <Button variant="outline" size="xs" onClick={onShowMoreTemplates}>
                {t("crud.case_escalation.field.template.load_more")}
              </Button>
            </div>
          )}

          <EscalationLevelList
            levels={levels}
            validation={validation}
            canAddLevel={canAddLevel}
            onAddLevel={onAddLevel}
            onRemoveLevel={onRemoveLevel}
            onChangeLevel={onChangeLevel}
            placeholderSource={placeholderSource}
            templates={templates}
            isTemplatesLoading={isTemplatesLoading}
            isTemplatesError={isTemplatesError}
            templateTotalRecords={templateTotalRecords}
            templateNamesById={templateNamesById}
            disabled={isBusy}
          />
        </>
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t("crud.case_escalation.form.save_hint")}
      </p>
    </div>
  );
};

export default CaseEscalationForm;
