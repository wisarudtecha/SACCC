// @vitest-environment jsdom
//
// The hook is where the two contracts that the UI cannot check live:
//   - the folder decides WHICH operation runs (so `caseId` and paging are sent to the right
//     endpoint, and the inactive one is never asked at all);
//   - the selection decides WHICH ById operation runs, and never the other one.
//
// The API module is mocked, so nothing here touches a backend. RTK's own caching is modelled
// by recording a call only when the argument actually changes - which is also how the
// "never asks both operations at once" assertion stays honest.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_PAGE_SIZE = 10;

interface ListCall {
  caseId: string;
  start: number;
  length: number;
  pageSize: number;
}

const inboundCalls: ListCall[] = [];
const outboundCalls: ListCall[] = [];
const inboundByIdCalls: string[] = [];
const outboundByIdCalls: string[] = [];

const refetchSpies = {
  inbound: vi.fn(),
  outbound: vi.fn(),
  inboundById: vi.fn(),
  outboundById: vi.fn()
};

const listState = {
  inbound: { envelope: undefined as unknown, loading: true, error: null as unknown },
  outbound: { envelope: undefined as unknown, loading: true, error: null as unknown }
};

const detailState = {
  inbound: { envelope: undefined as unknown, loading: true, error: null as unknown },
  outbound: { envelope: undefined as unknown, loading: true, error: null as unknown }
};

const recordListCall = (bucket: ListCall[], arg: ListCall): void => {
  const last = bucket[bucket.length - 1];
  if (!last || last.caseId !== arg.caseId || last.start !== arg.start || last.length !== arg.length) {
    bucket.push({ ...arg });
  }
};

const listHookResult = (
  bucket: ListCall[],
  state: { envelope: unknown; loading: boolean; error: unknown },
  arg: ListCall,
  options: { skip?: boolean } | undefined,
  refetch: () => void
) => {
  if (options?.skip) {
    // RTK's `skip` returns an unrequested, non-loading, non-error result.
    return { currentData: undefined, isLoading: false, isError: false, error: undefined, refetch };
  }
  recordListCall(bucket, arg);
  return {
    currentData: state.envelope,
    isLoading: state.loading,
    isError: state.error !== null,
    error: state.error,
    refetch
  };
};

const detailHookResult = (
  bucket: string[],
  state: { envelope: unknown; loading: boolean; error: unknown },
  id: string,
  options: { skip?: boolean } | undefined,
  refetch: () => void
) => {
  if (options?.skip) {
    return { currentData: undefined, isLoading: false, isError: false, error: undefined, refetch };
  }
  const last = bucket[bucket.length - 1];
  if (last !== id) {
    bucket.push(id);
  }
  return {
    currentData: state.envelope,
    isLoading: state.loading,
    isError: state.error !== null,
    error: state.error,
    refetch
  };
};

vi.mock("@/cms/store/api/caseMessageApi", () => ({
  useGetCaseMessageInboundListQuery: (
    arg: { caseId: string; start: number; length: number },
    options?: { skip?: boolean }
  ) => listHookResult(inboundCalls, listState.inbound, { ...arg, pageSize: arg.length }, options, refetchSpies.inbound),
  useGetCaseMessageOutboundListQuery: (
    arg: { caseId: string; start: number; length: number },
    options?: { skip?: boolean }
  ) => listHookResult(outboundCalls, listState.outbound, { ...arg, pageSize: arg.length }, options, refetchSpies.outbound),
  useGetCaseMessageInboundByIdQuery: (id: string, options?: { skip?: boolean }) =>
    detailHookResult(inboundByIdCalls, detailState.inbound, id, options, refetchSpies.inboundById),
  useGetCaseMessageOutboundByIdQuery: (id: string, options?: { skip?: boolean }) =>
    detailHookResult(outboundByIdCalls, detailState.outbound, id, options, refetchSpies.outboundById)
}));

import { useMessageHistory } from "./useMessageHistory";
import type { UseMessageHistoryResult } from "./useMessageHistory";

