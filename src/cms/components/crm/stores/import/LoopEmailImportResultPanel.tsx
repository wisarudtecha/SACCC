// /src/cms/components/crm/stores/import/LoopEmailImportResultPanel.tsx
/**
 * What the dialog shows once BulkUpdateStoreEmail has answered successfully.
 *
 * Four figures - total, updated, notFound, failed - plus the rows the server refused,
 * with the reason it gave for each. A tile the server did not send renders a dash,
 * never 0.
 *
 * `notFound` is kept apart from `failed` on purpose: "there is no store with that
 * district" means the file named a store that does not exist yet (fix the file or import
 * the roster first), while `failed` is a row that broke. Folding them would hide which
 * of the two someone has to go and fix.
 *
 * The issue list is capped: a 2,492-row file can produce hundreds of them, and a wall of
 * rows is not a report. When the list is shorter than the number of rows that were not
 * applied, the panel says so - it never implies the list is complete.
 *
 * Its props ARE the shared dialog's render props, so this component is handed straight
 * to `renderResult` - no adapter between them.
 */
import React, { useMemo } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import type { ImportResultRenderProps } from "@/core/components/import/types";
import type {
  StoreLoopEmailCountField,
  StoreLoopEmailImportReport
} from "@/cms/types/storeLoopEmailImport";
import { LOOP_EMAIL_COUNT_FIELD_ORDER } from "@/cms/utils/storeLoopEmailImportResponse";

type LoopEmailImportResultPanelProps = ImportResultRenderProps<StoreLoopEmailImportReport | null>;

/** How many refused rows are listed before the rest are summarised. */
const MAX_VISIBLE_ISSUES = 5;

/**
 * Tone classes written out in full - Tailwind scans for literal class names, so an
 * interpolated colour would never be generated.
 */
const VALUE_TONE_CLASSES = {
  neutral: "text-gray-800 dark:text-gray-100",
  updated: "text-green-700 dark:text-green-300",
  notFound: "text-amber-700 dark:text-amber-300",
  failed: "text-red-700 dark:text-red-300"
} as const;

type ValueTone = keyof typeof VALUE_TONE_CLASSES;

/**
 * Which counters get a colour - and only when they are actually non-zero, because a 0 in
 * a warning colour reads as a problem that is not there.
 */
const tileTone = (
  field: StoreLoopEmailCountField,
  value: number | undefined
): ValueTone => {
  if (field === "updated" && value !== undefined && value > 0) {
    return "updated";
  }
  if (field === "notFound" && value !== undefined && value > 0) {
    return "notFound";
  }
  if (field === "failed" && value !== undefined && value > 0) {
    return "failed";
  }
  return "neutral";
};

