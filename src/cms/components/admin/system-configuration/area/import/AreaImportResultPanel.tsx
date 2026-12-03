// /src/cms/components/admin/system-configuration/area/import/AreaImportResultPanel.tsx
/**
 * What the dialog shows once the backend has answered successfully.
 *
 * Two layers, on purpose:
 *   - the numbers an administrator actually needs - how many ROWS were added, how
 *     many were already on record, how many were not imported;
 *   - every raw counter the server sent, behind a disclosure, because nine numbers
 *     of equal weight is a wall rather than an answer.
 *
 * The row figures are derived (the backend reports per-level record counts), so
 * they can be absent - a dash then says "not reported", never 0. There is no
 * "updated" figure and the panel says so in words: an import inserts or skips, it
 * never edits a record that already exists.
 */
import React, { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, TriangleAlert } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import type { ImportResultRenderProps } from "@/core/components/import/types";
import { AREA_IMPORT_DETAIL_GROUP_KEYS } from "./areaImportI18nKeys";
import type {
  AreaImportReport,
  AreaImportSummaryField
} from "@/cms/types/areaImport";

/** The collapsed detail, grouped the way the hierarchy is built. */
type DetailGroupKey = "rows" | "countries" | "provinces" | "districts";

const DETAIL_GROUPS: { key: DetailGroupKey; fields: readonly AreaImportSummaryField[] }[] = [
  { key: "rows", fields: ["rowsParsed", "rowsSkippedBadDist", "rowsSkippedDupDist"] },
  { key: "countries", fields: ["countriesCreated", "countriesSkipped"] },
  { key: "provinces", fields: ["provincesCreated", "provincesSkipped"] },
  { key: "districts", fields: ["districtsCreated", "districtsSkipped"] }
];

/**
 * Labels as whole key strings, not `report.group.${key}`: a template literal here
 * would be invisible to every source scan, which is the mistake
 * areaImportI18n.test.ts exists to catch.
 */
const DETAIL_GROUP_LABEL_KEYS: Record<DetailGroupKey, string> = AREA_IMPORT_DETAIL_GROUP_KEYS;

interface PrimaryTile {
  key: string;
  label: string;
  hint: string;
  value: number | undefined;
  tone: "created" | "existing" | "failed";
}

/**
 * Tone classes written out in full - Tailwind scans for literal class names, so an
 * interpolated colour would never be generated.
 */
const TILE_TONE_CLASSES: Record<PrimaryTile["tone"], string> = {
  created: "border-green-300 bg-white/80 dark:border-green-500/40 dark:bg-white/[0.04]",
  existing: "border-gray-300 bg-white/80 dark:border-gray-600 dark:bg-white/[0.04]",
  failed: "border-red-300 bg-white/80 dark:border-red-500/40 dark:bg-white/[0.04]"
};

const VALUE_TONE_CLASSES: Record<PrimaryTile["tone"], string> = {
  created: "text-green-700 dark:text-green-300",
  existing: "text-gray-700 dark:text-gray-200",
  failed: "text-red-700 dark:text-red-300"
};

/**
 * Area's result panel.
 *
 * Its props ARE the shared dialog's render props, so this component is handed
 * straight to `renderResult` - no adapter layer between them.
 */
type AreaImportResultPanelProps = ImportResultRenderProps<AreaImportReport | null>;