const row = (id: string) => ({
  id,
  caseId: "D261217-00002",
  channel: "email",
  direction: "inbound",
  source: "customer_reply",
  status: 1,
  parentMessageId: null,
  createdAt: "2026-12-17T05:04:05Z",
  data: {
    from: "apiwat.jane@gmail.com",
    to: ["callvoice.aws.aeon.nonprd@gmail.com"],
    cc: [],
    bcc: null,
    subject: "Re: Accident",
    body: "hello"
  }
});

const listEnvelope = (ids: string[], overrides: Record<string, unknown> = {}) => ({
  status: "0",
  msg: "OK",
  currentPage: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  totalFiltered: ids.length,
  totalPage: Math.max(1, Math.ceil(ids.length / DEFAULT_PAGE_SIZE)),
  data: ids.map(row),
  ...overrides
});

let container: HTMLDivElement;
let root: Root;
let latest: UseMessageHistoryResult | null = null;
let caseIdProp = "";
/** Initials the probe hands the hook, i.e. what the URL restored. */
let initials: {
  initialFolder?: "inbox" | "sent";
  initialPage?: number;
  initialPageSize?: number;
  initialMessageId?: string | null;
} = {};

const Probe: React.FC = () => {
  latest = useMessageHistory({ caseId: caseIdProp, ...initials });
  return null;
};

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const render = async (
  caseId = "",
  initialValues: typeof initials = {}
): Promise<void> => {
  caseIdProp = caseId;
  initials = initialValues;
  await act(async () => {
    root.render(<Probe /> as ReactNode);
  });
  await flush();
};

const rerenderWithCase = async (caseId: string): Promise<void> => {
  caseIdProp = caseId;
  await act(async () => {
    root.render(<Probe /> as ReactNode);
  });
  await flush();
};

const result = (): UseMessageHistoryResult => {
  if (!latest) {
    throw new Error("hook not rendered");
  }
  return latest;
};

