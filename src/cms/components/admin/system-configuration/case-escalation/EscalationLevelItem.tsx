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
import {
  EscalationLevelMeta,
  EscalationLevelTypeBadge
} from "./EscalationLevelMeta";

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
  /** Another level already holds the single Assign rule, so Assign is unavailable. */
  assignTakenElsewhere?: boolean;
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
  assignTakenElsewhere = false,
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
            <EscalationLevelTypeBadge level={level} />

            {!isExpanded && (
              <EscalationLevelMeta
                level={level}
                templateName={templateName}
                showInvalid={hasErrors}
              />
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
            assignTakenElsewhere={assignTakenElsewhere}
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
