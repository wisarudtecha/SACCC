// Regression tests for the email-integration facade hook.
//
// Three contracts, each of which fails silently when broken:
//
//   1. THE LOADING CONTRACT. `isLoading` must mirror the query's own flag — a literal `true` is
//      indistinguishable from a real in-flight request and leaves the section on its skeleton
//      forever (this exact bug shipped once in `useOrgMapSettings`).
//   2. THE WRITE CONTRACT. A blank password field must not travel, or saving any other field
//      wipes the stored mail credential. A rejected write must not report success, or the screen
//      announces a save that never happened.
//   3. THE EMPTY-IS-NOT-AN-ERROR CONTRACT. A tenant that has never configured mail must land on a
//      state that allows the first Save; a genuine read failure must not be dressed up as that
//      state, because defaults plus an enabled Save would overwrite a configuration that is
//      really there.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEmailIntegration, type UseEmailIntegrationResult } from "./useEmailIntegration";

const state = vi.hoisted(() => ({
  orgId: "org-1" as string,
  isMock: false,
  queryLoading: false,
  isError: false,
  error: undefined as unknown,
  data: undefined as unknown,
  lastSkip: undefined as boolean | undefined,
  lastMutationArg: undefined as unknown,
  mutationRejects: false,
  mutationResponse: undefined as unknown,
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

vi.mock("@/core/store/api/emailIntegrationApi", () => ({
  useGetEmailIntegrationQuery: (
    _arg: { orgId: string },
    options?: { skip?: boolean }
  ) => {
    state.lastSkip = options?.skip;
    return {
      currentData: state.data,
      isLoading: state.queryLoading,
      isFetching: false,
      isError: state.isError,
      error: state.error,
      refetch: () => undefined,
    };
  },
  useSetEmailIntegrationMutation: () => [
    (arg: unknown) => {
      state.lastMutationArg = arg;
      return {
        unwrap: async () => {
          if (state.mutationRejects) {
            throw new Error("rejected");
          }
          return state.mutationResponse;
        },
      };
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

let captured: UseEmailIntegrationResult | null = null;
let container: HTMLDivElement;
let root: Root;

function Probe(): null {
  captured = useEmailIntegration();
  return null;
}

const render = async (): Promise<UseEmailIntegrationResult> => {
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
  state.lastSkip = undefined;
  state.lastMutationArg = undefined;
  state.mutationRejects = false;
  state.mutationResponse = undefined;

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("load contract", () => {
  it("mirrors the query's loading flag instead of a constant", async () => {
    state.queryLoading = true;
    const loading = await render();
    expect(loading.isLoading).toBe(true);
    expect(loading.loadState).toBe("loading");

    state.queryLoading = false;
    state.data = { status: "0", msg: "Success", data: { host: "smtp.example.com" } };
    const settled = await render();
    expect(settled.isLoading).toBe(false);
    expect(settled.loadState).toBe("ready");
    expect(settled.loaded.host).toBe("smtp.example.com");
  });

  it("reads a never-configured tenant as empty, with schema defaults", async () => {
    state.data = { status: "0", msg: "Success", data: null };
    const hook = await render();
    expect(hook.loadState).toBe("empty");
    expect(hook.loaded.host).toBe("");
    expect(hook.loaded.port).toBe(587);
  });

  it("reads a confirmed-missing record as empty, so the first Save is reachable", async () => {
    // The BFF answers a missing record with a failure envelope whose wording says so. Treating it
    // as an error would leave a fresh tenant unable to configure mail at all.
    // The rejection shape is `hybridBaseQuery`'s, not a bare envelope: the envelope rides in
    // `data` because that is where `readMutationError` looks for the server's own wording.
    state.isError = true;
    state.error = {
      status: "ENVELOPE_ERROR",
      data: { status: "-1", msg: "Failure", data: null, desc: "Email integration not found" },
      error: "Email integration not found",
    };
    const hook = await render();
    expect(hook.loadState).toBe("empty");
  });

  it("reads the LIVE not-configured answer as empty (captured 2026-12-17)", async () => {
    // Measured against staging with a real session, not guessed:
    //
    //   { status: "-1", msg: "Failure", data: null,
    //     desc: "Email integration not configured" }
    //
    // The first version of `isNotStoredMessage` matched "not found" only, so a tenant that had
    // never set mail up was shown "Could not load the mail settings" with Save disabled — the one
    // state from which the configuration can never be created.
    state.isError = true;
    state.error = {
      status: "ENVELOPE_ERROR",
      data: {
        status: "-1",
        msg: "Failure",
        data: null,
        desc: "Email integration not configured",
      },
      error: "Email integration not configured",
    };
    const hook = await render();
    expect(hook.loadState).toBe("empty");
    expect(hook.isLoading).toBe(false);
  });

  it("reads the captured 401 envelope as an error, not as an empty configuration", async () => {
    state.data = CAPTURED_UNAUTHORIZED;
    const hook = await render();
    expect(hook.loadState).toBe("error");
    expect(hook.loadError).toBe("Missing Authorization header");
  });

  it("keeps the last readable record across the refetch a save triggers", async () => {
    state.data = { status: "0", msg: "Success", data: { host: "smtp.example.com" } };
    await render();

    // `currentData` goes undefined while the invalidated query refetches.
    state.data = undefined;
    const refetching = await render();
    expect(refetching.loadState).toBe("ready");
    expect(refetching.loaded.host).toBe("smtp.example.com");
  });

  it("never serves the previous tenant's mail server after a tenant switch", async () => {
    // The retained record exists so a refetch cannot blank the form. It must not survive a switch:
    // `currentData` is argument-scoped, so the new tenant's first render has no data - and reusing
    // the old record there would show one tenant's SMTP credentials to another.
    state.data = { status: "0", msg: "Success", data: { host: "smtp.tenant-one.test" } };
    await render();

    state.orgId = "org-2";
    state.data = undefined;
    const switched = await render();

    expect(switched.loaded.host).toBe("");
    expect(switched.loadState).toBe("loading");
  });
});

describe("write contract", () => {
  it("always sends the password key, because the input type requires it", async () => {
    // Measured 2026-12-17: a body without `password` is refused with
    // `Field "password" of required type "String!" was not provided.` The key must therefore be
    // present even when the caller passes an empty string.
    state.data = { status: "0", msg: "Success", data: { host: "smtp.example.com" } };
    const hook = await render();
    state.mutationResponse = { status: "0", msg: "Success", data: { host: "smtp.example.com" } };

    let result: Awaited<ReturnType<UseEmailIntegrationResult["save"]>> | undefined;
    await act(async () => {
      result = await hook.save(hook.loaded, "   ");
    });

    const sent = state.lastMutationArg as Record<string, unknown>;
    expect("password" in sent).toBe(true);
    expect(sent.password).toBe("");
    expect(sent.host).toBe("smtp.example.com");
    expect(result?.ok).toBe(true);
  });

  it("sends the typed password trimmed", async () => {
    state.data = { status: "0", msg: "Success", data: {} };
    const hook = await render();
    state.mutationResponse = { status: "0", msg: "Success", data: {} };

    await act(async () => {
      await hook.save(hook.loaded, "  new-secret  ");
    });

    const sent = state.lastMutationArg as Record<string, unknown>;
    expect(sent.password).toBe("new-secret");
  });

  it("refuses to report success for the captured 401 envelope", async () => {
    state.data = { status: "0", msg: "Success", data: {} };
    const hook = await render();
    state.mutationResponse = CAPTURED_UNAUTHORIZED;

    let result: Awaited<ReturnType<UseEmailIntegrationResult["save"]>> | undefined;
    await act(async () => {
      result = await hook.save(hook.loaded, "");
    });

    expect(result?.ok).toBe(false);
    expect(result?.message).toBe("Missing Authorization header");
  });

  it("refuses to report success when the request rejects", async () => {
    state.data = { status: "0", msg: "Success", data: {} };
    const hook = await render();
    state.mutationRejects = true;

    let result: Awaited<ReturnType<UseEmailIntegrationResult["save"]>> | undefined;
    await act(async () => {
      result = await hook.save(hook.loaded, "");
    });

    expect(result?.ok).toBe(false);
  });
});

describe("mock mode", () => {
  it("never queries and round-trips a save through the session stub", async () => {
    state.isMock = true;
    const hook = await render();
    expect(state.lastSkip).toBe(true);
    expect(hook.isMock).toBe(true);

    const draft = { ...hook.loaded, host: "smtp.mock.test", fromEmail: "ops@example.com" };
    let result: Awaited<ReturnType<UseEmailIntegrationResult["save"]>> | undefined;
    await act(async () => {
      result = await hook.save(draft, "secret");
    });

    expect(result?.ok).toBe(true);
    expect(state.lastMutationArg).toBeUndefined();
    expect(result?.record?.host).toBe("smtp.mock.test");
    // The password is dropped, exactly like the real endpoint: the record never carries it.
    expect(result?.record && "password" in result.record).toBe(false);
  });
});
