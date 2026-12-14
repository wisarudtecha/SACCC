// src/cms/case-escalation/components/CaseEscalationList.tsx
/**
 * The Configuration list, as a table - the same presentation the Email Template screen
 * uses (header row, status badge, icon + label actions) so System Configuration reads
 * as one area.
 *
 * MEASURED 2026-12-14: `GetListCaseEscalationRule` returns ONE ROW PER CONFIGURATION
 * (that group's level-0 row), so each row here is one configuration. `groupId` is the
 * identity of every action: Edit loads the group by it and Delete removes the group by
 * it. A rule's own `id` never appears, because nothing at group level is keyed by it.
 *
 * A row may DESCRIBE a level but it cannot COUNT the group's levels, so the "First
 * level" column reports what the row actually holds. The number of levels is only
 * known once the configuration is opened, which is where it is shown.
 *
 * Paging is the screen's: it owns the page slice and renders `Pagination` beneath this
 * table, exactly as `MessageTemplateManagement` does.
 */
import React from "react";
import {
  CheckLineIcon,
  PencilIcon,
  TimeIcon,
  TrashBinIcon
} from "@/core/icons";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/core/components/ui/table";
import type { CaseEscalationGroup } from "@/cms/case-escalation/types/caseEscalation.types";

export interface CaseEscalationListProps {
  /** The current page of configurations, already sliced by the screen. */
  groups: CaseEscalationGroup[];
  isLoading: boolean;
  isError: boolean;
  /** The page sweep stopped at its cap, so the list is bounded rather than complete. */
  isPartial: boolean;
  /** True when the list is empty because this page has no rows, not because there are none. */
  isPastTheEnd: boolean;
  isDeleting: boolean;
  onRefresh: () => void;
  onEdit: (groupId: string) => void;
  onDelete: (group: CaseEscalationGroup) => void;
}

const HEADER_CLASS =
  "px-6 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400";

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
  isLoading,
  isError,
  isPartial,
  isPastTheEnd,
  isDeleting,
  onRefresh,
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
                  {t("crud.case_escalation.list.header.configuration")}
                </TableCell>
                <TableCell isHeader className={HEADER_CLASS}>
                  {t("crud.case_escalation.list.header.first_level")}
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
                const representative = group.levels[0];
                const shortId = group.groupId.slice(0, 8);

                return (
                  <TableRow key={group.groupId} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <TableCell className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-white">
                      <span className="font-mono">{shortId}</span>
                    </TableCell>

                    <TableCell className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {representative
                        ? t("crud.case_escalation.list.first_level_value", {
                            level: String(representative.level),
                            type: t(`crud.case_escalation.type.${representative.type}`, {
                              type: representative.type
                            })
                          })
                        : "-"}
                    </TableCell>

                    <TableCell className="px-6 py-4 text-sm">
                      <StatusBadge active={representative?.active === true} />
                    </TableCell>

                    <TableCell className="px-6 py-4 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          size="xs"
                          variant="warning"
                          onClick={() => onEdit(group.groupId)}
                          title={t("crud.case_escalation.action.edit")}
                          ariaLabel={t("crud.case_escalation.action.edit_label", { id: shortId })}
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
                          ariaLabel={t("crud.case_escalation.action.delete_label", { id: shortId })}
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