const AreaImportResultPanel: React.FC<AreaImportResultPanelProps> = ({
  result,
  message,
  onStartNew
}) => {
  const { t, language } = useTranslation();
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // The catalog's language codes are "en" / "th" / "cn"; only two of those are
  // usable as-is with Intl ("cn" is not a language subtag), so map explicitly.
  const numberFormat = useMemo(
    () => new Intl.NumberFormat(
      language === "th" ? "th-TH" : language === "cn" ? "zh-CN" : "en-US"
    ),
    [language]
  );

  const format = (value: number | undefined): string =>
    value === undefined ? "—" : numberFormat.format(value);

  const rows = result?.rows;
  const primaryTiles: PrimaryTile[] = [
    {
      key: "created",
      label: t("crud.area.import.report.rows_created"),
      hint: t("crud.area.import.report.rows_created_hint"),
      value: rows?.created,
      tone: "created"
    },
    {
      key: "existing",
      // Labelled "Update" by product decision: an import summary is read in
      // Create / Update / Failed terms. The count is still the server's
      // `districtsSkipped` - records that were already there - so the hint below it
      // says plainly that nothing was overwritten, and the note under the tiles
      // repeats it. Renaming the label must not turn a skip into a claim of a write.
      label: t("crud.area.import.report.rows_existing"),
      hint: t("crud.area.import.report.rows_existing_hint"),
      value: rows?.existing,
      tone: "existing"
    },
    {
      key: "failed",
      label: t("crud.area.import.report.rows_failed"),
      hint: t("crud.area.import.report.rows_failed_hint"),
      value: rows?.failed,
      // Red only when something actually failed: a 0 in a red box reads as a
      // problem that is not there.
      tone: rows?.failed !== undefined && rows.failed > 0 ? "failed" : "existing"
    }
  ];

  // A tile whose input the server never sent has nothing to show; the block only
  // appears when at least one row figure could be derived at all.
  const hasPrimary = primaryTiles.some(tile => tile.value !== undefined);

  const detailGroups = DETAIL_GROUPS.map(group => ({
    ...group,
    reported: group.fields.filter(field => result?.counts[field] !== undefined)
  })).filter(group => group.reported.length > 0);

  const hasDetail = detailGroups.length > 0;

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
        </div>
      </div>

      {/* A simulated run must never read as a completed import: the flag comes from
          the server and is only shown when it actually says "dry run". */}
      {result?.dryRun === true && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {t("crud.area.import.report.dry_run_title")}
            </p>
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
              {t("crud.area.import.report.dry_run_message")}
            </p>
          </div>
        </div>
      )}

      {hasPrimary && (
        <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {primaryTiles.map(tile => (
            <div
              key={tile.key}
              className={`rounded-lg border px-3 py-2 ${TILE_TONE_CLASSES[tile.tone]}`}
            >
              <dt className="text-xs text-gray-500 dark:text-gray-400">{tile.label}</dt>
              <dd
                className={`mt-0.5 text-xl font-semibold ${VALUE_TONE_CLASSES[tile.tone]}`}
                title={tile.value === undefined ? t("crud.area.import.report.not_reported") : undefined}
              >
                {format(tile.value)}
              </dd>
              <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
                {tile.hint}
              </p>
            </div>
          ))}
        </dl>
      )}

      {hasPrimary && (
        <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">
          {t("crud.area.import.report.update_note")}
        </p>
      )}

      {hasDetail && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setIsDetailOpen(open => !open)}
            aria-expanded={isDetailOpen}
            aria-controls="area-import-detail"
            className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-xs font-medium text-gray-600 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-300"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${isDetailOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
            {isDetailOpen
              ? t("crud.area.import.report.details_hide")
              : t("crud.area.import.report.details_show")}
          </button>

          {isDetailOpen && (
            <div id="area-import-detail" className="mt-2 space-y-3">
              {detailGroups.map(group => (
                <section key={group.key}>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {t(DETAIL_GROUP_LABEL_KEYS[group.key])}
                  </h4>
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {group.reported.map(field => (
                      <div
                        key={field}
                        className="rounded-lg bg-white/70 px-3 py-2 dark:bg-white/[0.04]"
                      >
                        <dt className="text-[11px] leading-snug text-gray-500 dark:text-gray-400">
                          {t(`crud.area.import.summary.${field}`)}
                        </dt>
                        <dd className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                          {format(result?.counts[field])}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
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

export default AreaImportResultPanel;
