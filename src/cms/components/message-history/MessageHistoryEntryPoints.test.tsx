// @vitest-environment jsdom
//
// The two entry points own contracts the workspace cannot see:
//   - the PAGE turns the query string into `caseId` (and an absent one into the global context);
//   - the MODAL is a dialog: nothing renders while closed, focus moves into it, and focus returns
//     to whatever the user came from (the shared Modal closes on Escape but does not manage focus).
//
// The workspace itself is mocked here; its own behaviour is covered by
// MessageHistoryWorkspace.test.tsx.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Whether the signed-in reader may send. The real hook needs an AuthProvider; this file does not. */
let sendAllowed = true;

vi.mock("@/core/hooks/usePermissions", () => ({
  usePermissions: () => ({
    hasPermission: (permission: string) => sendAllowed && permission === "settings.view"
  })
}));

vi.mock("@/cms/components/message-history/send/SendEmailDrawer", () => ({
  default: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <p data-testid="send-drawer">drawer</p> : null
}));

vi.mock("@/cms/components/message-history/MessageHistoryWorkspace", () => ({
  default: ({
    caseId,
    layout,
    onSendEmail
  }: {
    caseId: string;
    layout?: string;
    onSendEmail?: () => void;
  }) => (
    <div
      data-testid="workspace"
      data-case-id={caseId}
      data-layout={layout ?? "page"}
      data-can-send={onSendEmail ? "yes" : "no"}
    />
  )
}));

import MessageHistoryPage from "@/cms/pages/Case/MessageHistory";
import CaseMessageHistoryModal from "@/cms/components/message-history/CaseMessageHistoryModal";

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

const withLanguage = (children: ReactNode): ReactNode => (
  <LanguageContext.Provider value={languageValue}>{children}</LanguageContext.Provider>
);

let container: HTMLDivElement;
let root: Root;

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const mount = async (element: ReactNode): Promise<void> => {
  await act(async () => {
    root.render(element);
  });
  await flush();
};

const workspace = (): Element | null => container.querySelector("[data-testid='workspace']");

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sendAllowed = true;
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  document.body.innerHTML = "";
});

describe("MessageHistoryPage", () => {
  it("reads caseId from the query string and passes it to the workspace", async () => {
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history?caseId=D261217-00002"]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-case-id")).toBe("D261217-00002");
    expect(workspace()?.getAttribute("data-layout")).toBe("page");
  });

  it("passes an empty caseId when the query string carries none", async () => {
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history"]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-case-id")).toBe("");
  });

  it("hands the workspace a send handler when the reader may send", async () => {
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history?caseId=D261217-00002"]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-can-send")).toBe("yes");
  });

  it("hands it nothing without the permission", async () => {
    sendAllowed = false;
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history?caseId=D261217-00002"]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-can-send")).toBe("no");
  });

  it("stays read-only in the global context even for a reader who may send", async () => {
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history"]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-can-send")).toBe("no");
  });

  it("treats a blank caseId parameter as the global context", async () => {
    await mount(
      withLanguage(
        <MemoryRouter initialEntries={["/message-history?caseId="]}>
          <MessageHistoryPage />
        </MemoryRouter>
      )
    );
    expect(workspace()?.getAttribute("data-case-id")).toBe("");
  });
});

describe("CaseMessageHistoryModal", () => {
  it("renders no dialog content while it is closed", async () => {
    await mount(
      withLanguage(
        <CaseMessageHistoryModal isOpen={false} onClose={() => undefined} caseId="D261217-00002" />
      )
    );
    expect(container.textContent ?? "").not.toContain("message_history.title");
    expect(container.querySelector("[data-testid='workspace']")).toBeNull();
  });

  it("opens as a dialog with an accessible name and the case's messages", async () => {
    await mount(
      withLanguage(
        <CaseMessageHistoryModal isOpen onClose={() => undefined} caseId="D261217-00002" />
      )
    );
    const dialog = container.querySelector("[role='dialog']");
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(workspace()?.getAttribute("data-case-id")).toBe("D261217-00002");
    expect(workspace()?.getAttribute("data-layout")).toBe("modal");
  });

  it("moves focus into the dialog on open", async () => {
    await mount(
      withLanguage(
        <CaseMessageHistoryModal isOpen onClose={() => undefined} caseId="D261217-00002" />
      )
    );
    const dialog = container.querySelector("[role='dialog']");
    expect(document.activeElement).toBe(dialog);
  });

  it("returns focus to the element that opened it", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "open";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await mount(
      withLanguage(
        <CaseMessageHistoryModal isOpen onClose={() => undefined} caseId="D261217-00002" />
      )
    );
    expect(document.activeElement).not.toBe(trigger);

    await mount(withLanguage(<CaseMessageHistoryModal isOpen={false} onClose={() => undefined} caseId="D261217-00002" />));
    expect(document.activeElement).toBe(trigger);
  });
});
