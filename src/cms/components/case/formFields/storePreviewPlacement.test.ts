import { describe, expect, it } from "vitest";
import {
  STORE_PREVIEW_SIDE_BREAKPOINT_PX,
  computeStorePreviewHoverPlacement
} from "./storePreviewPlacement";

const anchor = { top: 200, bottom: 236, left: 29, right: 629 };

describe("computeStorePreviewHoverPlacement", () => {
  it("places the hover preview to the right on a large viewport", () => {
    const placement = computeStorePreviewHoverPlacement(anchor, { width: 1440, height: 900 });

    expect(placement.left).toBe(anchor.right + 8);
    expect(placement.width).toBe(420);
    expect(placement.top).toBe(200);
    expect(placement.left + placement.width).toBeLessThanOrEqual(1440 - 12);
    expect(placement.bottom).toBeUndefined();
  });

  it("switches at the large/small breakpoint", () => {
    const belowBreakpoint = computeStorePreviewHoverPlacement(anchor, {
      width: STORE_PREVIEW_SIDE_BREAKPOINT_PX - 1,
      height: 900
    });
    expect(belowBreakpoint.left).toBe(29);
    expect(belowBreakpoint.top).toBe(anchor.bottom + 8);
    expect(belowBreakpoint.bottom).toBeUndefined();

    const atBreakpoint = computeStorePreviewHoverPlacement(anchor, {
      width: STORE_PREVIEW_SIDE_BREAKPOINT_PX,
      height: 900
    });
    expect(atBreakpoint.left).toBe(anchor.right + 8);
  });

  it("places the hover preview below on a small viewport", () => {
    const placement = computeStorePreviewHoverPlacement(anchor, { width: 390, height: 844 });

    expect(placement.top).toBe(anchor.bottom + 8);
    expect(placement.left).toBe(12);
    expect(placement.width).toBe(390 - 24);
    expect(placement.bottom).toBeUndefined();
  });

  it("shrinks to the available right-side width or flips left when right side is tight", () => {
    const shrunk = computeStorePreviewHoverPlacement(
      { top: 200, bottom: 236, left: 700, right: 1000 },
      { width: 1280, height: 900 }
    );
    expect(shrunk.left).toBe(1008);
    expect(shrunk.width).toBe(260);
    expect(shrunk.left + shrunk.width).toBeLessThanOrEqual(1280 - 12);

    const flipped = computeStorePreviewHoverPlacement(
      { top: 200, bottom: 236, left: 900, right: 1230 },
      { width: 1280, height: 900 }
    );
    expect(flipped.left).toBe(900 - 8 - 420);
    expect(flipped.left + flipped.width).toBeLessThanOrEqual(900 - 8);
  });

  it("clamps the vertical position inside the viewport", () => {
    const placement = computeStorePreviewHoverPlacement(
      { top: 860, bottom: 896, left: 100, right: 600 },
      { width: 1440, height: 900 }
    );
    expect(placement.top).toBe(900 - 12 - placement.maxHeight);
    expect(placement.top).toBeGreaterThanOrEqual(12);
    expect(placement.top + placement.maxHeight).toBeLessThanOrEqual(900 - 12);
  });
});
