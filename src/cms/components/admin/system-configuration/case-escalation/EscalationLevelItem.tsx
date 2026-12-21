// src/cms/case-escalation/components/EscalationLevelItem.tsx
/**
 * One Level in the rule list: a collapsible card.
 *
 * Collapsed, it answers the questions an admin scanning a long configuration asks -
 * which Level, Assign or Escalate, Active or not, how long the SLA is, which
 * template it sends. The summary is the point of the collapse: ten Levels of open
 * forms is unreadable, and a collapsed row that says nothing is worse than no
 * collapse at all.
 *
 * Expanded, it renders `EscalationLevelForm`. Expansion is UI state only and is
 * owned by the list, so it survives a draft edit (the card is keyed by draft
 * position, not by a value that changes while typing).
 *
 * Remove is a DRAFT operation: it never calls the delete API. Saving afterwards
 * omits the level, and `SaveCaseEscalationRule` replaces the group, so that omission
 * is what removes the record on the server.
 */
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { CaseEscalationLevel } from "@/cms/types/caseEscalation";
import type { CaseEscalationIssue } from "@/cms/utils/caseEscalationValidator";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import EscalationLevelForm from "./EscalationLevelForm";

export interface EscalationLevelItemProps {
  idBase: string;
  level: CaseEscalationLevel;
  isExpanded: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onChange: (patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  issues: CaseEscalationIssue[];
  /** Presentation of validation waits for the first Save attempt. */
  showValidation?: boolean;
  /** Resolved template name, or `null` when none is selected / not in the page. */
  templateName: string | null;
  placeholderSource: EmailPlaceholderSource;
  templates: MessageTemplate[];
  isTemplatesLoading: boolean;
  isTemplatesError: boolean;
  templateTotalRecords: number;
  disabled?: boolean;
}

const EscalationLevelItem: React.FC<EscalationLevelItemProps> = ({
  idBase,
  level,
  isExpanded,
  onToggle,
  onRemove,
  onChange,
  issues,
  showValidation = false,
  templateName,
  placeholderSource,
  templates,
  isTemplatesLoading,
  isTemplatesError,
  templateTotalRecords,
  disabled = false
}) => {
  const { t } = useTranslation();

  const levelLabel = t("crud.case_escalation.level", { level: String(level.level) });
  const panelId = `${idBase}-panel`;
  const headerId = `${idBase}-header`;
  const hasErrors = showValidation && issues.length > 0;

  const typeLabel = level.type
    ? t(`crud.case_escalation.type.${level.type}`, { type: level.type })
    : t("crud.case_escalation.type.none");

  return (
    <li
      className={`overflow-hidden rounded-xl border bg-white dark:bg-white/[0.02] ${
        hasErrors
          ? "border-error-300 dark:border-error-700"
          : "border-gray-200 dark:border-gray-700"
      }`}
    >
      <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          id={headerId}
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:hover:bg-white/[0.04]"
        >
          <span
            aria-hidden="true"
            className={`shrink-0 text-gray-400 transition-transform ${isExpanded ? "rotate-90" : ""}`}
          >
            ▸
          </span>

          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-gray-900 dark:text-white">
              {levelLabel}
            </span>

            <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-white/10 dark:text-gray-300">
              {typeLabel}
            </span>

            {/* Status is text, never colour alone. */}
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                level.active
                  ? "bg-success-50 text-success-700 ring-success-200 dark:bg-success-500/15 dark:text-success-300 dark:ring-success-800"
                  : "bg-gray-100 text-gray-600 ring-gray-300 dark:bg-white/10 dark:text-gray-300 dark:ring-gray-700"
              }`}
            >
              {level.active
                ? t("crud.case_escalation.status.active")
                : t("crud.case_escalation.status.inactive")}
            </span>

            <span className="truncate text-xs text-gray-500 dark:text-gray-400">
              {level.sla === null
                ? t("crud.case_escalation.summary.sla_unset")
                : t("crud.case_escalation.summary.sla", { value: String(level.sla) })}
            </span>

            <span className="truncate text-xs text-gray-500 dark:text-gray-400">
              {templateName ?? t("crud.case_escalation.summary.template_none")}
            </span>

            {hasErrors && (
              <span className="inline-flex items-center rounded-md bg-error-50 px-2 py-0.5 text-xs font-medium text-error-700 ring-1 ring-inset ring-error-200 dark:bg-error-500/15 dark:text-error-300 dark:ring-error-800">
                {t("crud.case_escalation.summary.invalid")}
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={onRemove}
          // The Level is in the name: a list of identical "Remove" buttons is
          // useless to a screen-reader user moving through the rows.
          aria-label={t("crud.case_escalation.action.remove_level_label", {
            level: String(level.level)
          })}
          disabled={disabled}
          className="shrink-0 self-start rounded-lg px-3 py-2 text-xs font-medium text-error-600 ring-1 ring-inset ring-error-200 transition hover:bg-error-50 focus:outline-hidden focus:ring-3 focus:ring-error-500/20 disabled:cursor-not-allowed disabled:opacity-50 sm:self-center dark:text-error-400 dark:ring-error-800 dark:hover:bg-error-500/10"
        >
          {t("crud.case_escalation.action.remove_level")}
        </button>
      </div>

      {isExpanded && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headerId}
          className="border-t border-gray-100 p-4 dark:border-gray-800"
        >
          <EscalationLevelForm
            idBase={idBase}
            level={level}
            onChange={onChange}
            issues={issues}
            showValidation={showValidation}
            placeholderSource={placeholderSource}
            templates={templates}
            isTemplatesLoading={isTemplatesLoading}
            isTemplatesError={isTemplatesError}
            templateTotalRecords={templateTotalRecords}
            disabled={disabled}
          />
        </div>
      )}
    </li>
  );
};

export default EscalationLevelItem;
