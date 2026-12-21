// src/cms/case-escalation/components/EscalationLevelMeta.tsx
/**
 * The shared Level summary used by the Create/Edit cards and the View dialog.
 *
 * Both surfaces must read the same: a prominent type badge (`Assign` or
 * `Escalation Level N`) and an understated meta row (status, SLA, template, and an
 * optional validation badge). The meta row is shown only while a card is COLLAPSED;
 * expanding a Level hides it so the editable fields own the card.
 */
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { CaseEscalationLevel } from "@/cms/types/caseEscalation";

const resolveEscalationLevelHeading = (
  level: CaseEscalationLevel,
  t: (key: string, params?: Record<string, string>) => string
): string =>
  level.type === "assign"
    ? t("crud.case_escalation.header.assign")
    : level.type === "escalate"
      ? t("crud.case_escalation.header.escalation", { level: String(level.level) })
      : level.type
        ? t("crud.case_escalation.type.unsupported", { type: level.type })
        : t("crud.case_escalation.type.none");

export const EscalationLevelTypeBadge: React.FC<{ level: CaseEscalationLevel }> = ({
  level
}) => {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center rounded-md bg-brand-50 px-2.5 py-1 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-800">
      {resolveEscalationLevelHeading(level, t)}
    </span>
  );
};

export const EscalationLevelMeta: React.FC<{
  level: CaseEscalationLevel;
  templateName: string | null;
  showInvalid?: boolean;
}> = ({ level, templateName, showInvalid = false }) => {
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

export default EscalationLevelMeta;