beforeEach(() => {
  inboundCalls.length = 0;
  outboundCalls.length = 0;
  inboundByIdCalls.length = 0;
  outboundByIdCalls.length = 0;
  refetchSpies.inbound.mockClear();
  refetchSpies.outbound.mockClear();
  refetchSpies.inboundById.mockClear();
  refetchSpies.outboundById.mockClear();
  listState.inbound = { envelope: listEnvelope(["m-1", "m-2"]), loading: false, error: null };
  listState.outbound = { envelope: listEnvelope(["m-3"]), loading: false, error: null };
  detailState.inbound = { envelope: { status: "0", data: row("m-1") }, loading: false, error: null };
  detailState.outbound = { envelope: { status: "0", data: row("m-3") }, loading: false, error: null };
  latest = null;
  caseIdProp = "";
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

describe("folder and paging", () => {
  it("requests the inbound operation with caseId of empty string for the global context", async () => {
    await render("");
    expect(inboundCalls[0]).toEqual({ caseId: "", start: 0, length: DEFAULT_PAGE_SIZE, pageSize: DEFAULT_PAGE_SIZE });
    expect(result().folder).toBe("inbox");
  });

  it("requests the outbound operation when the folder switches to sent", async () => {
    await render("D261217-00002");
    await act(async () => {
      result().setFolder("sent");
    });
    await flush();
    expect(result().folder).toBe("sent");
    expect(outboundCalls.at(-1)).toEqual({
      caseId: "D261217-00002",
      start: 0,
      length: DEFAULT_PAGE_SIZE,
      pageSize: DEFAULT_PAGE_SIZE
    });
  });

  it("never asks both operations at once", async () => {
    await render("");
    await act(async () => {
      result().setFolder("sent");
    });
    await flush();
    // The Inbox operation was requested once, before the switch, and not again.
    expect(inboundCalls).toHaveLength(1);
    await act(async () => {
      result().setFolder("inbox");
    });
    await flush();
    expect(outboundCalls).toHaveLength(1);
  });

  it("sends start = (page - 1) * pageSize", async () => {
    await render("");
    await act(async () => {
      result().setPage(3);
    });
    await flush();
    expect(inboundCalls.at(-1)?.start).toBe(2 * DEFAULT_PAGE_SIZE);
    expect(result().page).toBe(3);
  });

  it("resets to page 1 when the folder changes", async () => {
    await render("");
    await act(async () => {
      result().setPage(2);
    });
    await flush();
    await act(async () => {
      result().setFolder("sent");
    });
    await flush();
    expect(result().page).toBe(1);
    expect(outboundCalls.at(-1)?.start).toBe(0);
  });

  it("resets to page 1 and clears the selection when caseId changes", async () => {
    await render("D261217-00001");
    await act(async () => {
      result().setPage(2);
      result().select("m-1");
    });
    await flush();
    await rerenderWithCase("D261217-00002");
    expect(result().page).toBe(1);
    expect(result().selectedId).toBeNull();
    expect(inboundCalls.at(-1)).toEqual({
      caseId: "D261217-00002",
      start: 0,
      length: DEFAULT_PAGE_SIZE,
      pageSize: DEFAULT_PAGE_SIZE
    });
  });

  it("returns to page 1 when the page size changes", async () => {
    await render("");
    await act(async () => {
      result().setPage(3);
    });
    await flush();
    await act(async () => {
      result().setPageSize(20);
    });
    await flush();
    expect(result().page).toBe(1);
    expect(result().pageSize).toBe(20);
    expect(inboundCalls.at(-1)).toEqual({
      caseId: "",
      start: 0,
      length: 20,
      pageSize: 20
    });
  });
});

describe("list state", () => {
  it("exposes the page's rows and totals", async () => {
    await render("");
    expect(result().items.map(item => item.id)).toEqual(["m-1", "m-2"]);
    expect(result().totalFiltered).toBe(2);
    expect(result().totalPage).toBe(1);
    expect(result().listState).toBe("ready");
  });

  it("shows the loading state before the first page arrives", async () => {
    listState.inbound = { envelope: undefined, loading: true, error: null };
    await render("");
    expect(result().listState).toBe("loading");
    expect(result().items).toEqual([]);
  });

  it("shows the empty state only for a genuinely empty array", async () => {
    listState.inbound = { envelope: listEnvelope([], { totalFiltered: 0 }), loading: false, error: null };
    await render("");
    expect(result().listState).toBe("empty");
    expect(result().totalFiltered).toBe(0);
  });

  it("shows the error state, not the empty state, for a 401 envelope", async () => {
    listState.inbound = {
      envelope: { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" },
      loading: false,
      error: null
    };
    await render("");
    expect(result().listState).toBe("error");
    expect(result().listError).toBe("Unauthorized");
  });

  it("shows the error state for an RTK rejection", async () => {
    listState.inbound = {
      envelope: undefined,
      loading: false,
      error: { status: 500, data: { msg: "Internal error" } }
    };
    await render("");
    expect(result().listState).toBe("error");
    expect(result().listError).toContain("Internal error");
  });
});

describe("selection and detail", () => {
  it("does not select anything on its own", async () => {
    await render("");
    expect(result().selectedId).toBeNull();
    expect(result().detailState).toBe("idle");
    expect(inboundByIdCalls).toEqual([]);
  });

  it("selects a detail from the folder's own operation", async () => {
    await render("");
    await act(async () => {
      result().select("m-1");
    });
    await flush();
    expect(inboundByIdCalls).toEqual(["m-1"]);
    expect(outboundByIdCalls).toEqual([]);
    expect(result().detail?.id).toBe("m-1");
    expect(result().detailState).toBe("ready");
  });

  it("uses the outbound ById operation when the Sent folder has a selection", async () => {
    await render("");
    await act(async () => {
      result().setFolder("sent");
    });
    await flush();
    await act(async () => {
      result().select("m-3");
    });
    await flush();
    expect(outboundByIdCalls).toEqual(["m-3"]);
    expect(inboundByIdCalls).toEqual([]);
    expect(result().detail?.id).toBe("m-3");
  });

  it("never calls a ById operation with an empty id", async () => {
    await render("");
    await act(async () => {
      result().select("");
    });
    await flush();
    await act(async () => {
      result().select(null);
    });
    await flush();
    expect(inboundByIdCalls).toEqual([]);
    expect(outboundByIdCalls).toEqual([]);
    expect(result().detailState).toBe("idle");
  });

  it("does not linger on a previous selection's payload", async () => {
    await render("");
    await act(async () => {
      result().select("m-1");
    });
    await flush();
    // The next selection has no payload yet: the previous message must not stay on screen.
    detailState.inbound = { envelope: undefined, loading: true, error: null };
    await act(async () => {
      result().select("m-2");
    });
    await flush();
    expect(result().detail).toBeNull();
    expect(result().detailState).toBe("loading");
  });

  it("reports a detail that could not be read", async () => {
    detailState.inbound = {
      envelope: { status: "401", msg: "Unauthorized", data: null },
      loading: false,
      error: null
    };
    await render("");
    await act(async () => {
      result().select("m-1");
    });
    await flush();
    expect(result().detailState).toBe("error");
    expect(result().detail).toBeNull();
    expect(result().detailError).toBe("Unauthorized");
  });
});

describe("retry", () => {
  it("re-requests the active folder's list", async () => {
    await render("");
    act(() => {
      result().retry();
    });
    expect(refetchSpies.inbound).toHaveBeenCalledTimes(1);
    expect(refetchSpies.outbound).not.toHaveBeenCalled();
  });

  it("re-requests the active detail only when something is selected", async () => {
    await render("");
    act(() => {
      result().retry();
    });
    expect(refetchSpies.inboundById).not.toHaveBeenCalled();

    await act(async () => {
      result().select("m-1");
    });
    await flush();
    act(() => {
      result().retry();
    });
    expect(refetchSpies.inboundById).toHaveBeenCalledTimes(1);
  });
});

describe("restored from the URL", () => {
  it("starts from the given initial folder, page, size and selection", async () => {
    await render("", {
      initialFolder: "sent",
      initialPage: 2,
      initialPageSize: 20,
      initialMessageId: "m-3"
    });
    expect(result().folder).toBe("sent");
    expect(result().page).toBe(2);
    expect(result().pageSize).toBe(20);
    expect(result().selectedId).toBe("m-3");
    // The restored page is also what the first request asks for.
    expect(outboundCalls[0]).toEqual({ caseId: "", start: 20, length: 20, pageSize: 20 });
  });

  it("does NOT reset the restored page and selection on mount", async () => {
    // The hook resets page + selection when the folder or the case changes. On mount nothing has
    // changed, so a reset here would silently undo everything the URL restored.
    await render("D261217-00002", { initialPage: 3, initialMessageId: "m-1" });
    await flush();
    expect(result().page).toBe(3);
    expect(result().selectedId).toBe("m-1");
  });

  it("still resets to page 1 when the folder changes after a restore", async () => {
    await render("", { initialPage: 3 });
    expect(result().page).toBe(3);
    await act(async () => {
      result().setFolder("sent");
    });
    await flush();
    expect(result().page).toBe(1);
  });
});

describe("restore from outside", () => {
  it("adopts the four values without the scope effect clearing them", async () => {
    await render("");
    await act(async () => {
      result().restore({ folder: "sent", page: 2, pageSize: 20, messageId: "m-3" });
    });
    await flush();
    expect(result().folder).toBe("sent");
    expect(result().page).toBe(2);
    expect(result().pageSize).toBe(20);
    expect(result().selectedId).toBe("m-3");
    // The restored page is what the outbound request asks for, i.e. the reset effect did not fire.
    expect(outboundCalls.at(-1)).toEqual({ caseId: "", start: 20, length: 20, pageSize: 20 });
  });

  it("restores to the defaults when the url is emptied", async () => {
    await render("", { initialFolder: "sent", initialPage: 3, initialMessageId: "m-1" });
    await act(async () => {
      result().restore({ folder: "inbox", page: 1, pageSize: 10, messageId: null });
    });
    await flush();
    expect(result().folder).toBe("inbox");
    expect(result().page).toBe(1);
    expect(result().selectedId).toBeNull();
    expect(result().detailState).toBe("idle");
  });
});
