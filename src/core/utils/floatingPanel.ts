// src/core/utils/floatingPanel.ts
//
// Placement math for a panel anchored under (or over) a trigger, kept pure so it
// can be tested without a browser.
//
// Why this exists: the Placeholder Selector's panel used to be `position:
// absolute` inside the trigger's container, which is wrong in two situations that
// both happen in this app — inside the Email Template modal (a scroll container
// clips it) and on a narrow screen (a 24rem panel anchored to a trigger inset from
// the screen edge runs off it). The panel is measured against the viewport here
// and drawn with `position: fixed`, so `left`/`top` are viewport coordinates.
//
// The rules, all of which the tests pin:
//   - width never exceeds the metrics' `maxWidth` nor the viewport minus its margins;
//   - horizontally the panel is shifted back inside the viewport if the preferred
//     alignment would overflow, so it is never clipped by a screen edge;
//   - vertically it opens DOWN when there is enough room, and flips UP only when
//     there is genuinely more room above than below;
//   - the height is capped by the space that actually exists, so the list scrolls
//     inside the panel instead of the panel leaving the screen.

export interface TriggerRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface PanelMetrics {
  /** Preferred panel width (24rem in the selector). */
  maxWidth: number;
  /** Preferred panel height cap. */
  maxHeight: number;
  /** Height below which the list is unusable, so the panel leans the other way. */
  minHeight: number;
  /** Distance kept between the trigger and the panel. */
  gap: number;
  /** Minimum distance kept from any screen edge. */
  viewportMargin: number;
}

/** Viewport coordinates. Only one of `top`/`bottom` is ever set. */
export interface PanelPlacement {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

/** Which edge of the trigger the panel lines up with. */
export type PanelAlignment = "start" | "end";

export const computePanelPlacement = (
  trigger: TriggerRect,
  viewport: ViewportSize,
  align: PanelAlignment,
  metrics: PanelMetrics
): PanelPlacement => {
  const { maxWidth, maxHeight, minHeight, gap, viewportMargin } = metrics;

  const width = Math.min(maxWidth, viewport.width - viewportMargin * 2);
  const preferredLeft = align === "end" ? trigger.right - width : trigger.left;
  const left = Math.min(
    Math.max(preferredLeft, viewportMargin),
    viewport.width - viewportMargin - width
  );

  const spaceBelow = viewport.height - trigger.bottom - gap - viewportMargin;
  const spaceAbove = trigger.top - gap - viewportMargin;
  const opensUp = spaceBelow < minHeight && spaceAbove > spaceBelow;
  const availableSpace = opensUp ? spaceAbove : spaceBelow;
  const height = Math.max(minHeight, Math.min(maxHeight, availableSpace));

  return opensUp
    ? { bottom: viewport.height - trigger.top + gap, left, width, maxHeight: height }
    : { top: trigger.bottom + gap, left, width, maxHeight: height };
};
