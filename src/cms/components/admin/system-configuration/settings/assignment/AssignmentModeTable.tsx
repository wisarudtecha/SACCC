// Assignment mode per case sub-type, as a HIERARCHY: case type (parent, collapsible)
// > case sub-type (leaf) x a TWO-STEP answer per row (decision T1, 2026-11-25).
//
// Step 1 - the target: PIC or CASE ASSIGNMENT. Exactly one, never both; that choice is
// what the stored `type` means now.
// Step 2 - that target's status: Not set / Auto / Manual. "Not set" is the ABSENCE of
// an entry, not a third token (decision U2/T3), so the editor has to express it.
//
// WHY THE SECOND STEP IS DISABLED UNTIL THE FIRST IS ANSWERED: a status has no target
// of its own. Letting it write first would put the sub-type under a target the admin
// never picked - the exact ambiguity this change removes.
//
// WHY `pendingTargets` COMES FROM THE PARENT: "target chosen, status not set yet" is
// real UI state with no document representation (T3), and this table unmounts whenever
// the admin switches settings tabs. State kept here would be lost silently; the page
// shell owns it (see OrganizationSettingsManagement).
//
// Why a hierarchy rather than a flat list: the stored `caseSubTypes` ids belong to case
// TYPES, and an admin reasons about them that way ("the Fire types", "the Flood types").
// A flat list of `101-Fire-Alarm` strings hides that grouping and gets long fast. The
// expand/chevron/folder treatment is the same one the project already uses for the
// Service and Area hierarchies.
//
// The controls are `AssignmentTargetControl` and `StageModeControl` (real radiogroups),
// not dropdowns: fixed options with no search do not belong behind a click.
import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type {
  AssignmentModeEntry,
  AssignmentModeTarget,
  AssignmentModeToken,
} from "@/core/types/organization";
import {
  collectAssignmentModeSubTypeIds,
  getAssignmentChoiceForSubType,
  setAssignmentChoiceForSubType,
} from "@/cms/utils/orgAssignmentMode";
import { useGetCaseTypesSubTypesQuery } from "@/cms/store/api/serviceApi";
import type { CaseTypeSubType } from "@/cms/types/case";
import { SubsectionCard } from "../map/settingsControls";
import { AssignmentTargetControl } from "./AssignmentTargetControl";
import { StageModeControl } from "./StageModeControl";

const TARGET_LABEL_KEYS: Record<AssignmentModeTarget, string> = {
  pic: "settings.assignment.mode_table.column_pic",
  assignment: "settings.assignment.mode_table.column_assignment",
};

const COLUMN_STATUS_KEY = "settings.assignment.mode_table.column_status";
const COLUMN_TARGET_KEY = "settings.assignment.mode_table.column_target";

/** Groups that have no catalogue entry get their own trailing section. */
const ORPHAN_GROUP_ID = "__uncatalogued__";

/** Label + target + status. */
const COLUMN_COUNT = 3;

interface ModeRow {
  id: string;
  label: string;
  /** Set when the id is not in the catalogue - rendered as a prefix, translated at render time. */
  labelKey?: string;
}

interface ModeGroup {
  id: string;
  label: string;
  labelKey?: string;
  rows: ModeRow[];
}

interface AssignmentModeTableProps {
  entries: AssignmentModeEntry[];
  onChange: (entries: AssignmentModeEntry[]) => void;
  /** Target chosen but no status yet - UI state only, never stored (decision T3). */
  pendingTargets: Readonly<Record<string, AssignmentModeTarget>>;
  onPendingTargetChange: (subTypeId: string, target: AssignmentModeTarget | null) => void;
  /**
   * True once a Save has been attempted (decision T7). The missing-target warning is
   * raised by that attempt, not shown permanently: on 67 rows a permanent line is noise
   * that says nothing has gone wrong BEFORE anything has been asked of the admin.
   */
  showTargetErrors?: boolean;
  /** The shell's validation message for this table, when Save was blocked. */
  errorKey?: string;
}

