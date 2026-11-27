// src/core/hooks/useEntitlements.test.tsx
//
// Pins the FAIL-CLOSED contract of `useEntitlements` — the property that makes
// switching the entitlement source to a backend endpoint safe:
//
//   resolved + granted        → hasFeature true
//   resolved + not granted    → hasFeature false
//   not_provisioned (baseline)→ hasFeature follows the baseline
//   invalid / error / loading → hasFeature FALSE for everything paid
//
// `isLocked` is asserted separately: it must stay false while unresolved (badge
// semantics), which is exactly why gates are not allowed to use it.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { afterEach, describe, expect, it } from "vitest";
import entitlementReducer, {
  loadEntitlements,
  type EntitlementState,
} from "@/core/store/slices/entitlementSlice";
import { buildBaselineEntitlements } from "@/core/config/entitlements/entitlementDocument";
import type { EntitlementFeature, TenantEntitlements } from "@/core/types/entitlement";
import { useEntitlements } from "./useEntitlements";

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORG_ID = "0f2b6c1e-0000-4000-8000-000000000001";

const initialEntitlementState = entitlementReducer(undefined, {
  type: "@@INIT",
}) as EntitlementState;

const entitlementSet = (
  features: EntitlementFeature[],
): TenantEntitlements => ({
  orgId: ORG_ID,
  plan: "professional",
  skus: ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT"],
  features,
  limits: {
    maxAgents: 120,
    maxStorageGB: 50,
    maxCasesPerMonth: 20000,
    maxAPICallsPerDay: 50000,
  },
  seats: { used: null, max: 120 },
});

type HookValue = ReturnType<typeof useEntitlements>;

let container: HTMLDivElement;
let root: Root;
const captured: { value: HookValue | null } = { value: null };

function Probe() {
  captured.value = useEntitlements();
  return null;
}

const mount = (state: Partial<EntitlementState>): void => {
  const store = configureStore({
    reducer: { entitlements: entitlementReducer },
    preloadedState: {
      entitlements: { ...initialEntitlementState, ...state },
    },
  });

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(
      <Provider store={store}>
        <Probe />
      </Provider>,
    );
  });

  if (!captured.value) {
    throw new Error("useEntitlements did not render");
  }
};

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  captured.value = null;
});

describe("useEntitlements — resolved states", () => {
  it("grants only the features the tenant holds", () => {
    mount({
      status: "ready",
      source: "api",
      data: entitlementSet(["entitlement.core", "entitlement.kb"]),
    });

    const value = captured.value!;
    expect(value.isLoading).toBe(false);
    expect(value.isResolved).toBe(true);
    expect(value.hasFeature("entitlement.kb")).toBe(true);
    expect(value.hasFeature("entitlement.gis")).toBe(false);
    expect(value.isLocked("entitlement.gis")).toBe(true);
  });

  it("uses the baseline while the tenant is not provisioned", () => {
    mount({
      status: "not_provisioned",
      source: "fallback",
      data: buildBaselineEntitlements(ORG_ID),
    });

    const value = captured.value!;
    expect(value.isResolved).toBe(true);
    expect(value.hasFeature("entitlement.kb")).toBe(true);
    expect(value.hasFeature("entitlement.gis")).toBe(false);
  });
});

describe("useEntitlements — unresolved states deny capability", () => {
  it("denies every feature after a failed read, while isLocked stays false", () => {
    mount({
      status: "error",
      error: "Unauthorized",
      data: null,
    });

    const value = captured.value!;
    expect(value.isLoading).toBe(false);
    expect(value.isSettled).toBe(true);
    expect(value.isResolved).toBe(false);
    expect(value.hasFeature("entitlement.core")).toBe(false);
    expect(value.hasAnyFeature(["entitlement.kb", "entitlement.gis"])).toBe(false);
    expect(value.getLimit("maxAgents")).toBeNull();
    // Badge semantics: not "locked" because we simply do not know yet.
    expect(value.isLocked("entitlement.core")).toBe(false);
  });

  it("denies every feature when the stored document is invalid", () => {
    mount({ status: "invalid", documentVersion: 2, data: null });

    const value = captured.value!;
    expect(value.isResolved).toBe(false);
    expect(value.hasFeature("entitlement.kb")).toBe(false);
    expect(value.documentVersion).toBe(2);
  });

  it("stays neutral (no grant, no lock) while loading", () => {
    mount({ status: "loading", data: null });

    const value = captured.value!;
    expect(value.isLoading).toBe(true);
    expect(value.isSettled).toBe(false);
    expect(value.hasFeature("entitlement.kb")).toBe(false);
    expect(value.isLocked("entitlement.kb")).toBe(false);
  });
});

describe("entitlementSlice — a rejected load leaves nothing to enforce", () => {
  it("stores the error, clears the data and marks the org attempted", () => {
    const store = configureStore({
      reducer: { entitlements: entitlementReducer },
      preloadedState: {
        entitlements: {
          ...initialEntitlementState,
          status: "loading",
          data: entitlementSet(["entitlement.kb"]),
        },
      },
    });

    // Dispatched as a literal rejected action: `loadEntitlements.rejected(...)`
    // does not carry `meta.arg`, and the org stamp is exactly what this asserts.
    // Since PR-B the argument is the `{ orgId }` object, not a bare string.
    store.dispatch({
      type: loadEntitlements.rejected.type,
      error: { name: "Error", message: "boom" },
      meta: { arg: { orgId: "org-attempted" }, requestStatus: "rejected" },
    });

    const state = store.getState().entitlements;
    expect(state.status).toBe("error");
    expect(state.data).toBeNull();
    expect(state.error).toBe("boom");
    // Recorded so the bootstrap hook does not hot-loop the same failing org.
    expect(state.loadedForOrg).toBe("org-attempted");
  });
});
