// src/cms/components/case/formFields/StorePreviewHoverTooltip.tsx
/**
 * Hover preview for one Service Center option in the dropdown list.
 *
 * Mirrors the Message Template hover tooltip: a viewport-fixed, non-interactive
 * card anchored to the hovered option. Uses the same store query/result rules as
 * the selected preview, so an area with no active store renders nothing.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Area } from "@/cms/store/api/area";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  computePanelPlacement,
  type PanelPlacement,
  type TriggerRect
} from "@/core/utils/floatingPanel";
import StorePreviewCards from "./StorePreviewCards";
import { useServiceCenterStorePreview } from "./useServiceCenterStorePreview";

const HOVER_PREVIEW_METRICS = {
  maxWidth: 420,
  maxHeight: 360,
  minHeight: 160,
  gap: 8,
  viewportMargin: 12
};

export interface StorePreviewHoverTooltipProps {
  area: Area;
  anchor: TriggerRect;
}

const StorePreviewHoverTooltip = ({ area, anchor }: StorePreviewHoverTooltipProps) => {
  const { t } = useTranslation();
  const { result } = useServiceCenterStorePreview(area);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 0 : window.innerWidth,
    height: typeof window === "undefined" ? 0 : window.innerHeight
  }));

  useEffect(() => {
    const update = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  if (result.status === "hidden") {
    return null;
  }

  const placement: PanelPlacement = computePanelPlacement(
    anchor,
    viewport,
    "start",
    HOVER_PREVIEW_METRICS
  );

  return createPortal(
    <div
      role="tooltip"
      style={{
        position: "fixed",
        ...placement,
        zIndex: 100001
      }}
      className="pointer-events-none overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-theme-lg dark:border-gray-700 dark:bg-gray-900"
    >
      <div className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("case.display.service_center_store_preview.title")}
      </div>
      <div className="border-t border-gray-100 p-3 dark:border-gray-800">
        <StorePreviewCards cards={result.cards} compact />
      </div>
    </div>,
    document.body
  );
};

export default StorePreviewHoverTooltip;
