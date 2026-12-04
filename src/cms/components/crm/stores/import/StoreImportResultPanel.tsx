// /src/cms/components/crm/stores/import/StoreImportResultPanel.tsx
/**
 * What the dialog shows once ImportStore has answered successfully.
 *
 * One grid of the six numbers the server sent - total, created, updated, skipped,
 * failed, areaMatched - and nothing derived: unlike ImportArea, whose per-level
 * counters had to be re-derived into row totals, every field here is already a row
 * figure. A tile whose field the server did not send renders a dash, never 0.
 *
 * `issues` is shown as a COUNT only. Its element shape is unconfirmed (the sample
 * response carried an empty array), so listing its contents would put invented detail
 * on screen; the note below says plainly that the detail is not displayed yet.
 *
 * Its props ARE the shared dialog's render props, so this component is handed straight
 * to `renderResult` - no adapter between them.
 */
import React, { useMemo } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import type { ImportResultRenderProps } from "@/core/components/import/types";
import type { StoreImportCountField, StoreImportReport } from "@/cms/types/storeImport";
import { STORE_IMPORT_COUNT_FIELD_ORDER } from "@/cms/utils/storeImportResponse";

type StoreImportResultPanelProps = ImportResultRenderProps<StoreImportReport | null>;

/**
 * Tone classes written out in full - Tailwind scans for literal class names, so an
 * interpolated colour would never be generated.
 */
const VALUE_TONE_CLASSES = {
  neutral: "text-gray-800 dark:text-gray-100",
  created: "text-green-700 dark:text-green-300",
  failed: "text-red-700 dark:text-red-300"
} as const;

type ValueTone = keyof typeof VALUE_TONE_CLASSES;

/**
 * Which counters get a colour, and which only get red when they are actually non-zero.
 *
 * A 0 in a red box reads as a problem that is not there, so `failed` is neutral at 0.
 */
const tileTone = (field: StoreImportCountField, value: number | undefined): ValueTone => {
  if (field === "created") {
    return "created";
  }
  if (field === "failed" && value !== undefined && value > 0) {
    return "failed";
  }
  return "neutral";
};

const StoreImportResultPanel: React.FC<StoreImportResultPanelProps> = ({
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
  // Every counter is drawn, in the confirmed order, even when the server sent only some
  // of them: a shorter grid would look like the complete answer. A missing one renders a
  // dash with a "not reported" tooltip - never 0, which would read as a measurement.
  const hasCounts = STORE_IMPORT_COUNT_FIELD_ORDER.some(
    field => counts?.[field] !== undefined
  );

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
          {/* The shared sentence for "the import finished" - Stores has no reason to
              restate it, and a second copy would be text nobody maintains. */}
          <p className="text-sm font-semibold text-green-800 dark:text-green-300">
            {t("common.file_import.success.title")}
          </p>
          {message && (
            <p className="mt-1 text-sm text-green-700 dark:text-green-400">{message}</p>
          )}
        </div>
      </div>

      {/* A simulated run must never read as a completed import: the flag comes from the
          server and is only shown when it actually says "dry run". */}
      {result?.dryRun === true && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {t("crud.store.import.report.dry_run_title")}
            </p>
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
              {t("crud.store.import.report.dry_run_message")}
            </p>
          </div>
        </div>
      )}

      {hasCounts && (
        <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {STORE_IMPORT_COUNT_FIELD_ORDER.map(field => {
            const value = counts?.[field];
            const tone = tileTone(field, value);

            return (
              <div
                key={field}
                className="rounded-lg border border-gray-300 bg-white/80 px-3 py-2 dark:border-gray-600 dark:bg-white/[0.04]"
              >
                {/* Built from the field union, so it is a template-literal key; the
                    coverage guard lives in storeImportConfig.test.ts. */}
                <dt className="text-xs text-gray-500 dark:text-gray-400">
                  {t(`crud.store.import.summary.${field}`)}
                </dt>
                <dd
                  className={`mt-0.5 text-xl font-semibold ${VALUE_TONE_CLASSES[tone]}`}
                  title={
                    value === undefined
                      ? t("crud.store.import.report.not_reported")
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

      {/* An empty array is the server saying "no issues", which is worth showing; no
          array at all means it said nothing, and then there is nothing to render. */}
      {result?.issuesCount !== null && result?.issuesCount !== undefined && (
        <p className="mt-3 text-xs text-gray-600 dark:text-gray-400">
          {t("crud.store.import.report.issues", { count: format(result.issuesCount) })}
        </p>
      )}

      {result?.issuesCount !== null
        && result?.issuesCount !== undefined
        && result.issuesCount > 0 && (
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            {t("crud.store.import.report.issues_detail_pending", {
              count: format(result.issuesCount)
            })}
          </p>
        )}

      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="outline" onClick={onStartNew}>
          {t("common.file_import.action.start_new")}
        </Button>
      </div>
    </div>
  );
};

export default StoreImportResultPanel;
