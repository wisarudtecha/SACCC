// The runtime reader for the org's per-sub-type assignment mode (Plan 2, decisions
// A1/A3): a projection of the ONE org settings document, answering a single question -
// "what did this org choose for this case sub-type?".
//
// Three contracts are pinned here, all silent when wrong:
//   1. it is a projection - no request, no cache of its own (A1);
//   2. an unknown or EMPTY sub-type id resolves to `null`, never to "not set" (A3).
//      The caller needs to tell "the org has not configured this" from "we do not even
//      know which sub-type this is", and showing a settings notice on the strength of a
//      missing id would be a guess;
//   3. `enabled` is forwarded, so the assign-officer modal does not fetch for every
//      case page it is mounted (closed) on.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssignmentModeEntry } from "@/core/types/organization";
import {
  useOrgAssignmentMode,
  type UseOrgAssignmentModeResult,
} from "./useOrgAssignmentMode";

const state = vi.hoisted(() => ({
  entries: [] as AssignmentModeEntry[],
  lastOptions: undefined as { enabled?: boolean } | undefined,
}));

vi.mock("./useOrgConfigProperties", async () => {
  const { buildDefaultOrgConfigProperties } = await import("@/cms/utils/orgConfigProperties");
  const base = buildDefaultOrgConfigProperties("org-1");
  return {
    useOrgConfigProperties: (options?: { enabled?: boolean }) => {
      state.lastOptions = options;
      return {
        loaded: { ...base, assignmentMode: state.entries },
        rawDocument: {},
        savedMeta: {},
        loadState: "ready",
        loadError: "",
        isLoading: false,
        isFetching: false,
        isMock: false,
        isSaving: false,
        save: async () => ({ ok: true }),
        reload: () => undefined,
      };
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let captured: UseOrgAssignmentModeResult | null = null;
let container: HTMLDivElement;
let root: Root;

function Probe({ enabled }: { enabled?: boolean }): null {
  captured = useOrgAssignmentMode({ enabled });
  return null;
}

const mount = () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
};

const render = async (enabled?: boolean) => {
  await act(async () => {
    root.render(<Probe enabled={enabled} />);
  });
  if (!captured) {
    throw new Error("the probe component did not run");
  }
  return captured;
};

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  captured = null;
  state.entries = [];
  state.lastOptions = undefined;
});

describe("useOrgAssignmentMode", () => {
  it("projects the document's assignmentMode entries", async () => {
    state.entries = [
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["b"] },
    ];
    mount();

    const result = await render();

    expect(result.entries).toEqual(state.entries);
  });

  it("resolves one sub-type to its single choice", async () => {
    state.entries = [{ type: "assignment", mode: "manual", caseSubTypes: ["b"] }];
    mount();

    const result = await render();

    expect(result.resolve("b")).toEqual({ target: "assignment", mode: "manual" });
    expect(result.resolve("z")).toBeNull();
  });

  it("answers null for an empty id instead of pretending the org left it unset", async () => {
    state.entries = [{ type: "pic", mode: "auto", caseSubTypes: [""] }];
    mount();

    const result = await render();

    // The catalogue id was missing, not the configuration: the two must not look alike.
    expect(result.resolve("")).toBeNull();
  });

  it("forwards enabled to the document hook", async () => {
    mount();

    await render(false);

    expect(state.lastOptions).toEqual({ enabled: false });
  });

  it("reports the document's own load state", async () => {
    mount();

    const result = await render();

    expect(result.loadState).toBe("ready");
    expect(result.isLoading).toBe(false);
    expect(result.isMock).toBe(false);
  });
});
