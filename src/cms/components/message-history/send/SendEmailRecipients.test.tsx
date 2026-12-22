// @vitest-environment jsdom
//
// The Send Email panel shows To / CC / BCC read-only: recipients are managed in Case Escalation
// Management only, so this surface must offer no way to add, edit or remove one. The component still
// reports a missing or malformed configured address, because the send has to be refused somewhere.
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

  it("offers no input, select, textarea or button to add, edit or remove a recipient", () => {
    render({ to: ["one@x.com"], cc: ["cc@x.com"], bcc: ["bcc@x.com"] });

    expect(container.querySelectorAll("input, textarea, select, button")).toHaveLength(0);
    expect(text()).toContain("message_history.send.field.recipients_managed_hint");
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
});