const LoopEmailImportResultPanel: React.FC<LoopEmailImportResultPanelProps> = ({
  result,
  message,
  onStartNew
}) => {
  const { t, language } = useTranslation();

  // The catalog's language codes are "en" / "th" / "cn"; only two of those are usable
  // as-is with Intl ("cn" is not a language subtag), so map explicitly.
  const numberFormat = useMemo(
    () => new Intl.NumberFormat(
      language === "th" ? "th-TH" : language === "cn" ? "zh-CN" : "en-US"
    ),
    [language]
  );

  const format = (value: number | undefined): string =>
    value === undefined ? "—" : numberFormat.format(value);

  const counts = result?.counts;
  const hasCounts = LOOP_EMAIL_COUNT_FIELD_ORDER.some(
    field => counts?.[field] !== undefined
  );

  const issues = result?.issues ?? null;
  const visibleIssues = issues?.slice(0, MAX_VISIBLE_ISSUES) ?? [];
  const hiddenIssues = (issues?.length ?? 0) - visibleIssues.length;

  // Rows the server said it did not apply. Only computed when both figures are known:
  // summing a partial picture would produce a number that looks complete.
  const notApplied =
    counts?.notFound !== undefined && counts?.failed !== undefined
      ? counts.notFound + counts.failed
      : undefined;

  // The list may be shorter than the number of rows it describes (the sample response
  // reported 121 notFound and listed 2). Saying so is the difference between "these were
  // the problems" and "these are the problems we were told about".
  const showPartialNote =
    issues !== null
    && issues.length > 0
    && notApplied !== undefined
    && issues.length < notApplied;

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-500/30 dark:bg-green-500/10"
    >
      <div className="flex items-start gap-3">
        <CheckCircle2
          className="mt-0.5 h-5 w-5 shrink-0 text-green-600 dark:text-green-400"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-green-800 dark:text-green-300">
            {t("common.file_import.success.title")}
          </p>
          {message && (
            <p className="mt-1 text-sm text-green-700 dark:text-green-400">{message}</p>
          )}
        </div>
      </div>

      {/* A simulated run must never read as a completed update. */}
      {result?.dryRun === true && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {t("crud.store.loopEmailImport.report.dry_run_title")}
            </p>
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
              {t("crud.store.loopEmailImport.report.dry_run_message")}
            </p>
          </div>
        </div>
      )}

      {hasCounts && (
        <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {LOOP_EMAIL_COUNT_FIELD_ORDER.map(field => {
            const value = counts?.[field];
            const tone = tileTone(field, value);

            return (
              <div
                key={field}
                className="rounded-lg border border-gray-300 bg-white/80 px-3 py-2 dark:border-gray-600 dark:bg-white/[0.04]"
              >
                {/* Built from the field union, so it is a template-literal key; the
                    coverage guard lives in loopEmailImportConfig.test.ts. */}
                <dt className="text-xs text-gray-500 dark:text-gray-400">
                  {t(`crud.store.loopEmailImport.summary.${field}`)}
                </dt>
                <dd
                  className={`mt-0.5 text-xl font-semibold ${VALUE_TONE_CLASSES[tone]}`}
                  title={
                    value === undefined
                      ? t("crud.store.loopEmailImport.report.not_reported")
                      : undefined
                  }
                >
                  {format(value)}
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      {/* No array at all = the server did not report issues; then there is nothing to
          say, rather than "0 problems". */}
      {issues !== null && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
            {t("crud.store.loopEmailImport.report.issues_title", {
              count: numberFormat.format(issues.length)
            })}
          </p>

          {issues.length === 0 ? (
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
              {t("crud.store.loopEmailImport.report.issues_empty")}
            </p>
          ) : (
            <>
              <ul className="mt-1 space-y-1">
                {visibleIssues.map((issue, index) => (
                  <li
                    // Rows can repeat a district, and an entry may carry no row at all -
                    // so the index is part of the identity rather than a case id.
                    key={`${issue.row ?? "?"}-${issue.distId ?? "?"}-${index}`}
                    className="rounded-lg bg-white/70 px-2 py-1.5 text-xs text-gray-700 dark:bg-white/[0.04] dark:text-gray-300"
                  >
                    <span className="font-medium">
                      {issue.row !== undefined
                        ? t("crud.store.loopEmailImport.report.issue_row", {
                          row: numberFormat.format(issue.row)
                        })
                        : null}
                      {issue.row !== undefined && issue.distId ? " · " : null}
                      {issue.distId ?? null}
                    </span>
                    {issue.error && (
                      <span className="mt-0.5 block text-gray-600 dark:text-gray-400">
                        {issue.error}
                      </span>
                    )}
                    {!issue.error && issue.status && (
                      <span className="mt-0.5 block text-gray-600 dark:text-gray-400">
                        {issue.status}
                      </span>
                    )}
                  </li>
                ))}
              </ul>

              {hiddenIssues > 0 && (
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                  {t("crud.store.loopEmailImport.report.issues_more", {
                    count: numberFormat.format(hiddenIssues)
                  })}
                </p>
              )}

              {showPartialNote && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  {t("crud.store.loopEmailImport.report.issues_partial", {
                    shown: numberFormat.format(issues.length),
                    total: numberFormat.format(notApplied)
                  })}
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="outline" onClick={onStartNew}>
          {t("common.file_import.action.start_new")}
        </Button>
      </div>
    </div>
  );
};

export default LoopEmailImportResultPanel;
