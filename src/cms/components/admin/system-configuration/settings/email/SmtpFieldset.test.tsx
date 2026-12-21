// The SMTP fieldset: every control labelled, the password never seeded, the port committed on
// blur.
//
// Three things pinned here, all of which have shipped broken in this codebase before:
//   1. A control with no `label[for]` is a control a screen reader announces as "edit text".
//   2. A styled checkbox whose `checked` binding is missing is uncontrolled — the first click
//      reports `true` while the prop still says `false`, so the click is a silent no-op.
//   3. A password input seeded from the record would display the stored credential. The field is
//      write-only and starts empty; the server never returns the value, so there is no "keep the
//      current password" state to offer and the field is required on every save.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailIntegrationSettings } from "@/core/types/emailIntegration";
import { buildDefaultEmailIntegrationSettings } from "@/core/utils/emailIntegration";
import { SmtpFieldset, type SmtpFieldsetProps } from "./SmtpFieldset";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The controls the fieldset must render, by the id its `<label htmlFor>` points at. */
const CONTROL_IDS = [
  "email-provider",
  "email-host",
  "email-port",
  "email-username",
  "email-password",
  "email-from-email",
  "email-from-name",
  "email-secure",
  "email-active",
  "email-imap-host",
  "email-imap-port",
];

const baseValue = (patch: Partial<EmailIntegrationSettings> = {}): EmailIntegrationSettings => ({
  ...buildDefaultEmailIntegrationSettings(),
  host: "smtp.example.com",
  fromEmail: "ops@example.com",
  ...patch,
});

let container: HTMLDivElement;
let root: Root;

const render = async (props: Partial<SmtpFieldsetProps> = {}) => {
  const onChange = vi.fn();
  const onPasswordChange = vi.fn();
  const allProps: SmtpFieldsetProps = {
    value: baseValue(),
    errors: {},
    typedPassword: "",
    onChange,
    onPasswordChange,
    ...props,
  };

  await act(async () => {
    root.render(<SmtpFieldset {...allProps} />);
  });

  return { onChange, onPasswordChange, container };
};

