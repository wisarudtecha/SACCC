// @vitest-environment jsdom
//
// The Send Email panel shows To / CC / BCC read-only: recipients are managed in Case Escalation
// Management only, so this surface must offer no way to add, edit or remove one. The component still
// reports a missing or malformed configured address, because the send has to be refused somewhere.
//
// Layout rules pinned here: labels are inline with the badges (no input box around them); To is kept
// to one line while collapsed; CC, BCC and the management note live behind one Expand/Collapse
// control which defaults to collapsed.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import SendEmailRecipients from "./SendEmailRecipients";
import type { SendEmailDraftErrors } from "./sendEmailModel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string, params?: Record<string, string>) =>
    params ? `${key}:${Object.values(params).join("|")}` : key
};

interface HarnessProps {
  to?: string[];
  cc?: string[];
  bcc?: string[];
  errors?: SendEmailDraftErrors;
}

const Harness: React.FC<HarnessProps> = ({ to = [], cc = [], bcc = [], errors = {} }) => (
  <LanguageContext.Provider value={languageValue}>
    <SendEmailRecipients to={to} cc={cc} bcc={bcc} errors={errors} />
  </LanguageContext.Provider>
);

let container: HTMLDivElement;
let root: Root;

const render = (props: HarnessProps = {}): void => {
  act(() => {
    root.render(<Harness {...props} />);
  });
};

const text = (): string => container.textContent ?? "";

const toggle = (): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>("button");
  if (!button) {
    throw new Error("no disclosure button");
  }
  return button;
};

const click = (element: Element): void => {
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

beforeEach(() => {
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

describe("SendEmailRecipients", () => {
  it("renders the configured to, cc and bcc addresses under their labels", () => {
    render({
      to: ["one@x.com", "two@x.com"],
      cc: ["cc@x.com"],
      bcc: ["bcc@x.com"]
    });

    expect(text()).toContain("message_history.send.field.to.label");
    expect(text()).toContain("one@x.com");
    expect(text()).toContain("two@x.com");
    expect(text()).toContain("message_history.send.field.cc.label");
    expect(text()).toContain("cc@x.com");
    expect(text()).toContain("message_history.send.field.bcc.label");
    expect(text()).toContain("bcc@x.com");
  });

  it("renders badges inline with the label and offers no input or removal control", () => {
    render({ to: ["one@x.com"], cc: ["cc@x.com"], bcc: ["bcc@x.com"] });

    expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
    // The only button is the icon-only Expand/Collapse disclosure; no add/remove recipient control.
    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-expanded")).toBe("false");
    expect(buttons[0].getAttribute("aria-label")).toBe(
      "message_history.send.field.recipients_expand"
    );
    expect(buttons[0].textContent).toBe("");
    expect(buttons[0].querySelector("svg")).not.toBeNull();
    expect(text()).toContain("message_history.send.field.recipients_managed_hint");
  });

  it("keeps To on one line and hides CC, BCC and the note behind the disclosure by default", () => {
    render({
      to: ["one@x.com", "two@x.com"],
      cc: ["cc@x.com"],
      bcc: ["bcc@x.com"]
    });

    const toList = container.querySelector<HTMLElement>("[data-testid='recipient-to-list']");
    expect(toList?.className).toContain("flex-nowrap");
    expect(toList?.className).toContain("overflow-hidden");
    // Each address is a badge (the shared Badge renders a rounded span).
    expect(toList?.querySelector("li > span")?.className).toContain("rounded-full");
    // The arrow sits on the To row, right after the last address.
    expect(toggle().closest("[data-testid='recipient-to-row']")).not.toBeNull();

    const extra = container.querySelector<HTMLElement>("[data-testid='recipient-extra']");
    expect(extra?.hidden).toBe(true);
    expect(toggle().getAttribute("aria-label")).toBe(
      "message_history.send.field.recipients_expand"
    );

    click(toggle());

    expect(extra?.hidden).toBe(false);
    expect(toList?.className).toContain("flex-wrap");
    expect(toList?.className).not.toContain("flex-nowrap");
    expect(toggle().getAttribute("aria-label")).toBe(
      "message_history.send.field.recipients_collapse"
    );
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().textContent).toBe("");
  });

  it("says who manages recipients", () => {
    render({ to: ["one@x.com"] });

    expect(text()).toContain("message_history.send.field.recipients_managed_hint");
  });

  it("reports a missing required recipient and an invalid configured address", () => {
    render({ to: [], cc: ["bad"], errors: { to: "required", cc: "invalid" } });

    const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map(
      (element) => element.textContent ?? ""
    );
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toContain("message_history.send.field.required");
    expect(alerts[1]).toContain("message_history.send.field.invalid_email");
  });

  it("opens the disclosure when a hidden row carries a validation error", () => {
    render({ to: ["one@x.com"], cc: ["bad"], errors: { cc: "invalid" } });

    const extra = container.querySelector<HTMLElement>("[data-testid='recipient-extra']");
    expect(extra?.hidden).toBe(false);
    expect(text()).toContain("message_history.send.field.invalid_email");
  });
});
