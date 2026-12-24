// src/cms/components/case/formFields/storePreviewPlacement.ts
import {
  computePanelPlacement,
  type PanelPlacement,
  type TriggerRect,
  type ViewportSize
} from "@/core/utils/floatingPanel";

export const STORE_PREVIEW_SIDE_BREAKPOINT_PX = 1280;

const HOVER_PREVIEW_METRICS = {
  maxWidth: 420,
  maxHeight: 360,
  minHeight: 160,
  gap: 8,
  viewportMargin: 12
};

const MIN_SIDE_WIDTH = 240;

/**
 * Placement for the Service Center hover preview:
 * - large viewport (>= xl breakpoint): to the right of the option; shrinks to the
 *   available right-side width, or flips left if right is too tight;
 * - small viewport: below the option (or above when below has no room), using the
 *   shared viewport-bounded placement math.
 */
export function computeStorePreviewHoverPlacement(
  anchor: TriggerRect,
  viewport: ViewportSize
): PanelPlacement {
  const { maxWidth, maxHeight, minHeight, gap, viewportMargin } = HOVER_PREVIEW_METRICS;

  if (viewport.width >= STORE_PREVIEW_SIDE_BREAKPOINT_PX) {
    const height = Math.max(
      minHeight,
      Math.min(maxHeight, viewport.height - viewportMargin * 2)
    );
    const top = Math.min(
      Math.max(anchor.top, viewportMargin),
      Math.max(viewportMargin, viewport.height - viewportMargin - height)
    );

    const rightSpace = viewport.width - viewportMargin - (anchor.right + gap);
    if (rightSpace >= MIN_SIDE_WIDTH) {
      const width = Math.min(maxWidth, rightSpace);
      return { top, left: anchor.right + gap, width, maxHeight: height };
    }

    const leftSpace = anchor.left - gap - viewportMargin;
    if (leftSpace >= MIN_SIDE_WIDTH) {
      const width = Math.min(maxWidth, leftSpace);
      return { top, left: anchor.left - gap - width, width, maxHeight: height };
    }
  }

  return computePanelPlacement(anchor, viewport, "start", HOVER_PREVIEW_METRICS);
}
