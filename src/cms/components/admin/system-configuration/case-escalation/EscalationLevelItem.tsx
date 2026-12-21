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

const LevelMeta: React.FC<{
  level: CaseEscalationLevel;
  templateName: string | null;
  showInvalid: boolean;
}> = ({ level, templateName, showInvalid }) => {
  const { t } = useTranslation();

  return (
    <>
      {/* Status is text plus a small dot, never colour alone; kept understated so
          the rule type stays the dominant label in the card. */}
      <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-gray-500 dark:text-gray-400">
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            level.active ? "bg-success-500" : "bg-gray-400 dark:bg-gray-500"
          }`}
        />
        {level.active
          ? t("crud.case_escalation.status.active")
          : t("crud.case_escalation.status.inactive")}
      </span>

      <span className="truncate text-xs font-normal text-gray-500 dark:text-gray-400">
        {level.sla === null
          ? t("crud.case_escalation.summary.sla_unset")
          : t("crud.case_escalation.summary.sla", { value: String(level.sla) })}
      </span>

      <span className="truncate text-xs font-normal text-gray-500 dark:text-gray-400">
        {templateName ?? t("crud.case_escalation.summary.template_none")}
      </span>

      {showInvalid && (
        <span className="inline-flex items-center rounded-md bg-error-50 px-1.5 py-0.5 text-[11px] font-medium text-error-700 ring-1 ring-inset ring-error-200 dark:bg-error-500/15 dark:text-error-300 dark:ring-error-800">
          {t("crud.case_escalation.summary.invalid")}
        </span>
      )}
    </>
  );
};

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

  const panelId = `${idBase}-panel`;
  const headerId = `${idBase}-header`;
  const hasErrors = showValidation && issues.length > 0;

  const typeLabel =
    level.type === "assign"
      ? t("crud.case_escalation.header.assign")
      : level.type === "escalate"
        ? t("crud.case_escalation.header.escalation", { level: String(level.level) })
        : level.type
          ? t("crud.case_escalation.type.unsupported", { type: level.type })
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
            <span className="inline-flex items-center rounded-md bg-brand-50 px-2.5 py-1 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-800">
              {typeLabel}
            </span>

            {!isExpanded && (
              <LevelMeta level={level} templateName={templateName} showInvalid={hasErrors} />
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
          className="shrink-0 self-start rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-500 transition hover:bg-gray-100 hover:text-error-600 focus:outline-hidden focus:ring-3 focus:ring-error-500/20 disabled:cursor-not-allowed disabled:opacity-50 sm:self-center dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-error-400"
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

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3 dark:border-gray-800">
            <LevelMeta level={level} templateName={templateName} showInvalid={hasErrors} />
          </div>
        </div>
      )}
    </li>
  );
};

export default EscalationLevelItem;
