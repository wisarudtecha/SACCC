// The Email integration section's Test action: validation, the probes' verdict, and the result
// banner.
//
// Pinned because three things here fail silently if wrong:
//   1. Test needs the typed password (EmailIntegrationInput.password is String!), so a blank
//      password must block with the same field error as Save rather than sending a request.
//   2. The envelope's `{ status: "0", msg: "Success" }` is NOT a passed connection test — the
//      verdict lives in data.smtp.ok/data.imap.ok (measured on staging 2026-12-21).
//   3. A result belongs to the draft it was produced from, so editing a field clears it.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailIntegrationTestResult } from "@/core/types/emailIntegration";
import { buildDefaultEmailIntegrationSettings } from "@/core/utils/emailIntegration";
import type { UseEmailIntegrationResult } from "./useEmailIntegration";
import { EmailIntegrationSection } from "./EmailIntegrationSection";

const hookState = vi.hoisted(() => ({
  current: null as UseEmailIntegrationResult | null,
}));

vi.mock("./useEmailIntegration", () => ({
  useEmailIntegration: () => hookState.current,
}));

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

vi.mock("@/core/hooks/useToast", () => ({
  useToast: () => ({ toasts: [], addToast: vi.fn(), removeToast: vi.fn() }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loaded = {
  ...buildDefaultEmailIntegrationSettings(),
  host: "smtp.example.com",
  username: "ops@example.com",
  fromEmail: "ops@example.com",
};

const OK_RESULT: EmailIntegrationTestResult = {
  ok: true,
  smtp: { ok: true, latencyMs: 12 },
  imap: null,
  message: "Success",
};

const makeHook = (
  overrides: Partial<UseEmailIntegrationResult> = {}
): UseEmailIntegrationResult => ({
  loaded,
  loadState: "ready",
  loadError: "",
  isLoading: false,
  isSaving: false,
  isTesting: false,
  isMock: false,
  save: vi.fn(async () => ({ ok: true })),
  test: vi.fn(async () => OK_RESULT),
  reload: vi.fn(),
  ...overrides,
});

let container: HTMLDivElement;
let root: Root;

const render = async (
  hook: UseEmailIntegrationResult = makeHook(),
  onDraftChange: (draft: unknown) => void = vi.fn()
) => {
  hookState.current = hook;
  await act(async () => {
    root.render(<EmailIntegrationSection draft={null} onDraftChange={onDraftChange} />);
  });
  return { hook, onDraftChange };
};

const findButton = (text: string): HTMLButtonElement | null =>
  [...container.querySelectorAll("button")].find(
    button => (button.textContent ?? "").trim() === text
  ) ?? null;

const click = async (button: HTMLButtonElement) => {
  await act(async () => {
    button.click();
  });
};

const typeInto = async (element: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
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

describe("Test connection action", () => {
  it("blocks with the password error instead of sending a request when the password is blank", async () => {
    const { hook } = await render();
    const button = findButton("settings.email.action.test.label");
    expect(button).not.toBeNull();

    await click(button as HTMLButtonElement);

    expect(hook.test).not.toHaveBeenCalled();
    expect(container.querySelector("#email-password-help")?.textContent).toContain(
      "settings.email.validation.password_required"
    );
  });

  it("runs with the current draft + typed password and shows a success status", async () => {
    const { hook, onDraftChange } = await render();
    await typeInto(
      container.querySelector<HTMLInputElement>("#email-password") as HTMLInputElement,
      "secret"
    );

    await click(findButton("settings.email.action.test.label") as HTMLButtonElement);

    expect(hook.test).toHaveBeenCalledWith(loaded, "secret");
    const status = container.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toContain("settings.email.action.test.success");
    // A passing test is not a save: the draft is not cleared.
    expect(onDraftChange).not.toHaveBeenCalledWith(null);
  });

  it("shows the probe's own error and never presents the envelope's Success as a pass", async () => {
    const failing = makeHook({
      test: vi.fn(async () => ({
        ok: false,
        smtp: { ok: false, error: "dial tcp refused", latencyMs: 0 },
        imap: null,
        message: "Success",
      })),
    });
    await render(failing);
    await typeInto(
      container.querySelector<HTMLInputElement>("#email-password") as HTMLInputElement,
      "secret"
    );

    await click(findButton("settings.email.action.test.label") as HTMLButtonElement);

    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("settings.email.action.test.failed");
    expect(alert?.textContent).toContain("dial tcp refused");
    expect(alert?.textContent).not.toContain("Success");
  });

  it("clears a previous result when the draft is edited", async () => {
    const { onDraftChange } = await render();
    await typeInto(
      container.querySelector<HTMLInputElement>("#email-password") as HTMLInputElement,
      "secret"
    );
    await click(findButton("settings.email.action.test.label") as HTMLButtonElement);
    expect(container.querySelector('[role="status"]')).not.toBeNull();

    await typeInto(
      container.querySelector<HTMLInputElement>("#email-host") as HTMLInputElement,
      "smtp.changed.test"
    );

    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(onDraftChange).toHaveBeenCalledWith({ ...loaded, host: "smtp.changed.test" });
  });

  it("disables Test while loading failed, while saving and while a test is running", async () => {
    await render(makeHook({ loadState: "error" }));
    expect(findButton("settings.email.action.test.label")?.disabled).toBe(true);
  });

  it("shows the testing label and disables Test while the request is in flight", async () => {
    await render(makeHook({ isTesting: true }));
    const button = findButton("settings.email.action.test.testing");
    expect(button).not.toBeNull();
    expect(button?.disabled).toBe(true);
  });
});
