// Regression tests for the external-email escalation settings hook.
//
// Four contracts, each of which fails silently when broken:
//
//   1. THE CREATE-OR-SET CONTRACT. The first write has to be `CreateConfigProperty`; a later one
//      has to be `SetConfigPropertyByKey`. Getting it backwards means either a duplicate-create
//      rejection or a Set against a row that does not exist - both surface as "the save silently
//      did nothing".
//   2. THE EMPTY-IS-NOT-AN-ERROR CONTRACT. A tenant that has never saved the key must land on a
//      state that allows the first Save. The BFF answers that with `status: "-1"`, which the
//      hybrid base query turns into a real RTK error, so the empty state is reached through the
//      error path.
//   3. THE WRITE-IS-NOT-A-SUCCESS-UNTIL-CONFIRMED CONTRACT. An unauthenticated call arrives as
//      HTTP 200 with `status: "401"`, which the shared classifier calls "unknown"; reporting
//      success on it announces a save that never happened.
//   4. THE MERGE CONTRACT. The payload is the stored document plus the edit - a key this client
//      does not model must survive, or one Save deletes data another feature wrote.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEscalationEmailSettings, type UseEscalationEmailSettingsResult } from "./useEscalationEmailSettings";

const state = vi.hoisted(() => ({
  orgId: "org-1" as string,
  isMock: false,
  queryLoading: false,
  isError: false,
  error: undefined as unknown,
  data: undefined as unknown,
  mutationResponse: undefined as unknown,
  mutationThrows: false,
  createdArg: undefined as unknown,
  setArg: undefined as unknown,
  createCalls: 0,
  setCalls: 0,
}));

vi.mock("@/cms/utils/constants", () => ({
  DEV_CONFIG: {
    get MOCK_API() {
      return state.isMock;
    },
  },
}));

vi.mock("@/core/hooks/useAuth", () => ({
  useAuth: () => ({ state: { user: { orgId: state.orgId } } }),
}));

const mutationResult = () => ({
  unwrap: async () => {
    if (state.mutationThrows) {
      throw new Error("rejected");
    }
    return state.mutationResponse;
  },
});

