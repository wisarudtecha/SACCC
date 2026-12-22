// @vitest-environment jsdom
//
// The recipient field is a tag input: addresses are chips, Enter or the Add control commits, and a
// bad address is refused with a message that says so. Two rules are load-bearing and only a
// component test can see them:
//
//   - the field is a real `<input type="text">` with a `<label htmlFor>`, NOT `type="email"` — a
//     native constraint would block the form's submit before the app's own validation could explain
//     what is wrong (recorded anti-regression lesson);
//   - each chip's remove control is its own `<button type="button">` with an accessible name, so a
//     keyboard user can take one address back without retyping the rest.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import EmailRecipientInput from "./EmailRecipientInput";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string, params?: Record<string, string>) =>
    params ? `${key}:${Object.values(params).join("|")}` : key
};

let container: HTMLDivElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn>;
let value: string[] = [];
let error: "required" | "invalid" | undefined;

const Probe: React.FC = () => (
  <LanguageContext.Provider value={languageValue}>
    <EmailRecipientInput
      id="to-field"
      label="To"
      value={value}
      onChange={onChange as unknown as (next: string[]) => void}
      error={error}
      hint="Up to 10 addresses"
    />
  </LanguageContext.Provider>
);

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
};

const input = (): HTMLInputElement => {
  const element = container.querySelector<HTMLInputElement>("#to-field");
  if (!element) {
    throw new Error("the recipient input is not rendered");
  }
  return element;
};

const typeInto = async (text: string): Promise<void> => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const pressEnter = async (): Promise<void> => {
  await act(async () => {
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    );
  });
};

const pressBackspace = async (): Promise<void> => {
  await act(async () => {
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true })
    );
  });
};

const clickAdd = async (): Promise<void> => {
  const add = Array.from(container.querySelectorAll("button")).find((button) =>
    (button.textContent ?? "").includes("message_history.send.recipient.add")
  );
  if (!add) {
    throw new Error("the Add control is not rendered");
  }
  await act(async () => {
    add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const clickRemove = async (index: number): Promise<void> => {
  const buttons = Array.from(container.querySelectorAll("button")).filter((button) =>
    (button.getAttribute("aria-label") ?? "").includes("message_history.send.recipient.remove")
  );
  expect(buttons.length).toBeGreaterThan(index);
  await act(async () => {
    buttons[index].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const alertText = (): string => container.querySelector('[role="alert"]')?.textContent ?? "";

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onChange = vi.fn();
  value = [];
  error = undefined;
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("EmailRecipientInput", () => {
  it("adds an address on Enter and clears the field", async () => {
    await render();
    await typeInto("customer@example.com");
    await pressEnter();

    expect(onChange).toHaveBeenCalledWith(["customer@example.com"]);
    expect(input().value).toBe("");
  });

  it("adds an address with the Add control as well", async () => {
    await render();
    await typeInto("a@x.com");
    await clickAdd();

    expect(onChange).toHaveBeenCalledWith(["a@x.com"]);
  });

  it("adds a semicolon-separated batch and trims every entry", async () => {
    await render();
    await typeInto(" first@example.com ; second@example.com ;; third@example.com ;");
    await pressEnter();

    expect(onChange).toHaveBeenCalledWith([
      "first@example.com",
      "second@example.com",
      "third@example.com"
    ]);
    expect(input().value).toBe("");
  });

  it("adds a batch through the Add control too", async () => {
    await render();
    await typeInto("a@x.com; b@y.com");
    await clickAdd();

    expect(onChange).toHaveBeenCalledWith(["a@x.com", "b@y.com"]);
  });

  it("refuses a batch when any entry is malformed and keeps the text", async () => {
    await render();
    await typeInto("good@example.com; bad");
    await pressEnter();

    expect(onChange).not.toHaveBeenCalled();
    expect(alertText()).toContain("message_history.send.field.invalid_email");
    expect(input().value).toBe("good@example.com; bad");
  });

  it("refuses a batch that repeats an address inside the batch", async () => {
    await render();
    await typeInto("a@x.com; A@x.com");
    await pressEnter();

    expect(onChange).not.toHaveBeenCalled();
    expect(alertText()).toContain("message_history.send.field.duplicate_email");
  });

  it("refuses a malformed address with a visible message and does not call onChange", async () => {
    await render();
    await typeInto("not-an-address");
    await pressEnter();

    expect(onChange).not.toHaveBeenCalled();
    expect(alertText()).toContain("message_history.send.field.invalid_email");
    expect(input().getAttribute("aria-invalid")).toBe("true");
  });

  it("refuses a duplicate address, whatever its casing", async () => {
    value = ["Customer@Example.com"];
    await render();
    await typeInto("customer@example.com");
    await pressEnter();

    expect(onChange).not.toHaveBeenCalled();
    // A duplicate says so in its own words: "already added" and "not a valid address" are different
    // problems, and a reader who typed a valid address twice needs the first message.
    expect(alertText()).toContain("message_history.send.field.duplicate_email");
    expect(input().getAttribute("aria-invalid")).toBe("true");
  });

  it("removes one chip with its own labelled button, leaving the rest", async () => {
    value = ["a@x.com", "b@y.com"];
    await render();
    await clickRemove(0);

    expect(onChange).toHaveBeenCalledWith(["b@y.com"]);
  });

  it("takes the last address back on Backspace when the field is empty", async () => {
    value = ["a@x.com", "b@y.com"];
    await render();
    await pressBackspace();

    expect(onChange).toHaveBeenCalledWith(["a@x.com"]);
  });

  it("does not steal a Backspace that is editing text", async () => {
    value = ["a@x.com"];
    await render();
    await typeInto("hal");
    await pressBackspace();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the required message and marks the field invalid when told to", async () => {
    error = "required";
    await render();

    expect(alertText()).toContain("message_history.send.field.required");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(input().getAttribute("aria-describedby")).toContain(
      container.querySelector('[role="alert"]')?.id ?? "missing-alert-id"
    );
  });

  it("is reachable by its label and associates its hint", async () => {
    await render();
    const label = container.querySelector("label");
    expect(label?.getAttribute("for")).toBe("to-field");
    expect(container.textContent).toContain("Up to 10 addresses");
  });
});
