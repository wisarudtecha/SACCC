// src/core/utils/floatingPanel.test.ts
//
// Pins the rule that keeps the Placeholder Selector's panel on screen. Every case
// here is a real situation: the selector is used inside the Email Template modal
// (a scroll container that clips absolute children) and on a phone, where a 24rem
// panel anchored to an inset trigger used to run off the left edge by 32px.
import { describe, expect, it } from "vitest";
import {
  computePanelPlacement,
  type PanelMetrics,
  type TriggerRect,
  type ViewportSize
} from "./floatingPanel";

const metrics: PanelMetrics = {
  maxWidth: 384,
  maxHeight: 384,
  minHeight: 200,
  gap: 8,
  viewportMargin: 8
};

const trigger = (partial: Partial<TriggerRect> = {}): TriggerRect => ({
  top: 160,
  bottom: 200,
  left: 600,
  right: 740,
  ...partial
});

const desktop: ViewportSize = { width: 1366, height: 768 };
const phone: ViewportSize = { width: 390, height: 780 };

describe("computePanelPlacement", () => {
  it("lines the panel up with the trigger's left edge when aligned to start", () => {
    const placement = computePanelPlacement(trigger({ left: 600, right: 740 }), desktop, "start", metrics);

    expect(placement.left).toBe(600);
    expect(placement.width).toBe(384);
    expect(placement.top).toBe(208);
    expect(placement.bottom).toBeUndefined();
  });

  it("lines the panel up with the trigger's right edge when aligned to end", () => {
    // The rich text toolbar: the trigger sits at the right end of the editor, so a
    // left-aligned 24rem panel would run past the modal and the window.
    const placement = computePanelPlacement(trigger({ left: 900, right: 1040 }), desktop, "end", metrics);

    expect(placement.left).toBe(1040 - 384);
    expect(placement.left + placement.width).toBe(1040);
  });

  it("keeps the panel inside the viewport on a phone, whichever edge it aligns to", () => {
    const narrowTrigger = trigger({ left: 210, right: 350 });

    for (const align of ["start", "end"] as const) {
      const placement = computePanelPlacement(narrowTrigger, phone, align, metrics);
      expect(placement.width).toBeLessThanOrEqual(phone.width - metrics.viewportMargin * 2);
      expect(placement.left).toBeGreaterThanOrEqual(metrics.viewportMargin);
      expect(placement.left + placement.width).toBeLessThanOrEqual(
        phone.width - metrics.viewportMargin
      );
    }
  });

  it("never exceeds the preferred width on a wide screen", () => {
    expect(computePanelPlacement(trigger(), desktop, "end", metrics).width).toBe(metrics.maxWidth);
  });

  it("opens downwards when there is room below", () => {
    const placement = computePanelPlacement(trigger({ top: 100, bottom: 140 }), desktop, "start", metrics);

    expect(placement.top).toBe(140 + metrics.gap);
    expect(placement.maxHeight).toBe(metrics.maxHeight);
  });

  it("flips upwards when the trigger is near the bottom of the screen", () => {
    const placement = computePanelPlacement(
      trigger({ top: 700, bottom: 730 }),
      desktop,
      "start",
      metrics
    );

    // Anchored by its bottom edge, above the trigger.
    expect(placement.top).toBeUndefined();
    expect(placement.bottom).toBe(desktop.height - 700 + metrics.gap);
    expect((placement.bottom ?? 0) + placement.maxHeight).toBeLessThanOrEqual(desktop.height);
  });

  it("caps the height by the space that actually exists", () => {
    // 120px under the trigger: too short for the preferred 384px, and there is more
    // room above, so it flips rather than shrinking to a sliver.
    const placement = computePanelPlacement(
      trigger({ top: 600, bottom: 640 }),
      { width: 1366, height: 768 },
      "start",
      metrics
    );
    expect(placement.bottom).toBeDefined();

    // With no room above either, it stays below and shrinks to the available space.
    const cramped = computePanelPlacement(
      trigger({ top: 8, bottom: 48 }),
      { width: 1366, height: 260 },
      "start",
      metrics
    );
    expect(cramped.top).toBe(56);
    expect(cramped.maxHeight).toBe(200);
  });

  it("keeps a usable minimum height even in a tiny viewport", () => {
    const placement = computePanelPlacement(trigger({ top: 0, bottom: 20 }), { width: 300, height: 220 }, "end", metrics);

    expect(placement.maxHeight).toBe(metrics.minHeight);
  });

  it("is not placed above the top of the screen when it flips up", () => {
    const placement = computePanelPlacement(trigger({ top: 380, bottom: 410 }), { width: 900, height: 420 }, "start", metrics);

    expect(placement.bottom).toBe(420 - 380 + metrics.gap);
    expect(placement.maxHeight).toBeLessThanOrEqual(380 - metrics.gap - metrics.viewportMargin);
  });
});
