// @vitest-environment jsdom
//
// The page is the only place that knows the URL. Two contracts live here:
//   - what it HANDS the workspace (the restored position);
//   - what it WRITES back, and that it REPLACES rather than pushes, so paging does not fill the
//     history stack and a single Back from a case detail returns to the right position.
//
// The workspace is mocked, so this file is about the URL and nothing else.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The page now asks whether the reader may send, which the real hook answers from an AuthProvider
 * this file does not mount. Denying it keeps the page under test about the URL - the permission rule
 * itself is asserted in MessageHistoryEntryPoints.test.tsx.
 */
vi.mock("@/core/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => false })
}));
vi.mock("@/cms/components/message-history/MessageHistoryWorkspace", () => ({
  default: ({
    caseId,
    initialState,
    onStateChange
  }: {
    caseId: string;
    initialState?: unknown;
    onStateChange?: (state: unknown) => void;
  }) => (
    <div data-testid="workspace" data-case-id={caseId} data-initial={JSON.stringify(initialState ?? null)}>
      <button
        type="button"
        data-testid="emit"
        onClick={() =>
          onStateChange?.({ folder: "sent", page: 3, pageSize: 20, messageId: "m-1" })
        }
      >
        emit
      </button>
    </div>
  )
}));

import MessageHistoryPage from "./MessageHistory";

const LocationProbe: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <span data-testid="search">{location.search}</span>
      <button type="button" data-testid="back" onClick={() => navigate(-1)}>
        back
      </button>
      <button type="button" data-testid="reset" onClick={() => navigate("/message-history")}>
        reset
      </button>
    </div>
  );
};

let container: HTMLDivElement;
let root: Root;

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const mount = async (initialEntries: string[]): Promise<void> => {
  await act(async () => {
    root.render(
      (
        <MemoryRouter initialEntries={initialEntries}>
          <MessageHistoryPage />
          <LocationProbe />
        </MemoryRouter>
      ) as ReactNode
    );
  });
  await flush();
};

const one = <T extends Element>(selector: string): T | null => container.querySelector<T>(selector);

const initialOf = (): unknown => JSON.parse(one("[data-testid='workspace']")?.getAttribute("data-initial") ?? "null");

const click = async (testId: string): Promise<void> => {
  const button = one(`[data-testid='${testId}']`);
  if (!button) {
    throw new Error(`no element ${testId}`);
  }
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
};

beforeEach(() => {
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

describe("MessageHistoryPage", () => {
  it("hands the workspace the position the URL describes", async () => {
    await mount(["/message-history?folder=sent&page=3&pageSize=20&message=m-1"]);
    expect(initialOf()).toEqual({
      folder: "sent",
      page: 3,
      pageSize: 20,
      messageId: "m-1"
    });
  });

  it("hands the workspace the defaults for a bare path", async () => {
    await mount(["/message-history"]);
    expect(initialOf()).toEqual({ folder: "inbox", page: 1, pageSize: 10, messageId: null });
    expect(one("[data-testid='search']")?.textContent).toBe("");
  });

  it("keeps the case scope as a prop and out of the position", async () => {
    await mount(["/message-history?caseId=D261217-00002"]);
    expect(one("[data-testid='workspace']")?.getAttribute("data-case-id")).toBe("D261217-00002");
    expect(initialOf()).toEqual({ folder: "inbox", page: 1, pageSize: 10, messageId: null });
    expect(one("[data-testid='search']")?.textContent).not.toContain("messageId");
  });

  it("writes a change into the URL", async () => {
    await mount(["/message-history"]);
    await click("emit");
    const search = one("[data-testid='search']")?.textContent ?? "";
    expect(search).toContain("folder=sent");
    expect(search).toContain("page=3");
    expect(search).toContain("pageSize=20");
    expect(search).toContain("message=m-1");
  });

  it("writes with replace, not push, so one Back leaves the screen", async () => {
    // The screen's own entry already has a non-empty search (?page=2), which is what makes this
    // observable: after a REPLACED write, Back lands on "/start" (empty search); after a PUSHED
    // write it would land back on "?page=2".
    await mount(["/start", "/message-history?page=2"]);
    await click("emit");
    await click("back");
    expect(one("[data-testid='search']")?.textContent).toBe("");
  });

  it("resets to the defaults when the URL is reduced to the bare path", async () => {
    // This is the SuperTopbar menu: it links to /cms/message-history with no query string, so the
    // screen must come back as a clean Inbox, page 1, nothing open.
    await mount(["/message-history?folder=sent&page=3&message=m-1"]);
    expect(initialOf()).toMatchObject({ folder: "sent", page: 3 });

    await click("reset");
    expect(one("[data-testid='search']")?.textContent).toBe("");
  });
});