export function AssignmentModeTable({
  entries,
  onChange,
  pendingTargets,
  onPendingTargetChange,
  showTargetErrors = false,
  errorKey,
}: AssignmentModeTableProps) {
  const { t, language } = useTranslation();
  const { data, isLoading } = useGetCaseTypesSubTypesQuery(null);

  // Collapsed group ids. Default = all expanded, because the point of the screen is to
  // see (and set) the modes; collapsing is the opt-in.
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const groups = useMemo<ModeGroup[]>(() => {
    const catalogue = (data?.data as CaseTypeSubType[]) ?? [];
    const byType = new Map<string, ModeGroup>();
    const cataloguedIds = new Set<string>();

    for (const item of catalogue) {
      const typeName = language === "th" ? item.th : item.en;
      const group = byType.get(item.typeId) ?? {
        id: item.typeId,
        label: typeName || item.typeId,
        rows: [],
      };
      const subTypeName = language === "th" ? item.subTypeTh : item.subTypeEn;
      group.rows.push({
        id: item.sTypeId,
        label: `${item.sTypeCode || ""}-${subTypeName || ""}`,
      });
      byType.set(item.typeId, group);
      cataloguedIds.add(item.sTypeId);
    }

    // A stored id the catalogue no longer returns keeps a row: hiding it would leave an
    // entry that can neither be seen nor cleared.
    const orphans = collectAssignmentModeSubTypeIds(entries)
      .filter((id) => !cataloguedIds.has(id))
      .map((id) => ({ id, label: id, labelKey: "settings.assignment.mode_table.unknown_sub_type" }));

    const result = [...byType.values()];
    if (orphans.length > 0) {
      result.push({
        id: ORPHAN_GROUP_ID,
        label: "",
        labelKey: "settings.assignment.mode_table.unknown_group",
        rows: orphans,
      });
    }
    return result;
  }, [data, entries, language]);

  const renderRowLabel = (row: ModeRow) =>
    row.labelKey ? `${t(row.labelKey)}: ${row.label}` : row.label;

  return (
    <SubsectionCard titleKey="settings.assignment.mode_table.title">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {t("settings.assignment.mode_table.help")}
      </p>

      {/* The copy promises automatic routing and no engine consumes these values yet
          (decisions D18 / U3) - the note moved here with the control. */}
      <p className="text-xs text-amber-700 dark:text-amber-400">
        {t("settings.assignment.field.mode.engine_unavailable")}
      </p>

      {errorKey && <p className="text-xs text-red-500 dark:text-red-400">{t(errorKey)}</p>}

      {!isLoading && groups.length === 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("settings.assignment.mode_table.empty")}
        </p>
      )}

      {groups.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th
                  scope="col"
                  className="pb-2 pr-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                >
                  {t("settings.assignment.mode_table.column_sub_types")}
                </th>
                <th
                  scope="col"
                  className="pb-2 pl-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                >
                  {t(COLUMN_TARGET_KEY)}
                </th>
                <th
                  scope="col"
                  className="pb-2 pl-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                >
                  {t(COLUMN_STATUS_KEY)}
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const isCollapsed = collapsedGroups.has(group.id);
                return (
                  <Fragment key={group.id}>
                    <tr className="bg-gray-50/80 dark:bg-white/[0.03]">
                      <th colSpan={COLUMN_COUNT} scope="colgroup" className="py-1.5 pr-3 text-left">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.id)}
                          aria-expanded={!isCollapsed}
                          className="inline-flex items-center gap-2 rounded px-1 py-0.5 font-semibold text-gray-800 hover:bg-gray-200/70 dark:text-gray-100 dark:hover:bg-white/[0.06]"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                          )}
                          {isCollapsed ? (
                            <Folder className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                          ) : (
                            <FolderOpen className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                          )}
                          <span>{group.labelKey ? t(group.labelKey) : group.label}</span>
                          <span className="rounded bg-gray-200 px-1.5 text-[11px] font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                            {group.rows.length}
                          </span>
                        </button>
                      </th>
                    </tr>

                    {!isCollapsed &&
                      group.rows.map((row) => {
                        const choice = getAssignmentChoiceForSubType(entries, row.id);
                        // A pending target only counts while nothing is stored: once an
                        // entry exists, the document is the truth.
                        const effectiveTarget = choice?.target ?? pendingTargets[row.id] ?? null;
                        const rowLabel = renderRowLabel(row);
                        const statusAriaLabel = effectiveTarget
                          ? `${rowLabel} - ${t(TARGET_LABEL_KEYS[effectiveTarget])} - ${t(COLUMN_STATUS_KEY)}`
                          : `${rowLabel} - ${t(COLUMN_STATUS_KEY)}`;

                        const handleTargetChange = (target: AssignmentModeTarget) => {
                          if (choice) {
                            // Moving the target keeps the answered status: the admin
                            // changed WHICH mode, not how it should run.
                            onChange(
                              setAssignmentChoiceForSubType(entries, row.id, target, choice.mode)
                            );
                            onPendingTargetChange(row.id, null);
                            return;
                          }
                          onPendingTargetChange(row.id, target);
                        };

                        const handleStatusChange = (mode: AssignmentModeToken | null) => {
                          if (effectiveTarget === null) {
                            return;
                          }
                          onChange(
                            setAssignmentChoiceForSubType(entries, row.id, effectiveTarget, mode)
                          );
                          onPendingTargetChange(row.id, null);
                        };

                        return (
                          <tr
                            key={row.id}
                            className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                          >
                            <th
                              scope="row"
                              className="py-1.5 pl-9 pr-3 text-left text-sm font-normal text-gray-700 dark:text-gray-300"
                            >
                              {rowLabel}
                            </th>
                            <td className="py-1.5 pl-3">
                              <AssignmentTargetControl
                                value={effectiveTarget}
                                onChange={handleTargetChange}
                                ariaLabel={`${rowLabel} - ${t(COLUMN_TARGET_KEY)}`}
                              />
                            </td>
                            <td className="py-1.5 pl-3">
                              <StageModeControl
                                value={choice?.mode ?? null}
                                onChange={handleStatusChange}
                                disabled={effectiveTarget === null}
                                ariaLabel={statusAriaLabel}
                              />
                              {effectiveTarget === null && showTargetErrors && (
                                <p className="mt-0.5 text-[11px] text-red-500 dark:text-red-400">
                                  {t("settings.assignment.mode_table.target_required")}
                                </p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SubsectionCard>
  );
}
