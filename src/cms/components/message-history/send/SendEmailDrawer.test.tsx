// @vitest-environment jsdom
//
// The overlay shell around the send form: it must be a dialog a keyboard user can get into and out
// of, it must not render the form (or fetch a preview) while closed, and its Escape must close the
// DRAWER rather than the dialog underneath it.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";

vi.mock("./SharedSendEmail", () => ({
  default: ({ caseId }: { caseId: string }) => <p data-testid="shared-send-email">form for {caseId}</p>
}));

import SendEmailDrawer from "./SendEmailDrawer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string) => key
};

let container: HTMLDivElement;
let root: Root;
let onClose: ReturnType<typeof vi.fn>;
let isOpen = true;

const Probe: React.FC = () => {
  const children: ReactNode = <p data-testid="page-content">case page</p>;
  return (
    <LanguageContext.Provider value={languageValue}>
      <button type="button" data-testid="trigger">
        open
      </button>
      {children}
      <SendEmailDrawer
        isOpen={isOpen}
        onClose={onClose as unknown as () => void}
        caseId="D261215-00008"
        onSent={() => undefined}
      />
    </LanguageContext.Provider>
  );
};

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
};

const dialog = (): HTMLElement | null => container.querySelector('[role="dialog"]');

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onClose = vi.fn();
  isOpen = true;
  await render();
  // The trigger is what had the focus when the drawer opened.
  const trigger = container.querySelector<HTMLButtonElement>('[data-testid="trigger"]');
  trigger?.focus();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("SendEmailDrawer", () => {
  it("renders a dialog with an accessible name, its title and the shared form", async () => {
    const element = dialog();
    expect(element).not.toBeNull();
    expect(element?.getAttribute("aria-modal")).toBe("true");
    const labelledBy = element?.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(container.querySelector(`#${labelledBy}`)?.textContent).toContain(
      "message_history.send.title"
    );
    expect(container.querySelector('[data-testid="shared-send-email"]')?.textContent).toContain(
      "D261215-00008"
    );
  });

  it("shows the case scope beside the Send Email title and takes half the screen", async () => {
    const element = dialog();
    expect(element?.className).toContain("sm:w-1/2");
    const scope = container.querySelector("[data-testid='send-email-case']");
    expect(scope?.textContent).toBe("message_history.send.scope_case");
    const title = container.querySelector(`#${element?.getAttribute("aria-labelledby")}`);
    expect(scope?.parentElement).toBe(title?.parentElement);
  });

  it("renders nothing at all while closed, so no preview is requested", async () => {
    isOpen = false;
    await render();
    expect(dialog()).toBeNull();
    expect(container.querySelector('[data-testid="shared-send-email"]')).toBeNull();
    expect(container.querySelector('[data-testid="page-content"]')).not.toBeNull();
  });

  it("closes on the close button", async () => {
    const close = container.querySelector<HTMLButtonElement>('[data-testid="send-email-close"]');
    if (!close) {
      throw new Error("no close control");
    }
    await act(async () => {
      close.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on the backdrop but not on the panel", async () => {
    const backdrop = container.querySelector<HTMLElement>('[data-testid="send-email-backdrop"]');
    if (!backdrop) {
      throw new Error("no backdrop");
    }
    await act(async () => {
      dialog()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      backdrop.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape without letting the key reach the dialog underneath", async () => {
    const outerHandler = vi.fn();
    document.addEventListener("keydown", outerHandler);
    try {
      await act(async () => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
      });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(outerHandler).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", outerHandler);
    }
  });

  it("moves the focus into the drawer and gives it back on close", async () => {
    // Start closed so the trigger is what had the focus when the drawer opens.
    isOpen = false;
    await render();
    const trigger = container.querySelector<HTMLButtonElement>('[data-testid="trigger"]');
    trigger?.focus();

    isOpen = true;
    await render();
    expect(dialog()?.contains(document.activeElement)).toBe(true);

    isOpen = false;
    await render();
    expect(document.activeElement).toBe(trigger);
  });
});
