// src/core/store/slices/entitlementSlice.test.ts
//
// The thunk's job is narrow but easy to get backwards: decide whether a failed read
// means "nothing provisioned" (baseline, D4) or "we do not know" (deny). It is
// exercised here with the config-property endpoint mocked, because the real one
// needs a token and a BFF.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import type { ApiResponse } from "@/core/types";
import entitlementReducer, { loadEntitlements } from "./entitlementSlice";

const ORG_ID = "0f2b6c1e-0000-4000-8000-000000000001";

const apiState = vi.hoisted(() => ({
  response: null as unknown,
  rejection: null as unknown,
  calls: [] as { args: unknown; options: unknown }[],
  unsubscribed: 0,
}));

// `initiate(...)` returns a thunk; dispatching it resolves to the request object, so
// the mock has to be a function that RETURNS a function.
vi.mock("@/core/store/api/configPropertyApi", () => ({
  configPropertyApi: {
    endpoints: {
      getConfigPropertyByKey: {
        initiate: (args: unknown, options: unknown) => () => {
          apiState.calls.push({ args, options });
          return {
            unwrap: () =>
              apiState.rejection
                ? Promise.reject(apiState.rejection)
                : Promise.resolve(apiState.response),
            abort: () => undefined,
            unsubscribe: () => {
              apiState.unsubscribed += 1;
            },
          };
        },
      },
    },
  },
}));

const validDoc = () => ({
  schemaVersion: 1,
  plan: "professional",
  skus: ["CC-CORE", "CC-KB", "CC-CHAT"],
  features: ["entitlement.core", "entitlement.kb", "entitlement.chat"],
  limits: { maxAgents: 120 },
});

const envelope = (status: unknown, data?: unknown, desc?: string): ApiResponse<unknown> =>
  ({ status, msg: desc, desc, data }) as unknown as ApiResponse<unknown>;

const makeStore = () => configureStore({ reducer: { entitlements: entitlementReducer } });

beforeEach(() => {
  apiState.response = null;
  apiState.rejection = null;
  apiState.calls = [];
  apiState.unsubscribed = 0;
});

describe("loadEntitlements — API source", () => {
  it("reads the tenant's document and records where it came from", async () => {
    apiState.response = envelope(
      "0",
      {
        id: 5,
        orgId: ORG_ID,
        propKey: "org.entitlement.properties",
        propVal: validDoc(),
        updatedAt: "2026-11-27T08:00:00Z",
      },
      "success",
    );

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    const state = store.getState().entitlements;
    expect(state.status).toBe("ready");
    expect(state.source).toBe("api");
    expect(state.loadedForOrg).toBe(ORG_ID);
    expect(state.data?.features).toContain("entitlement.chat");
    expect(state.updatedAt).toBe("2026-11-27T08:00:00Z");
    expect(state.error).toBeNull();
    // The cache entry must not linger: the values were copied into Redux.
    expect(apiState.unsubscribed).toBe(1);
  });

  it("asks for the tenant-scoped config-property key", async () => {
    apiState.response = envelope("0", null, "success");

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    expect(apiState.calls[0].args).toEqual({
      propKey: "org.entitlement.properties",
      orgId: ORG_ID,
    });
    expect(apiState.calls[0].options).toEqual({ forceRefetch: false });
  });

  it("bypasses the cache when the refresh button asks it to", async () => {
    apiState.response = envelope("0", null, "success");

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID, force: true }));

    expect(apiState.calls[0].options).toEqual({ forceRefetch: true });
  });
});

describe("loadEntitlements — a missing key falls back to the baseline", () => {
  it("treats the BFF's 'not found' rejection as 'not provisioned', not as an error", async () => {
    // The hybrid base query converts `status: "-1"` into a rejection, so the most
    // common state of all arrives through the catch path.
    apiState.rejection = { data: { desc: "Config property not found" } };

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    const state = store.getState().entitlements;
    expect(state.status).toBe("not_provisioned");
    expect(state.source).toBe("fallback");
    expect(state.data?.features).toContain("entitlement.kb");
    expect(state.data?.features).not.toContain("entitlement.gis");
    expect(state.error).toBeNull();
  });
});

describe("loadEntitlements — the bootstrap's retry guard", () => {
  it("stamps the tenant when the request starts, not only when it settles", async () => {
    // The bootstrap effect keys off `loadedForOrg`. If that were only written on
    // settle, the idle→loading transition would re-run the effect with a null org and
    // dispatch a second, redundant request for the same tenant.
    apiState.response = envelope("0", null, "success");

    const store = makeStore();
    const pending = store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    expect(store.getState().entitlements.status).toBe("loading");
    expect(store.getState().entitlements.loadedForOrg).toBe(ORG_ID);

    await pending;
  });
});

describe("loadEntitlements — a failed read denies", () => {
  it("records the error and leaves nothing to enforce", async () => {
    apiState.rejection = { data: { desc: "Unauthorized" } };

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    const state = store.getState().entitlements;
    expect(state.status).toBe("error");
    expect(state.data).toBeNull();
    expect(state.error).toBe("Unauthorized");
    // Marked so the bootstrap does not hot-loop the same failing tenant.
    expect(state.loadedForOrg).toBe(ORG_ID);
  });

  it("denies when the row belongs to another organisation", async () => {
    apiState.response = envelope(
      "0",
      { orgId: "another-tenant", propVal: validDoc() },
      "success",
    );

    const store = makeStore();
    await store.dispatch(loadEntitlements({ orgId: ORG_ID }));

    const state = store.getState().entitlements;
    expect(state.status).toBe("error");
    expect(state.data).toBeNull();
  });
});
