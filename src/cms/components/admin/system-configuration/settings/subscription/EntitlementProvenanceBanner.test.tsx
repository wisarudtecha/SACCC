// src/cms/components/admin/system-configuration/settings/subscription/EntitlementProvenanceBanner.test.tsx
//
// One case per situation the banner exists to tell apart. All of them used to look
// identical on screen (an Essential-looking package), which is precisely the bug:
// "bought the small package", "nothing provisioned yet" and "we cannot read it" are
// three different facts, and only the last two need the administrator to act.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const entState = vi.hoisted(() => ({
  status: "ready" as string,
  source: "api" as string | null,
  isLoading: false,
  issues: [] as string[],
  error: null as string | null,
  documentVersion: null as number | null,
  updatedAt: null as string | null,
}));

vi.mock("@/core/hooks/useEntitlements", () => ({
  useEntitlements: () => ({ ...entState }),
}));

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}(${Object.values(params).join(",")})` : key,
    language: "en",
  }),
}));

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const mount = async (onRefresh: () => void = () => undefined) => {
  const { EntitlementProvenanceBanner } = await import("./EntitlementProvenanceBanner");

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root.render(<EntitlementProvenanceBanner onRefresh={onRefresh} />);
  });
};

const text = () => container.textContent ?? "";

const reset = () => {
  entState.status = "ready";
  entState.source = "api";
  entState.isLoading = false;
  entState.issues = [];
  entState.error = null;
  entState.documentVersion = null;
  entState.updatedAt = null;
};

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  reset();
});

describe("EntitlementProvenanceBanner", () => {
  it("says the platform provisioned the package and when it changed", async () => {
    entState.updatedAt = "2026-11-27T08:00:00Z";

    await mount();

    expect(text()).toContain("entitlement.subscription.provenance_source_api");
    expect(text()).toContain("entitlement.subscription.provenance_updated_at");
    expect(text()).toContain("2026");
    expect(text()).toContain("entitlement.subscription.provenance_refresh");
  });

  it("flags sample data in mock mode", async () => {
    entState.source = "fixture";

    await mount();

    expect(text()).toContain("entitlement.subscription.provenance_source_fixture");
  });

  it("explains that nothing is provisioned and the basic package applies", async () => {
    entState.status = "not_provisioned";
    entState.source = "fallback";

    await mount();

    expect(text()).toContain("entitlement.subscription.provenance_source_fallback");
    expect(text()).toContain("entitlement.subscription.provenance_state_not_provisioned");
  });

  it("shows the document version for an unreadable document", async () => {
    entState.status = "invalid";
    entState.documentVersion = 2;
    entState.issues = ["schemaVersion 2 is not supported (this client supports 1)"];

    await mount();

    expect(text()).toContain("entitlement.subscription.provenance_state_invalid(2)");
    expect(text()).toContain("schemaVersion 2 is not supported");
  });

  it("falls back to the version-less wording when the version is unknown", async () => {
    entState.status = "invalid";
    entState.documentVersion = null;

    await mount();

    expect(text()).toContain(
      "entitlement.subscription.provenance_state_invalid_unknown_version",
    );
  });

  it("announces a failed read as an alert with the server's wording", async () => {
    entState.status = "error";
    entState.error = "Unauthorized";

    await mount();

    expect(text()).toContain("entitlement.subscription.provenance_state_error");
    expect(text()).toContain("Unauthorized");
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("stays out of the way while the section is still loading", async () => {
    entState.status = "loading";
    entState.isLoading = true;

    await mount();

    expect(text()).toBe("");
  });

  it("calls back when refresh is pressed", async () => {
    const onRefresh = vi.fn();
    await mount(onRefresh);

    const button = Array.from(container.querySelectorAll("button")).find((element) =>
      element.textContent?.includes("entitlement.subscription.provenance_refresh"),
    );
    expect(button).toBeDefined();

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
