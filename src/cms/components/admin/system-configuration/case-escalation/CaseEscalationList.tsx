// src/cms/case-escalation/components/CaseEscalationList.tsx
/**
 * The Configuration list, as a table - the same presentation the Email Template screen
 * uses (header row, status badge, icon + label actions) so System Configuration reads
 * as one area.
 *
 * MEASURED 2026-12-14: `GetListCaseEscalationRule` returns ONE ROW PER CONFIGURATION
 * (that group's level-0 row), so each row here is one configuration. `groupId` is the
 * identity of every action: View and Edit load the group by it and Delete removes the
 * group by it. Neither a rule's `id` nor the group's is displayed: the row is named by
 * the Case Type and Sub-Type it belongs to, which is what an admin recognises.
 *
 * WHY THERE IS NO "first level" COLUMN: because that row is only ever level 0, the
 * column read "Level 0 | Assign" on every line. The two facts worth a column instead are
 * the TEMPLATE the configuration sends with and WHEN it was last touched - both are on
 * the row itself, so neither costs a request.
 */
import React from "react";
import {
  CheckLineIcon,
  EyeIcon,
  PencilIcon,
  TimeIcon,
  TrashBinIcon
} from "@/core/icons";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/core/components/ui/table";
import { formatDate } from "@/core/utils/crud";
import type { CaseEscalationGroup } from "@/cms/types/caseEscalation";
import {
  readCaseEscalationSubTypeName,
  readCaseEscalationTypeName,
  type CaseEscalationScopeIndex
} from "@/cms/utils/caseEscalationScope";

export interface CaseEscalationListProps {
  /** The current page of configurations, already sliced by the screen. */
  groups: CaseEscalationGroup[];
  /** Names for the pair each row belongs to. */
  scopeIndex: CaseEscalationScopeIndex;
  /** Which language the names are read in. */
  isThai: boolean;
  /** `msgId` -> template name, from the one shared template read. */
  templateNamesById: Map<string, string>;
  isLoading: boolean;
  isError: boolean;
  /** The page sweep stopped at its cap, so the list is bounded rather than complete. */
  isPartial: boolean;
  /** True when this page is empty only because it is past the end of the list. */
  isPastTheEnd: boolean;
  isDeleting: boolean;
  onRefresh: () => void;
  onView: (group: CaseEscalationGroup) => void;
  onEdit: (group: CaseEscalationGroup) => void;
  onDelete: (group: CaseEscalationGroup) => void;
}

const HEADER_CLASS =
  "px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400";

const StatusBadge: React.FC<{ active: boolean }> = ({ active }) => {
  const { t } = useTranslation();
  const Icon = active ? CheckLineIcon : TimeIcon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
        active
          ? "bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100"
          : "bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-100"
      }`}
    >
      <Icon className="h-4 w-4" />
      {active ? t("common.active") : t("common.inactive")}
    </span>
  );
};

const CaseEscalationList: React.FC<CaseEscalationListProps> = ({
  groups,
  scopeIndex,
  isThai,
  templateNamesById,
  isLoading,
  isError,
  isPartial,
  isPastTheEnd,
  isDeleting,
  onRefresh,
  onView,
  onEdit,
  onDelete
}) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <p className="py-12 text-center text-gray-500 dark:text-gray-400">
        {t("crud.common.loading_records")}
      </p>
    );
  }

  if (isError) {
    return (
      <div className="py-12 text-center">
        <p role="alert" className="mb-4 text-red-500 dark:text-red-400">
          {t("crud.case_escalation.list.error")}
        </p>
        <Button onClick={onRefresh} variant="primary">
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-lg text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.list.empty.title")}
        </p>
        <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
          {isPastTheEnd
            ? t("crud.case_escalation.list.empty.page")
            : t("crud.case_escalation.list.empty.hint")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {isPartial && (
        <p
          role="status"
          className="rounded-lg border border-warning-300 bg-warning-50 p-2 text-xs text-warning-800 dark:border-warning-700 dark:bg-warning-500/15 dark:text-warning-200"
        >
          {t("crud.case_escalation.list.partial", { shown: String(groups.length) })}
        </p>
      )}

      <div className="overflow-hidden rounded-lg bg-white dark:bg-gray-900">
        <div className="overflow-x-auto">
          <Table className="w-full">
            <TableHeader className="bg-gray-50 dark:bg-gray-800">
              <TableRow>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.type")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.sub_type")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.template")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.updated")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.status")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.action")}
                </TableCell>
              </TableRow>
            </TableHeader>

            <TableBody className="divide-y divide-gray-200 bg-white dark:divide-gray-700 dark:bg-gray-900">
              {groups.map(group => {
                // The row the list API gave us for this group: its level 0 only.
                const representative = group.levels[0];
                const typeName = readCaseEscalationTypeName(scopeIndex, group.typeId, isThai);
                const subTypeName = readCaseEscalationSubTypeName(
                  scopeIndex,
                  group.sTypeId,
                  isThai
                );
                const templateName = representative?.msgId
                  ? templateNamesById.get(representative.msgId)
                  : undefined;
                // `updatedAt` is absent on a never-edited record; fall back to its
                // creation time. The updater username is not shown (seeded rows carry
                // a technical value like `fix-script`, which is not useful to admins).
                const timestamp =
                  representative?.updatedAt ?? representative?.createdAt ?? null;

                return (
                  <TableRow key={group.groupId} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <TableCell className="px-4 py-4 text-sm font-medium text-gray-900 dark:text-white">
                      {typeName}
                    </TableCell>

                    <TableCell className="px-4 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {subTypeName}
                    </TableCell>

                    <TableCell className="px-4 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {templateName ?? (
                        <span className="text-gray-400 dark:text-gray-500">
                          {t("crud.case_escalation.list.template_none")}
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-4 text-xs text-gray-600 dark:text-gray-400">
                      {timestamp ? (
                        <span>{formatDate(timestamp)}</span>
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">
                          {t("crud.case_escalation.list.never_updated")}
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-4 text-sm">
                      <StatusBadge active={representative?.active === true} />
                    </TableCell>

                    <TableCell className="px-4 py-4 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          size="xs"
                          variant="outline-info"
                          onClick={() => onView(group)}
                          title={t("crud.case_escalation.action.view")}
                          ariaLabel={t("crud.case_escalation.action.view_label", {
                            type: typeName,
                            subType: subTypeName
                          })}
                        >
                          <EyeIcon className="h-4 w-4 fill-current" />
                          {t("crud.case_escalation.action.view")}
                        </Button>

                        <Button
                          size="xs"
                          variant="warning"
                          onClick={() => onEdit(group)}
                          title={t("crud.case_escalation.action.edit")}
                          ariaLabel={t("crud.case_escalation.action.edit_label", {
                            type: typeName,
                            subType: subTypeName
                          })}
                        >
                          <PencilIcon className="h-4 w-4" />
                          {t("crud.case_escalation.action.edit")}
                        </Button>

                        <Button
                          size="xs"
                          variant="outline-error"
                          onClick={() => onDelete(group)}
                          disabled={isDeleting}
                          title={t("crud.case_escalation.action.delete")}
                          ariaLabel={t("crud.case_escalation.action.delete_label", {
                            type: typeName,
                            subType: subTypeName
                          })}
                        >
                          <TrashBinIcon className="h-4 w-4" />
                          {t("crud.case_escalation.action.delete")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};

export default CaseEscalationList;
