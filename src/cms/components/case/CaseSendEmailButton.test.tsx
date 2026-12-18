// @vitest-environment jsdom
//
// The Send Email trigger on the case screen. It renders itself only when BOTH things hold: there is a
// real case id, and the reader carries the permission that guards Case Escalation. That rule lives in
// this component rather than in `sopCard`, so the card can render it unconditionally and a missing
// permission cannot leak a control the backend would refuse.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";

let sendAllowed = true;
let permAsked: string[] = [];

vi.mock("@/core/hooks/usePermissions", () => ({
  usePermissions: () => ({
    hasPermission: (permission: string) => {
      permAsked.push(permission);
      return sendAllowed && permission === "settings.view";
    }
  })
}));

import CaseSendEmailButton from "./CaseSendEmailButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string) => key
};

let container: HTMLDivElement;
let root: Root;
let caseId = "D261215-00008";
let onClick: ReturnType<typeof vi.fn>;

const Probe: React.FC = () => {
  void onClick;
  return (
    <LanguageContext.Provider value={languageValue}>
      <CaseSendEmailButton caseId={caseId} onClick={onClick as unknown as () => void} />
    </LanguageContext.Provider>
  );
};

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
};

/**
 * Found by the label a person reads, not by a test id: the shared `Button` does not forward arbitrary
 * attributes, and its visible label is the thing the reader actually uses.
 */
const button = (): HTMLButtonElement | null =>
  Array.from(container.querySelectorAll("button")).find((element) =>
    (element.textContent ?? "").includes("message_history.send.action.open")
  ) ?? null;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sendAllowed = true;
  permAsked = [];
  caseId = "D261215-00008";
  onClick = vi.fn();
  await render();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("CaseSendEmailButton", () => {
  it("renders for a permitted reader on a real case, with its own label", () => {
    expect(button()).not.toBeNull();
    expect(button()?.textContent).toContain("message_history.send.action.open");
    expect(permAsked).toContain("settings.view");
  });

  it("calls the handler", async () => {
    await act(async () => {
      button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders nothing without the permission", async () => {
    sendAllowed = false;
    await render();
    expect(button()).toBeNull();
  });

  it("renders nothing without a case id, even when permitted", async () => {
    caseId = "   ";
    await render();
    expect(button()).toBeNull();
  });
});
