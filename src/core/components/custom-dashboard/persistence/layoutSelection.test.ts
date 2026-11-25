// Pins the resolution rules that make "wait for the list before selecting" necessary:
// an explicitly requested id that the list does not contain falls back to the default, so
// selecting a just-created layout before the list refetch lands would silently send the
// user back to the previous layout.
//
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSelectedLayout } from "./layoutSelection";
import type { DashboardLayoutSummary } from "@/core/types/dashboardLayout";

const summary = (id: string, overrides: Partial<DashboardLayoutSummary> = {}): DashboardLayoutSummary => ({
  id,
  name: id,
  isShared: false,
  isDefault: false,
  orgId: "org-1",
  createdBy: "user-1",
  lastModified: "2026-10-05T00:00:00.000Z",
  ...overrides,
});

const layouts = [summary("layout-first"), summary("layout-default", { isDefault: true })];

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveSelectedLayout", () => {
  it("prefers the explicitly requested id", () => {
    expect(resolveSelectedLayout(layouts, "layout-first")?.id).toBe("layout-first");
  });

  it("falls back to the default layout when the requested id is not in the list", () => {
    // The fallback the action layer must not trigger: a just-created id is absent from
    // `layouts` until the list refetch lands.
    expect(resolveSelectedLayout(layouts, "layout-just-created")?.id).toBe("layout-default");
  });

  it("prefers the remembered id when no id is requested", () => {
    localStorage.setItem("dashboard:lastLayoutId", "layout-first");
    expect(resolveSelectedLayout(layouts, null)?.id).toBe("layout-first");
  });
});
