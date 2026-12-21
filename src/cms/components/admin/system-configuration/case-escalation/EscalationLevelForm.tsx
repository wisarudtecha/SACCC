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
import React, { useEffect, useMemo, useState } from "react";
import Input from "@/core/components/form/input/InputField";
import Radio from "@/core/components/form/input/Radio";
import Switch from "@/core/components/form/switch/Switch";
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
import EscalationLevelPreview from "./EscalationLevelPreview";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";
import { createPreviewTokenResolver } from "@/core/utils/messageTemplatePreview";

export interface EscalationLevelFormProps {
  /** Stable id base for this Level's fields. */
  idBase: string;
  level: CaseEscalationLevel;
  onChange: (patch: Partial<Omit<CaseEscalationLevel, "level">>) => void;
  /** Validation issues belonging to THIS Level. */
  issues: CaseEscalationIssue[];
  /** Presentation of validation waits for the first Save attempt. */
  showValidation?: boolean;
  /** Another level already holds the single Assign rule. */
  assignTakenElsewhere?: boolean;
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
  assignTakenElsewhere = false,
  placeholderSource,
  templates,
  isTemplatesLoading,
  isTemplatesError,
  templateTotalRecords,
  disabled = false
}) => {
  const { t } = useTranslation();

  const [isPreviewOpen, setIsPreviewOpen] = useState(true);
  const [openOptional, setOpenOptional] = useState({ cc: false, bcc: false });
  const placeholderLabels = useEscalationPlaceholderLabels(placeholderSource);
  const resolvePreviewToken = useMemo(
    () => createPreviewTokenResolver(placeholderLabels),
    [placeholderLabels]
  );
  const selectedTemplate = templates.find(template => template.id === level.msgId) ?? null;

  const hasIssue = (field: CaseEscalationIssue["field"]): boolean =>
    showValidation && issues.some(issue => issue.field === field);

  const hasCcIssue = hasIssue("cc");
  const hasBccIssue = hasIssue("bcc");

  useEffect(() => {
    if (!hasCcIssue && !hasBccIssue) {
      return;
    }
    setOpenOptional(previous => {
      const next = {
        cc: previous.cc || hasCcIssue,
        bcc: previous.bcc || hasBccIssue
      };
      return next.cc === previous.cc && next.bcc === previous.bcc ? previous : next;
    });
  }, [hasCcIssue, hasBccIssue]);

  // The template review only exists once a Message Template has been chosen; a new
  // or cleared template field must not show an empty review. Selecting a template
  // again re-opens the preview.
  useEffect(() => {
    if (level.msgId) {
      setIsPreviewOpen(true);
    }
  }, [level.msgId]);

  const toggleOptional = (field: "cc" | "bcc") => {
    setOpenOptional(previous => ({ ...previous, [field]: !previous[field] }));
  };

  const otherRecipientsFor = (current: "to" | "cc" | "bcc") =>
    (["to", "cc", "bcc"] as const)
      .filter(field => field !== current)
      .map(field => ({
        label: t(`crud.case_escalation.field.recipients.${field}.label`),
        values: level[field]
      }));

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
      {/* ------------------------------------------------------------------ type */}
      <div className="flex flex-col gap-1 lg:col-span-2">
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
                // Only one Assign rule is allowed per configuration; a level can
                // become Assign only after the existing Assign is changed to Escalation.
                disabled={disabled || (type === "assign" && assignTakenElsewhere)}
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
        {assignTakenElsewhere && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("crud.case_escalation.field.type.assign_taken_hint")}
          </p>
        )}
      </div>

      {/* -------------------------------------------------------------- subject */}
      <div className="lg:col-span-2">
        <EscalationSubjectInput
          id={`${idBase}-subject`}
          label={t("crud.case_escalation.field.subject.label")}
          value={level.subject}
          onChange={subject => onChange({ subject })}
          source={placeholderSource}
          disabled={disabled}
          hasError={hasIssue("subject")}
        />
      </div>

      {/* ----------------------------------------------------------- recipients */}
      <div className="lg:col-span-2">
        <EscalationRecipientInput
          id={`${idBase}-to`}
          label={t("crud.case_escalation.field.recipients.to.label")}
          value={level.to}
          onChange={next => onChange({ to: next })}
          disabled={disabled}
          hasError={hasIssue("to")}
          hint={t("crud.case_escalation.field.recipients.to.hint")}
          otherRecipients={otherRecipientsFor("to")}
        />
      </div>

      {/*
        Cc and Bcc are optional and start collapsed. A collapsed section that owns
        addresses still shows their count, and Submit opens a section whose addresses
        the validator rejected so the message is not hidden inside a closed disclosure.
      */}
      {(["cc", "bcc"] as const).map(field => {
        const isOpen = openOptional[field];
        const panelId = `${idBase}-${field}-panel`;
        const count = level[field].length;
        return (
          <div
            key={field}
            className="lg:col-span-2 rounded-lg border border-gray-200 dark:border-gray-700"
          >
            <button
              type="button"
              id={`${idBase}-${field}-toggle`}
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggleOptional(field)}
              className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-200 dark:hover:bg-white/[0.04]"
            >
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="text-xs text-gray-400">
                  {isOpen ? "▾" : "▸"}
                </span>
                {t(`crud.case_escalation.field.recipients.${field}.label`)}
                {count > 0 && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-normal text-gray-600 dark:bg-white/10 dark:text-gray-300">
                    {t("crud.case_escalation.field.recipients.count", {
                      count: String(count)
                    })}
                  </span>
                )}
              </span>
            </button>

            {isOpen && (
              <div
                id={panelId}
                className="border-t border-gray-100 px-3 pb-3 pt-2 dark:border-gray-800"
              >
                <EscalationRecipientInput
                  id={`${idBase}-${field}`}
                  label={t(`crud.case_escalation.field.recipients.${field}.label`)}
                  value={level[field]}
                  onChange={next => onChange({ [field]: next })}
                  disabled={disabled}
                  hasError={hasIssue(field)}
                  hint={t(`crud.case_escalation.field.recipients.${field}.hint`)}
                  hideLabel
                  otherRecipients={otherRecipientsFor(field)}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* ------------------------------------------------------------- template */}
      <div className="flex flex-col gap-1 lg:col-span-2">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
          {t("crud.case_escalation.field.template.label")}
        </span>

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
          resolvePreviewToken={resolvePreviewToken}
          hideSelectedPreview
        />

        {/* The preview sits directly under the Message Template picker and shows
            the same Subject + Message result the Preview modal used to show, using
            sample values. It stays hidden until a template is selected, and only
            the Hide Preview toggle controls it. */}
        {level.msgId && (
          <div
            id={`${idBase}-preview`}
            className="mt-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h5 className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("crud.case_escalation.preview.inline_title")}
              </h5>
              <button
                type="button"
                aria-expanded={isPreviewOpen}
                aria-controls={`${idBase}-preview-content`}
                onClick={() => setIsPreviewOpen(open => !open)}
                className="rounded-md px-2 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300 dark:hover:bg-white/[0.06]"
              >
                {isPreviewOpen ? t("common.hide_preview") : t("common.show_preview")}
              </button>
            </div>
            {isPreviewOpen && (
              <div id={`${idBase}-preview-content`}>
                <EscalationLevelPreview
                  subject={level.subject}
                  labels={placeholderLabels}
                  templateBody={selectedTemplate?.body ?? null}
                  noTemplateLabel={t("crud.case_escalation.preview.no_template")}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* -------------------------------------------------------------- active */}
      <div className="flex flex-col gap-1">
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

      {/* ------------------------------------------------------------------ SLA */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label
            htmlFor={`${idBase}-sla`}
            className="text-sm font-medium text-gray-700 dark:text-gray-200"
          >
            {t("crud.case_escalation.field.sla.label")}
          </label>
          <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-normal text-gray-600 dark:bg-white/10 dark:text-gray-300">
            {t("crud.case_escalation.field.sla.optional")}
          </span>
        </div>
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
