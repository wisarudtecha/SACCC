// src/cms/components/case/formFields/StorePreviewPanel.tsx
/**
 * Read-only preview of the active Store(s) mapped to the selected Service Center.
 *
 * Every hidden condition (no area, loading, empty/no match, failure/error) returns
 * null — there is deliberately no "not found" text, no empty block, and no error UI.
 * The visible box can be collapsed/expanded and re-expands when the Service Center changes.
 */
import { useEffect, useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { Area } from "@/cms/store/api/area";
import { useTranslation } from "@/core/hooks/useTranslation";
import StorePreviewCards from "./StorePreviewCards";
import { useServiceCenterStorePreview } from "./useServiceCenterStorePreview";

export interface ServiceCenterStorePreviewProps {
  area: Area | null | undefined;
  className?: string;
}

const ServiceCenterStorePreview = ({
  area,
  className = ""
}: ServiceCenterStorePreviewProps) => {
  const { t } = useTranslation();
  const headingId = useId();
  const contentId = `${headingId}-content`;
  const { result } = useServiceCenterStorePreview(area);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const areaKey = area ? `${area.countryId}|${area.provId}|${area.distId}` : "";
  useEffect(() => {
    setIsCollapsed(false);
  }, [areaKey]);

  if (result.status === "hidden") {
    return null;
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`col-span-2 mx-3 mb-4 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-white/[0.02] ${className}`.trim()}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4
          id={headingId}
          className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
        >
          {t("case.display.service_center_store_preview.title")}
        </h4>
        <button
          type="button"
          aria-label={
            isCollapsed
              ? t("case.display.service_center_store_preview.expand")
              : t("case.display.service_center_store_preview.collapse")
          }
          aria-expanded={!isCollapsed}
          aria-controls={contentId}
          onClick={() => setIsCollapsed(previous => !previous)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-100 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300 dark:hover:bg-white/[0.06]"
        >
          {isCollapsed ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {!isCollapsed && (
        <div id={contentId}>
          <StorePreviewCards cards={result.cards} />
        </div>
      )}
    </section>
  );
};

export default ServiceCenterStorePreview;
