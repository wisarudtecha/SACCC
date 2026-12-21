// src/cms/case-escalation/components/EscalationLevelForm.tsx
/**
 * The editable fields of ONE Escalation Level.
 *
 * The Level NUMBER is not editable here and never becomes an input: the frontend
 * assigns it from draft order (see `caseEscalationLevel.ts`). It is displayed so an
 * admin can point at "Level 2" when talking to a colleague.
 *
 * Every field is reported upward through one `onChange(patch)`. This component owns
 * no configuration state of its own - the draft is single-sourced in the hook - so
 * two Levels can never disagree about which one is being edited, and a re-render
 * caused by another Level cannot reset this one.
 *
 * Rule Type is a RADIO GROUP over the two kinds the API uses, because there are only
 * two and showing both makes the choice obvious. A stored value outside that set is
 * shown as a checked, unpickable option, so opening the record shows what it holds
 * instead of silently displaying a supported type it does not have.
 */
import React, { useState } from "react";
import Input from "@/core/components/form/input/InputField";
import Radio from "@/core/components/form/input/Radio";
import Switch from "@/core/components/form/switch/Switch";
import { EyeIcon } from "@/core/icons";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  CASE_ESCALATION_TYPES,
  isCaseEscalationType,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";
import type { CaseEscalationIssue } from "@/cms/utils/caseEscalationValidator";
import { describeCaseEscalationIssue } from "@/cms/utils/caseEscalationMessages";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import EscalationSubjectInput from "./EscalationSubjectInput";
import EscalationRecipientInput from "./EscalationRecipientInput";
import EscalationTemplateSelect from "./EscalationTemplateSelect";
import EscalationPreviewModal from "./EscalationPreviewModal";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";

