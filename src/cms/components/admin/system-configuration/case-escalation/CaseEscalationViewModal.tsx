// src/cms/case-escalation/components/CaseEscalationViewModal.tsx
/**
 * Read-only inspection of one Configuration, re-read from the backend on open
 * (`GetCaseEscalationRuleById`) so the dialog shows the current record rather than a
 * possibly stale list row - the same contract `MessageTemplateViewModal` follows.
 *
 * It shows what the list cannot: every Level of the group. Two things it deliberately
 * does NOT show, because neither is meaningful to an admin:
 *   - the group's id (the Type / Sub-Type is the identity a person recognises);
 *   - a raw `{{key}}`: each Level renders through `EscalationLevelPreview`, which
 *     substitutes a demo value in the subject and re-emits only allowlisted elements for
 *     the template body.
 */
import React from "react";
import { Modal } from "@/core/components/ui/modal";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useGetCaseEscalationRulesByGroupIdQuery } from "@/cms/store/api/caseEscalationApi";
import type { CaseEscalationGroup } from "@/cms/types/caseEscalation";
import {
  mapCaseEscalationResponse,
  mapCaseEscalationToDraft
} from "@/cms/utils/caseEscalationMapper";
import {
  readCaseEscalationSubTypeName,
  readCaseEscalationTypeName,
  type CaseEscalationScopeIndex
} from "@/cms/utils/caseEscalationScope";
import EscalationLevelPreview from "./EscalationLevelPreview";
import { useEscalationPlaceholderLabels } from "@/cms/hooks/useEscalationPlaceholderLabels";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { MessageTemplate } from "@/core/types/messageTemplate";

export interface CaseEscalationViewModalProps {
  /** The configuration to show, or `null` when the dialog is closed. */
  group: CaseEscalationGroup | null;
  onClose: () => void;
  onEdit: (group: CaseEscalationGroup) => void;
  scopeIndex: CaseEscalationScopeIndex;
  isThai: boolean;
  templates: MessageTemplate[];
  templateNamesById: Map<string, string>;
  placeholderSource: EmailPlaceholderSource;
}

const CaseEscalationViewModal: React.FC<CaseEscalationViewModalProps> = ({
  group,
  onClose,
  onEdit,
  scopeIndex,
  isThai,
  templates,
  templateNamesById,
  placeholderSource
}) => {
  const { t } = useTranslation();
  const labels = useEscalationPlaceholderLabels(placeholderSource);

  // `currentData`, not `data`: an arg-scoped read. `data` is "the last success this hook
  // ever saw", so opening a second group would show the first one's levels until the new
  // request succeeded.
  const {
    currentData: detail,
    isLoading,
    isError,
    refetch
  } = useGetCaseEscalationRulesByGroupIdQuery(group?.groupId ?? "", {
    skip: !group
  });

  const levels = group
    ? mapCaseEscalationToDraft(mapCaseEscalationResponse(detail?.data))
    : [];

  const typeName = group ? readCaseEscalationTypeName(scopeIndex, group.typeId, isThai) : "";
  const subTypeName = group
    ? readCaseEscalationSubTypeName(scopeIndex, group.sTypeId, isThai)
    : "";

  return (
    <Modal
      isOpen={Boolean(group)}
      onClose={onClose}
      className="max-w-3xl p-6 max-h-[85vh] overflow-y-auto"
    >
      <h3 className="mb-1 pr-10 text-lg font-semibold text-gray-900 dark:text-white">
        {t("crud.case_escalation.view.title")}
      </h3>
      <p className="mb-5 pr-10 text-sm text-gray-500 dark:text-gray-400">
        {t("crud.case_escalation.form.subtitle", { type: typeName, subType: subTypeName })}
      </p>

      {isLoading ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.form.loading")}
        </p>
      ) : isError ? (
        <div className="py-10 text-center">
          <p className="mb-4 text-red-500 dark:text-red-400">
            {t("crud.case_escalation.form.detail_error")}
          </p>
          <Button onClick={() => void refetch()} variant="primary">
            {t("common.retry")}
          </Button>
        </div>
      ) : levels.length === 0 ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.view.no_levels")}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {levels.map(level => {
            const levelLabel = t("crud.case_escalation.level", { level: String(level.level) });
            const template = templates.find(candidate => candidate.id === level.msgId) ?? null;
            const templateName = level.msgId
              ? templateNamesById.get(level.msgId) ?? level.msgId
              : t("crud.case_escalation.list.template_none");

            return (
              <li
                key={level.level}
                className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                    {levelLabel}
                  </h4>
                  <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-white/10 dark:text-gray-300">
                    {level.type
                      ? t(`crud.case_escalation.type.${level.type}`, { type: level.type })
                      : t("crud.case_escalation.type.none")}
                  </span>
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
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {t("crud.case_escalation.view.sla", {
                      value: String(level.sla ?? 0)
                    })}
                  </span>
                </div>

                <dl className="mb-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div className="flex gap-1">
                    <dt className="font-medium text-gray-600 dark:text-gray-400">
                      {t("crud.case_escalation.field.recipients.to.label")}:
                    </dt>
                    <dd className="min-w-0 break-words text-gray-800 dark:text-gray-200">
                      {level.to.length > 0 ? level.to.join(", ") : "-"}
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="font-medium text-gray-600 dark:text-gray-400">
                      {t("crud.case_escalation.field.recipients.cc.label")}:
                    </dt>
                    <dd className="min-w-0 break-words text-gray-800 dark:text-gray-200">
                      {level.cc.length > 0 ? level.cc.join(", ") : "-"}
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="font-medium text-gray-600 dark:text-gray-400">
                      {t("crud.case_escalation.field.recipients.bcc.label")}:
                    </dt>
                    <dd className="min-w-0 break-words text-gray-800 dark:text-gray-200">
                      {level.bcc.length > 0 ? level.bcc.join(", ") : "-"}
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="font-medium text-gray-600 dark:text-gray-400">
                      {t("crud.case_escalation.field.template.label")}:
                    </dt>
                    <dd className="min-w-0 break-words text-gray-800 dark:text-gray-200">
                      {templateName}
                    </dd>
                  </div>
                </dl>

                <EscalationLevelPreview
                  subject={level.subject}
                  labels={labels}
                  templateBody={template?.body ?? null}
                  noTemplateLabel={t("crud.case_escalation.preview.no_template")}
                />
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-4 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
        <Button
          onClick={() => group && onEdit(group)}
          variant="primary"
          disabled={!group}
        >
          {t("crud.case_escalation.action.edit")}
        </Button>
        <Button onClick={onClose} variant="outline">
          {t("crud.case_escalation.action.close")}
        </Button>
      </div>
    </Modal>
  );
};

export default CaseEscalationViewModal;