vi.mock("@/core/store/api/configPropertyApi", () => ({
  useGetConfigPropertyByKeyQuery: (_arg: unknown, options?: { skip?: boolean }) => {
    // The skip flag is not asserted directly; reading it keeps the mock honest about the shape
    // the hook is allowed to pass.
    void options;
    return {
      currentData: state.data,
      isLoading: state.queryLoading,
      isFetching: false,
      isError: state.isError,
      error: state.error,
      refetch: () => undefined,
    };
  },
  useCreateConfigPropertyMutation: () => [
    (arg: unknown) => {
      state.createdArg = arg;
      state.createCalls += 1;
      return mutationResult();
    },
    { isLoading: false },
  ],
  useSetConfigPropertyByKeyMutation: () => [
    (arg: unknown) => {
      state.setArg = arg;
      state.setCalls += 1;
      return mutationResult();
    },
    { isLoading: false },
  ],
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The captured unauthenticated answer, measured against staging on 2026-12-15. */
const CAPTURED_UNAUTHORIZED = {
  status: "401",
  msg: "Unauthorized",
  data: null,
  desc: "Missing Authorization header",
};

/** What `GetConfigPropertyByKey` answers for a key that has never been saved. */
const CAPTURED_NOT_STORED = {
  status: "-1",
  msg: "Failure",
  data: null,
  desc: "Config property not found",
};

const PROP_KEY = "org.escalation.email.external";

const storedRow = (propVal: Record<string, unknown>) => ({
  status: "0",
  msg: "Success",
  data: { propKey: PROP_KEY, propVal },
});

let captured: UseEscalationEmailSettingsResult | null = null;
let container: HTMLDivElement;
let root: Root;

function Probe(): null {
  captured = useEscalationEmailSettings();
  return null;
}

const render = async (): Promise<UseEscalationEmailSettingsResult> => {
  await act(async () => {
    root.render(<Probe />);
  });
  if (!captured) {
    throw new Error("the probe component did not run");
  }
  return captured;
};

beforeEach(() => {
  captured = null;
  state.orgId = "org-1";
  state.isMock = false;
  state.queryLoading = false;
  state.isError = false;
  state.error = undefined;
  state.data = undefined;
  state.mutationResponse = undefined;
  state.mutationThrows = false;
  state.createdArg = undefined;
  state.setArg = undefined;
  state.createCalls = 0;
  state.setCalls = 0;

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe("useEscalationEmailSettings", () => {
  it("mirrors the query's own loading flag instead of a literal", async () => {
    state.queryLoading = false;
    const settled = await render();
    expect(settled.isLoading).toBe(false);

    state.queryLoading = true;
    const loading = await render();
    expect(loading.isLoading).toBe(true);
  });

  it("treats a key that was never saved as empty, not as an error", async () => {
    state.isError = true;
    state.error = { data: CAPTURED_NOT_STORED };

    const result = await render();

    expect(result.loadState).toBe("empty");
    expect(result.loadError).toContain("Config property not found");
    expect(result.loaded).toEqual({ assign: { mode: "auto" }, maxLimit: 3 });
  });

  it("treats an unauthenticated read as an error, not as an empty key", async () => {
    state.data = CAPTURED_UNAUTHORIZED;

    const result = await render();

    expect(result.loadState).toBe("error");
    expect(result.loadError).toContain("Missing Authorization header");
  });

  it("CREATES the key on the first save", async () => {
    state.isError = true;
    state.error = { data: CAPTURED_NOT_STORED };
    state.mutationResponse = storedRow({ assign: { mode: "manual" }, maxLimit: 5 });
    const result = await render();

    await act(async () => {
      await result.save({ assign: { mode: "manual" }, maxLimit: 5 });
    });

    expect(state.createdArg).toEqual({
      propKey: PROP_KEY,
      propVal: { assign: { mode: "manual" }, maxLimit: 5 },
    });
    expect(state.setArg).toBeUndefined();
  });

  it("SETS the key once it exists", async () => {
    state.data = storedRow({ assign: { mode: "auto" }, maxLimit: 3 });
    state.mutationResponse = storedRow({ assign: { mode: "manual" }, maxLimit: 5 });
    const result = await render();

    await act(async () => {
      await result.save({ assign: { mode: "manual" }, maxLimit: 5 });
    });

    expect(state.setArg).toEqual({
      propKey: PROP_KEY,
      propVal: { assign: { mode: "manual" }, maxLimit: 5 },
    });
    expect(state.createdArg).toBeUndefined();
  });

  it("keeps keys this client does not model", async () => {
    state.data = storedRow({ assign: { mode: "auto" }, maxLimit: 3, futureKey: "keep-me" });
    state.mutationResponse = storedRow({ assign: { mode: "auto" }, maxLimit: 5 });
    const result = await render();

    await act(async () => {
      await result.save({ assign: { mode: "auto" }, maxLimit: 5 });
    });

    expect(state.setArg).toMatchObject({
      propVal: { assign: { mode: "auto" }, maxLimit: 5, futureKey: "keep-me" },
    });
  });

  it("does not CREATE twice inside the post-create refetch window", async () => {
    // After a confirmed create the tag is invalidated and the read refetches - but until that
    // request lands, `loadState` is still "empty". A second Save in that window must SET, not
    // CREATE again: a create against an existing key is rejected, and the admin would be told their
    // perfectly good second edit was "not saved".
    state.isError = true;
    state.error = { data: CAPTURED_NOT_STORED };
    state.mutationResponse = storedRow({ assign: { mode: "auto" }, maxLimit: 3 });
    const result = await render();

    await act(async () => {
      await result.save({ assign: { mode: "auto" }, maxLimit: 4 });
    });
    // The refetch has not landed yet: `state` still says "not stored".
    await act(async () => {
      await result.save({ assign: { mode: "auto" }, maxLimit: 5 });
    });

    expect(state.createCalls).toBe(1);
    expect(state.setCalls).toBe(1);
  });

  it("does not report an unauthenticated write as a success", async () => {
    state.isError = true;
    state.error = { data: CAPTURED_NOT_STORED };
    state.mutationResponse = CAPTURED_UNAUTHORIZED;
    const result = await render();

    let outcome: { ok: boolean; message?: string } | undefined;
    await act(async () => {
      outcome = await result.save({ assign: { mode: "auto" }, maxLimit: 4 });
    });

    // The shared helper reads `desc` before `msg`, so the sentence is the server's detail - the
    // same expectation the Email tab's hook test pins for the identical captured envelope.
    expect(outcome).toEqual({ ok: false, message: "Missing Authorization header" });
  });

  it("does not report a rejected write as a success, and never throws", async () => {
    state.isError = true;
    state.error = { data: CAPTURED_NOT_STORED };
    state.mutationThrows = true;
    const result = await render();

    let outcome: { ok: boolean; message?: string } | undefined;
    await act(async () => {
      outcome = await result.save({ assign: { mode: "auto" }, maxLimit: 4 });
    });

    expect(outcome?.ok).toBe(false);
    expect(outcome?.message).toBe("rejected");
  });
});
