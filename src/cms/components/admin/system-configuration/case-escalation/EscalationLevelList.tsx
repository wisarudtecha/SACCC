// src/cms/case-escalation/components/EscalationLevelList.tsx
/**
 * The dynamic list of Escalation Levels.
 *
 * There is ONE component for a Level, rendered once per draft entry - there is no
 * "Level 0 card", "Level 1 card" or "Level 2 card". Adding a Level appends it;
 * removing one renumbers the rest (in the hook, via the pure list helpers), and the
 * list keeps track of which cards the admin had open so a removal does not collapse
 * everything they were working on.
 *
 * Expansion is UI state and lives here rather than in the draft, so opening a card
 * can never mark the configuration dirty.
 */
import React, { useCallback, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import {
  MAX_CASE_ESCALATION_LEVELS,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";
import type {
  CaseEscalationIssue,
  CaseEscalationValidationResult
} from "@/cms/utils/caseEscalationValidator";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import EscalationLevelItem from "./EscalationLevelItem";

export interface EscalationLevelListProps {
  levels: CaseEscalationLevel[];
  validation: CaseEscalationValidationResult;
  /** Presentation of validation waits for the first Save attempt. */
  showValidation?: boolean;
  canAddLevel: boolean;
  onAddLevel: () => void;
  onRemoveLevel: (index: number) => void;
  onChangeLevel: (index: number, patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  placeholderSource: EmailPlaceholderSource;
  templates: MessageTemplate[];
  isTemplatesLoading: boolean;
  isTemplatesError: boolean;
  templateTotalRecords: number;
  /** Id of the template per `msgId`, for the collapsed summary. */
  templateNamesById: Map<string, string>;
  disabled?: boolean;
}

/** The issues that belong to one Level. */
const issuesForLevel = (
  issues: CaseEscalationIssue[],
  index: number
): CaseEscalationIssue[] => issues.filter(issue => issue.levelIndex === index);

const EscalationLevelList: React.FC<EscalationLevelListProps> = ({
  levels,
  validation,
  showValidation = false,
  canAddLevel,
  onAddLevel,
  onRemoveLevel,
  onChangeLevel,
  placeholderSource,
  templates,
  isTemplatesLoading,
  isTemplatesError,
  templateTotalRecords,
  templateNamesById,
  disabled = false
}) => {
  const { t } = useTranslation();

  /** No card is open initially; adding a level opens the new one. */
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  const toggle = useCallback((index: number) => {
    setExpandedIndex(current => (current === index ? null : index));
  }, []);

  const handleAdd = useCallback(() => {
    // The new level is appended at `levels.length`; open it so its fields are reachable.
    setExpandedIndex(levels.length);
    onAddLevel();
  }, [levels.length, onAddLevel]);

  /**
   * Remove a Level, and keep the open card pointing at the same CONFIGURATION.
   *
   * Without this, removing Level 0 would leave the panel that belonged to Level 1 open on
   * what is now a different Level - the admin's open card would silently change identity.
   */
  const handleRemove = useCallback(
    (index: number) => {
      setExpandedIndex(current => {
        if (current === null) {
          return null;
        }
        if (current === index) {
          return null;
        }
        return current > index ? current - 1 : current;
      });
      onRemoveLevel(index);
    },
    [onRemoveLevel]
  );

  const overLimit = levels.length > MAX_CASE_ESCALATION_LEVELS;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
            {t("crud.case_escalation.levels.title")}
          </h4>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("crud.case_escalation.levels.count", {
              count: String(levels.length),
              max: String(MAX_CASE_ESCALATION_LEVELS)
            })}
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={handleAdd}
          disabled={disabled || !canAddLevel}
          startIcon={<span aria-hidden="true">+</span>}
          title={
            canAddLevel
              ? t("crud.case_escalation.action.add_level")
              : t("crud.case_escalation.action.add_level_limit", {
                  max: String(MAX_CASE_ESCALATION_LEVELS)
                })
          }
        >
          {t("crud.case_escalation.action.add_level")}
        </Button>
      </div>

      {overLimit && (
        <div
          role="alert"
          className="rounded-lg border border-error-300 bg-error-50 p-3 text-sm text-error-800 dark:border-error-700 dark:bg-error-500/15 dark:text-error-200"
        >
          {t("crud.case_escalation.levels.over_limit", {
            count: String(levels.length),
            max: String(MAX_CASE_ESCALATION_LEVELS)
          })}
        </div>
      )}

      {levels.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {t("crud.case_escalation.levels.empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {levels.map((level, index) => (
            // Keyed by draft position: the Level number IS the position (renumbered
            // by the pure helpers on every structural change), and a stable key is
            // what keeps an open card open while the admin types in it.
            <EscalationLevelItem
              key={`level-${index}`}
              idBase={`case-escalation-level-${index}`}
              level={level}
              isExpanded={expandedIndex === index}
              onToggle={() => toggle(index)}
              onRemove={() => handleRemove(index)}
              onChange={patch => onChangeLevel(index, patch)}
              issues={issuesForLevel(validation.errors, index)}
              showValidation={showValidation}
              assignTakenElsewhere={levels.some(
                (candidate, candidateIndex) =>
                  candidateIndex !== index && candidate.type === "assign"
              )}
              templateName={
                level.msgId ? templateNamesById.get(level.msgId) ?? null : null
              }
              placeholderSource={placeholderSource}
              templates={templates}
              isTemplatesLoading={isTemplatesLoading}
              isTemplatesError={isTemplatesError}
              templateTotalRecords={templateTotalRecords}
              disabled={disabled}
            />
          ))}
        </ul>
      )}
    </div>
  );
};

export default EscalationLevelList;
