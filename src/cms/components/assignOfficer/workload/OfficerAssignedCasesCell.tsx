// The "Currently assigned cases" column cell for one officer row.
//
// The case ids are the point of the column, so the first two are ALWAYS visible
// (Decision #4 was revised: a bare count hid the very data the dispatcher came
// for). A third case onward stays behind a show/hide toggle, and the list is open
// by default — long lists are capped by the scroll container rather than by the
// toggle, so nothing is hidden until the user folds it.
//
// Clicking a case id opens the compact Case Preview popover (entry fields first,
// a lazy /case/caseId/{id} lookup only for bare entries — see CasePreviewPopover).
// Every click is stopped from bubbling so it never opens OfficerDetailModal,
// which the rest of the row does, and never toggles the row selection.
//
// Loading / empty / error live here and do not affect anything else on the row.
// The count arrives already de-duplicated (unitWorkloadAdapter.sanitizeCases), so
// the number of rendered rows IS the reported count; the only case where a bare
// number is rendered instead of ids is a response that reports a count without
// any case details — then there is nothing to expand, and offering a button that
// cannot open would be a lie.
import { memo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { UnitWorkloadCase } from "@/cms/types/unitWorkload";
import CasePreviewPopover from "./CasePreviewPopover";

/** Case ids visible without asking the user to expand anything. */
const INLINE_VISIBLE_CASES = 2;

interface OfficerAssignedCasesCellProps {
  cases?: UnitWorkloadCase[];
  /**
   * Active-case count from the endpoint (distinct cases — see toUnitWorkload).
   * Used as the fallback when the response carries no usable case list.
   */
  count?: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function OfficerAssignedCasesCellBase({
  cases,
  count,
  isLoading,
  isError,
  onRetry,
}: OfficerAssignedCasesCellProps) {
  const { t } = useTranslation();
  // Open by default: the column exists to show WHICH cases, and a folded list on
  // every row would put us back to "a number you have to click".
  const [showAllCases, setShowAllCases] = useState(true);
  // The case whose preview is open, plus where the click happened (the popover
  // anchors below it). Null = closed.
  const [preview, setPreview] = useState<{ entry: UnitWorkloadCase; anchorRect: DOMRect } | null>(null);

  if (isLoading) {
    return (
      <span
        className="inline-block h-5 w-8 animate-pulse rounded bg-gray-200 dark:bg-gray-700"
        aria-label={t("common.loading")}
      />
    );
  }

  if (isError) {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onRetry();
        }}
        className="text-xs text-amber-600 hover:underline dark:text-amber-400"
      >
        {t("case.assign_officer_modal.assigned_cases_error")}
      </button>
    );
  }

  const caseList = cases ?? [];
  const resolvedCount = typeof count === "number" ? count : caseList.length;

  // No list at all: report the number the endpoint gave us. Without ids there is
  // nothing to expand, so no chevron and no disabled button pretending otherwise.
  if (caseList.length === 0) {
    if (resolvedCount === 0) {
      return (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {t("case.assign_officer_modal.assigned_cases_none")}
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
        {resolvedCount}
      </span>
    );
  }

  const visibleCases = showAllCases ? caseList : caseList.slice(0, INLINE_VISIBLE_CASES);
  const foldedCount = caseList.length - visibleCases.length;

  return (
    <div className="flex w-full flex-col items-center gap-0.5">
      <ul className="max-h-24 w-full space-y-0.5 overflow-y-auto text-left custom-scrollbar">
        {visibleCases.map((assignedCase) => (
          <li key={assignedCase.caseId} className="truncate">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setPreview({
                  entry: assignedCase,
                  anchorRect: event.currentTarget.getBoundingClientRect()
                });
              }}
              className="block w-full truncate rounded px-1 text-left text-xs text-blue-600 hover:underline dark:text-blue-400"
              title={assignedCase.caseNumber || assignedCase.caseId}
            >
              {assignedCase.caseNumber || assignedCase.caseId}
            </button>
          </li>
        ))}
      </ul>

      {caseList.length > INLINE_VISIBLE_CASES && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setShowAllCases((previous) => !previous);
          }}
          aria-expanded={showAllCases}
          aria-label={t("case.assign_officer_modal.assigned_cases_toggle")}
          title={t("case.assign_officer_modal.assigned_cases_toggle")}
          className="inline-flex items-center gap-0.5 rounded px-1 text-[11px] font-medium text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
        >
          {showAllCases ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              {`+${foldedCount}`}
            </>
          )}
        </button>
      )}

      {preview && (
        <CasePreviewPopover
          entry={preview.entry}
          anchorRect={preview.anchorRect}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

export const OfficerAssignedCasesCell = memo(OfficerAssignedCasesCellBase);
OfficerAssignedCasesCell.displayName = "OfficerAssignedCasesCell";

export default OfficerAssignedCasesCell;
