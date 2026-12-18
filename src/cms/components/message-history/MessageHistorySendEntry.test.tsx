// @vitest-environment jsdom
//
// The Send Email entry point in Message History. Two rules, both invisible to a type check:
//
//   - a CASE-SCOPED history offers it, a GLOBAL one never does ("Do not provide Send Email
//     functionality in Global Message History");
//   - the component that knows the reader's permissions decides, not the workspace. The workspace
//     takes a handler or nothing, so it stays renderable without an auth provider - and a caller that
//     forgets the permission check cannot accidentally offer a send to everyone.
//
// The hook is mocked (its own suite covers fetching) and so is the drawer, which has its own tests.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { UseMessageHistoryResult } from "./useMessageHistory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hookResult: UseMessageHistoryResult = {
  folder: "inbox",
  setFolder: () => undefined,
  page: 1,
  pageSize: 10,
  setPage: () => undefined,
  setPageSize: () => undefined,
  restore: () => undefined,
  items: [],
  totalFiltered: 0,
  totalPage: 1,
  listState: "empty",
  listError: "",
  selectedId: null,
  select: () => undefined,
  detail: null,
  detailState: "idle",
  detailError: "",
  retry: () => undefined
};

vi.mock("./useMessageHistory", () => ({
  DEFAULT_PAGE_SIZE: 10,
  useMessageHistory: () => hookResult
}));

vi.mock("./send/SendEmailDrawer", () => ({
  default: ({ isOpen, caseId }: { isOpen: boolean; caseId: string }) =>
    isOpen ? <p data-testid="send-drawer">drawer {caseId}</p> : null
}));

import MessageHistoryWorkspace from "./MessageHistoryWorkspace";

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string) => key
};

let container: HTMLDivElement;
let root: Root;
let caseId = "";
let onSendEmail: (() => void) | undefined;

const Probe: React.FC = () => {
  const children: ReactNode = (
    <MemoryRouter>
      <LanguageContext.Provider value={languageValue}>
        <MessageHistoryWorkspace caseId={caseId} onSendEmail={onSendEmail} />
      </LanguageContext.Provider>
    </MemoryRouter>
  );
  return children;
};

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
};

const sendButton = (): HTMLButtonElement | null =>
  container.querySelector<HTMLButtonElement>('[data-testid="message-history-send"]');

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  caseId = "D261215-00008";
  onSendEmail = vi.fn();
  await render();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("Message History send entry point", () => {
  it("offers Send Email on a case-scoped history when the caller supplies a handler", () => {
    expect(sendButton()).not.toBeNull();
    expect(sendButton()?.textContent).toContain("message_history.send.action.open");
  });

  it("calls the caller's handler, so the drawer lives where the permission is known", async () => {
    await act(async () => {
      sendButton()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSendEmail).toHaveBeenCalledTimes(1);
    // Nothing is drawn here: the drawer belongs to the entry point, not to the workspace.
    expect(container.querySelector('[data-testid="send-drawer"]')).toBeNull();
  });

  it("never offers Send Email on the global history, even with a handler", async () => {
    caseId = "";
    await render();
    expect(sendButton()).toBeNull();
  });

  it("offers nothing when the caller has no handler (no permission)", async () => {
    onSendEmail = undefined;
    await render();
    expect(sendButton()).toBeNull();
  });
});