export interface EscalationLevelFormProps {
  /** Stable id base for this Level's fields. */
  idBase: string;
  level: CaseEscalationLevel;
  onChange: (patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  /** Validation issues belonging to THIS Level. */
  issues: CaseEscalationIssue[];
  /** Presentation of validation waits for the first Save attempt. */
  showValidation?: boolean;
  placeholderSource: EmailPlaceholderSource;
  templates: MessageTemplate[];
  isTemplatesLoading: boolean;
  isTemplatesError: boolean;
  templateTotalRecords: number;
  disabled?: boolean;
}

const EscalationLevelForm: React.FC<EscalationLevelFormProps> = ({
  idBase,
  level,
  onChange,
  issues,
  showValidation = false,
  placeholderSource,
  templates,
  isTemplatesLoading,
  isTemplatesError,
  templateTotalRecords,
  disabled = false
}) => {
  const { t } = useTranslation();

  const levelLabel = t("crud.case_escalation.level", { level: String(level.level) });

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const placeholderLabels = useEscalationPlaceholderLabels(placeholderSource);
  const selectedTemplate = templates.find(template => template.id === level.msgId) ?? null;

  const hasIssue = (field: CaseEscalationIssue["field"]): boolean =>
    showValidation && issues.some(issue => issue.field === field);

  const slaText = level.sla === null ? "" : String(level.sla);

  const handleSlaChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      // "Not supplied". The input is optional in `CaseEscalationRuleLevelInput`, so
      // this is a legitimate state, not an error.
      onChange({ sla: null });
      return;
    }
    // Not clamped and not rounded: a decimal or a negative number must reach the
    // validator so the admin is told it is invalid, instead of being silently
    // rewritten to something that happens to be valid.
    onChange({ sla: Number(trimmed) });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* ---------------------------------------------------------- identity row */}
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
          {t("crud.case_escalation.field.level.label")}
        </span>
        <div className="flex h-11 items-center">
          <span className="inline-flex items-center rounded-md bg-brand-50 px-2.5 py-1 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-800">
            {levelLabel}
          </span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.field.level.hint")}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        {/*
          A RADIO GROUP, not a select: there are exactly two kinds, and showing both
          makes the choice (and the fact that a level other than 0 may be Assign)
          visible without opening anything. Changing it never touches the level number.
        */}
        <fieldset
          id={`${idBase}-type`}
          className={`min-w-0 rounded-lg border-0 p-0 ${
            hasIssue("type") ? "ring-1 ring-error-500" : ""
          }`}
        >
          <legend className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">
            {t("crud.case_escalation.field.type.label")}
          </legend>

          <div className="flex h-11 flex-wrap items-center gap-5">
            {CASE_ESCALATION_TYPES.map(type => (
              <Radio
                key={type}
                id={`${idBase}-type-${type}`}
                name={`${idBase}-type`}
                value={type}
                checked={level.type === type}
                label={t(`crud.case_escalation.type.${type}`)}
                onChange={next => onChange({ type: next })}
                disabled={disabled}
              />
            ))}

            {/* A stored value outside the supported set is shown, checked and
                unpickable: the admin can see what the record holds and cannot save it
                back without choosing a real kind (the validator refuses it too). */}
            {!isCaseEscalationType(level.type) && (
              <Radio
                id={`${idBase}-type-unsupported`}
                name={`${idBase}-type`}
                value={level.type}
                checked
                label={t("crud.case_escalation.type.unsupported", { type: level.type })}
                onChange={() => {}}
                disabled
              />
            )}
          </div>
        </fieldset>

        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.field.type.hint")}
        </p>
      </div>

      {/* -------------------------------------------------------------- subject */}
      <div className="lg:col-span-2">
        <EscalationSubjectInput
          id={`${idBase}-subject`}
          label={`${levelLabel} — ${t("crud.case_escalation.field.subject.label")}`}
          value={level.subject}
          onChange={subject => onChange({ subject })}
          source={placeholderSource}
          disabled={disabled}
          hasError={hasIssue("subject")}
        />
      </div>

      {/* ----------------------------------------------------------- recipients */}
      {(["to", "cc", "bcc"] as const).map(field => (
        <div key={field} className="lg:col-span-2">
          <EscalationRecipientInput
            id={`${idBase}-${field}`}
            label={`${levelLabel} — ${t(`crud.case_escalation.field.recipients.${field}.label`)}`}
            value={level[field]}
            onChange={next => onChange({ [field]: next })}
            disabled={disabled}
            hasError={hasIssue(field)}
            hint={t(`crud.case_escalation.field.recipients.${field}.hint`)}
          />
        </div>
      ))}

      {/* ------------------------------------------------------------------ SLA */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${idBase}-sla`}
          className="text-sm font-medium text-gray-700 dark:text-gray-200"
        >
          {t("crud.case_escalation.field.sla.label")}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id={`${idBase}-sla`}
            type="number"
            min="0"
            step={1}
            value={slaText}
            disabled={disabled}
            error={hasIssue("sla")}
            onChange={event => handleSlaChange(event.target.value)}
            wrapperClassName="w-full"
          />
          <span className="shrink-0 text-sm text-gray-500 dark:text-gray-400">
            {t("crud.case_escalation.field.sla.unit")}
          </span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.field.sla.hint")}
        </p>
      </div>

      {/* ------------------------------------------------------------- template */}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {t("crud.case_escalation.field.template.label")}
          </span>
          {/* The preview opens for THIS level, with the subject and the chosen
              template's body substituted with sample values. */}
          <Button
            variant="outline-info"
            size="xxs"
            onClick={() => setIsPreviewOpen(true)}
            startIcon={<EyeIcon className="h-3.5 w-3.5 fill-current" />}
          >
            {t("crud.case_escalation.action.preview")}
          </Button>
        </div>

        <EscalationTemplateSelect
          id={`${idBase}-template`}
          value={level.msgId}
          onChange={msgId => onChange({ msgId })}
          templates={templates}
          isLoading={isTemplatesLoading}
          isError={isTemplatesError}
          totalRecords={templateTotalRecords}
          disabled={disabled}
          hasError={hasIssue("msgId")}
        />
      </div>

      <EscalationPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        levelLabel={levelLabel}
        subject={level.subject}
        labels={placeholderLabels}
        templateBody={selectedTemplate?.body ?? null}
        noTemplateLabel={t("crud.case_escalation.preview.no_template")}
      />

      {/* -------------------------------------------------------------- active */}
      <div className="flex flex-col gap-1 lg:col-span-2">
        <Switch
          label={t("crud.case_escalation.field.active.label")}
          checked={level.active}
          onChange={active => onChange({ active })}
          disabled={disabled}
        />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {level.active
            ? t("crud.case_escalation.field.active.hint_on")
            : t("crud.case_escalation.field.active.hint_off")}
        </p>
      </div>

      {/* ------------------------------------------------------ level messages */}
      {showValidation && issues.length > 0 && (
        <ul className="lg:col-span-2 flex flex-col gap-1" aria-live="polite">
          {issues.map((issue, position) => (
            <li
              key={`${issue.code}-${issue.field ?? "level"}-${position}`}
              className="flex items-start gap-1.5 text-xs text-error-500"
            >
              <span aria-hidden="true">•</span>
              <span>{describeCaseEscalationIssue(issue, t)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default EscalationLevelForm;
