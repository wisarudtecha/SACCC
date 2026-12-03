// /src/cms/components/admin/system-configuration/area/import/AreaImportResultPanel.tsx
/**
 * What the dialog shows once the backend has answered successfully.
 *
 * Two shapes on purpose:
 *   - the backend reported counts -> show exactly the ones it reported;
 *   - it reported none (or no field is mapped yet) -> state a plain success.
 * There is no third shape with zeroes in it, because a "0" would be read as a
 * measurement rather than as "not reported".
 */
import React from "react";
import { CheckCircle2 } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { AREA_IMPORT_SUMMARY_FIELD_ORDER } from "@/cms/utils/areaImportResponse";
import type { AreaImportSummary } from "@/cms/types/areaImport";

interface AreaImportResultPanelProps {
  /** Counts the backend reported, or null when it reported none. */
  summary: AreaImportSummary | null;
  /** The success sentence from the response, or the dialog's default. */
  message: string;
  onStartNew: () => void;
}

const AreaImportResultPanel: React.FC<AreaImportResultPanelProps> = ({
  summary,
  message,
  onStartNew
}) => {
  const { t, language } = useTranslation();

  // The catalog's language codes are "en" / "th" / "cn"; only two of those are
  // usable as-is with Intl ("cn" is not a language subtag), so map explicitly.
  const numberFormat = new Intl.NumberFormat(
    language === "th" ? "th-TH" : language === "cn" ? "zh-CN" : "en-US"
  );

  const reportedFields = AREA_IMPORT_SUMMARY_FIELD_ORDER.filter(
    field => summary?.[field] !== undefined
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
          <p className="text-sm font-semibold text-green-800 dark:text-green-300">
            {t("crud.area.import.success.title")}
          </p>
          <p className="mt-1 text-sm text-green-700 dark:text-green-400">{message}</p>

          {summary && reportedFields.length > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {reportedFields.map(field => {
                const value = summary[field];
                // Filtered above, so this is unreachable - it exists so the render
                // never has to invent a 0 for a count that was not reported.
                if (value === undefined) {
                  return null;
                }

                return (
                  <div
                    key={field}
                    className="rounded-lg bg-white/70 px-3 py-2 dark:bg-white/[0.04]"
                  >
                    <dt className="text-xs text-gray-500 dark:text-gray-400">
                      {t(`crud.area.import.summary.${field}`)}
                    </dt>
                    <dd className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                      {numberFormat.format(value)}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="outline" onClick={onStartNew}>
          {t("crud.area.import.action.start_new")}
        </Button>
      </div>
    </div>
  );
};

export default AreaImportResultPanel;