/** Set a controlled input's value the way a user would, so React's onChange sees it. */
const typeInto = async (element: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

/**
 * Blur the element the way the browser does.
 *
 * React 19 delegates `onBlur` to the bubbling `focusout` event, so dispatching `blur` (which does
 * not bubble) never runs the handler — a test written that way passes while the commit-on-blur
 * path is never exercised.
 */
const blur = async (element: HTMLInputElement) => {
  await act(async () => {
    element.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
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

describe("labelling", () => {
  it("wires a <label for> to every control", async () => {
    await render();

    for (const id of CONTROL_IDS) {
      expect(container.querySelector(`label[for="${id}"]`), `no label for ${id}`).not.toBeNull();
      expect(container.querySelector(`#${id}`), `no control with id ${id}`).not.toBeNull();
    }
  });

  it("links a field's error and help text through aria-describedby", async () => {
    await render({ errors: { host: "settings.email.validation.host_required" } });

    const host = container.querySelector<HTMLInputElement>("#email-host");
    const describedBy = host?.getAttribute("aria-describedby") ?? "";
    const described = describedBy
      .split(" ")
      .map(id => container.querySelector(`#${id}`))
      .filter((node): node is Element => node !== null)
      .map(node => node.textContent ?? "");

    expect(described.join(" ")).toContain("settings.email.validation.host_required");
  });
});

describe("password field", () => {
  it("never shows a stored password, and starts empty on every open", async () => {
    const { onPasswordChange } = await render({ value: baseValue(), typedPassword: "" });

    const password = container.querySelector<HTMLInputElement>("#email-password");
    expect(password?.type).toBe("password");
    expect(password?.value).toBe("");
    expect(password?.placeholder).toBe("settings.email.field.password.placeholder");

    await typeInto(password as HTMLInputElement, "secret");
    expect(onPasswordChange).toHaveBeenCalledWith("secret");
  });

  it("shows the required-password error, because the server refuses a save without one", async () => {
    await render({
      value: baseValue({ active: true }),
      typedPassword: "",
      errors: { password: "settings.email.validation.password_required" },
    });

    const password = container.querySelector<HTMLInputElement>("#email-password");
    expect(password?.getAttribute("aria-invalid")).toBe("true");

    const describedBy = password?.getAttribute("aria-describedby") ?? "";
    const described = describedBy
      .split(" ")
      .map(id => container.querySelector(`#${id}`))
      .filter((node): node is Element => node !== null)
      .map(node => node.textContent ?? "")
      .join(" ");

    expect(described).toContain("settings.email.validation.password_required");
  });
});

describe("editing", () => {
  it("reports a host edit as a patch", async () => {
    const { onChange } = await render();
    await typeInto(container.querySelector<HTMLInputElement>("#email-host") as HTMLInputElement, "smtp.changed.test");
    expect(onChange).toHaveBeenCalledWith({ host: "smtp.changed.test" });
  });

  it("commits a port on blur and clamps it into the valid range", async () => {
    const { onChange } = await render();
    const port = container.querySelector<HTMLInputElement>("#email-port") as HTMLInputElement;

    await typeInto(port, "70000");
    await blur(port);

    expect(onChange).toHaveBeenCalledWith({ port: 65535 });
  });

  it("reverts a port that is not a number instead of sending NaN", async () => {
    const { onChange } = await render();
    const port = container.querySelector<HTMLInputElement>("#email-port") as HTMLInputElement;

    await typeInto(port, "");
    await blur(port);

    // The previous value (587) is restored in the field and nothing is committed.
    expect(port.value).toBe("587");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("IMAP fields", () => {
  it("reports an IMAP host edit as a patch", async () => {
    const { onChange } = await render();
    await typeInto(
      container.querySelector<HTMLInputElement>("#email-imap-host") as HTMLInputElement,
      "imap.example.com"
    );
    expect(onChange).toHaveBeenCalledWith({ imapHost: "imap.example.com" });
  });

  it("clamps an IMAP port into the valid range on blur", async () => {
    const { onChange } = await render({
      value: baseValue({ imapHost: "imap.example.com", imapPort: 993 }),
    });
    const port = container.querySelector<HTMLInputElement>("#email-imap-port") as HTMLInputElement;

    await typeInto(port, "70000");
    await blur(port);

    expect(onChange).toHaveBeenCalledWith({ imapPort: 65535 });
  });

  it("clears the IMAP port as null, never 0, when the field is emptied", async () => {
    const { onChange } = await render({
      value: baseValue({ imapHost: "imap.example.com", imapPort: 993 }),
    });
    const port = container.querySelector<HTMLInputElement>("#email-imap-port") as HTMLInputElement;

    await typeInto(port, "");
    await blur(port);

    expect(onChange).toHaveBeenCalledWith({ imapPort: null });
    expect(port.value).toBe("");
  });

  it("shows an IMAP validation error through aria-describedby", async () => {
    await render({
      value: baseValue({ imapHost: "imap.example.com", imapPort: null }),
      errors: { imapPort: "settings.email.validation.imap_port_required" },
    });

    const port = container.querySelector<HTMLInputElement>("#email-imap-port");
    expect(port?.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector("#email-imap-port-help")?.textContent).toContain(
      "settings.email.validation.imap_port_required"
    );
  });
});

describe("checkboxes", () => {
  it("binds checked from props, so a persisted state is what the control shows", async () => {
    await render({ value: baseValue({ secure: true, active: false }) });

    const secure = container.querySelector<HTMLInputElement>("#email-secure");
    const active = container.querySelector<HTMLInputElement>("#email-active");
    expect(secure?.checked).toBe(true);
    expect(active?.checked).toBe(false);
  });

  it("reports a toggle on the first click", async () => {
    const { onChange } = await render({ value: baseValue({ active: false }) });
    const active = container.querySelector<HTMLInputElement>("#email-active") as HTMLInputElement;

    await act(async () => {
      active.click();
    });

    expect(onChange).toHaveBeenCalledWith({ active: true });
  });
});

describe("disabled state", () => {
  it("freezes every control while a save is in flight", async () => {
    await render({ disabled: true });

    for (const id of CONTROL_IDS) {
      expect(
        container.querySelector<HTMLInputElement>(`#${id}`)?.disabled,
        `${id} is not disabled`
      ).toBe(true);
    }
  });
});
