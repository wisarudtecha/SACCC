// @vitest-environment jsdom
import { act } from "react";
import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import EscalationRecipientInput from "./EscalationRecipientInput";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => {},
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string, params?: Record<string, string | number>) => {
    if (!params) return key;
    return Object.entries(params).reduce(
      (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
      key
    );
  }
};

interface HarnessProps {
  initial?: string[];
  hasError?: boolean;
  onChange?: (next: string[]) => void;
  otherRecipients?: { label: string; values: string[] }[];
  hideLabel?: boolean;
}

const Harness: React.FC<HarnessProps> = ({
  initial = [],
  hasError = false,
  onChange,
  otherRecipients,
  hideLabel = false
}) => {
  const [value, setValue] = useState(initial);
  return (
    <EscalationRecipientInput
      id="recipient"
      label="To"
      value={value}
      hasError={hasError}
      hideLabel={hideLabel}
      otherRecipients={otherRecipients}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

let container: HTMLDivElement;
let root: Root;

const render = (props: Partial<HarnessProps> = {}): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <Harness {...props} />
      </LanguageContext.Provider>
    );
  });
};

const renderStatic = (value: string[], hasError: boolean): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <EscalationRecipientInput
          id="recipient"
          label="To"
          value={value}
          hasError={hasError}
          onChange={() => {}}
        />
      </LanguageContext.Provider>
    );
  });
};

const query = <T extends Element>(selector: string): T => {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`not rendered: ${selector}`);
  return element;
};

const fieldBox = (): HTMLElement => {
  const textarea = query<HTMLTextAreaElement>("#recipient-input");
  if (!textarea.parentElement) throw new Error("textarea has no field box");
  return textarea.parentElement;
};

const setText = (element: HTMLTextAreaElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
};

const typeIntoField = async (value: string): Promise<HTMLTextAreaElement> => {
  const textarea = query<HTMLTextAreaElement>("#recipient-input");
  await act(async () => {
    setText(textarea, value);
  });
  return textarea;
};

const pressEnter = async (textarea: HTMLTextAreaElement): Promise<void> => {
  await act(async () => {
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    );
  });
};

const clickAdd = async (): Promise<void> => {
  const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find(candidate =>
    (candidate.textContent ?? "").includes("crud.case_escalation.recipient.add")
  );
  if (!button) throw new Error("Add button not found");
  await act(async () => {
    button.click();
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

describe("EscalationRecipientInput", () => {
  it("adds an address on Enter and renders it inside the field box", async () => {
    const onChange = vi.fn();
    render({ onChange });

    const textarea = await typeIntoField("a@example.com");
    await pressEnter(textarea);

    expect(onChange).toHaveBeenCalledWith(["a@example.com"]);
    expect(fieldBox().textContent).toContain("a@example.com");
    expect(container.querySelector("ul")).toBeNull();
    expect(
      container.querySelector('button[aria-label="crud.case_escalation.recipient.remove"]')
    ).not.toBeNull();
  });

  it("adds an address with the Add button", async () => {
    const onChange = vi.fn();
    render({ onChange });

    await typeIntoField("b@example.com");
    await clickAdd();

    expect(onChange).toHaveBeenCalledWith(["b@example.com"]);
    expect(fieldBox().textContent).toContain("b@example.com");
  });

  it("adds a batch separated by semicolons and trims every entry", async () => {
    const onChange = vi.fn();
    render({ onChange });

    const textarea = await typeIntoField(" user1@email.com ; user2@email.com ;;  user3@email.com ; ");
    await pressEnter(textarea);

    expect(onChange).toHaveBeenCalledWith([
      "user1@email.com",
      "user2@email.com",
      "user3@email.com"
    ]);
    expect(fieldBox().textContent).toContain("user1@email.com");
    expect(fieldBox().textContent).toContain("user2@email.com");
    expect(fieldBox().textContent).toContain("user3@email.com");
    expect(query<HTMLTextAreaElement>("#recipient-input").value).toBe("");
  });

  it("adds a batch through the Add button too", async () => {
    const onChange = vi.fn();
    render({ onChange });

    await typeIntoField("first@example.com;second@example.com");
    await clickAdd();

    expect(onChange).toHaveBeenCalledWith(["first@example.com", "second@example.com"]);
  });

  it("refuses a batch when any entry is invalid and keeps the whole text for correction", async () => {
    const onChange = vi.fn();
    render({ onChange });

    const textarea = await typeIntoField("good@example.com; bad");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.invalid"
    );
    expect(query<HTMLTextAreaElement>("#recipient-input").value).toBe("good@example.com; bad");
  });

  it("refuses a batch that repeats an address inside the same batch", async () => {
    const onChange = vi.fn();
    render({ onChange });

    const textarea = await typeIntoField("a@example.com; A@example.com");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.duplicate"
    );
  });

  it("refuses a batch whose address already exists in the field", async () => {
    const onChange = vi.fn();
    render({ initial: ["a@example.com"], onChange });

    const textarea = await typeIntoField("b@example.com; A@example.com");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.duplicate"
    );
  });

  it("refuses an invalid address with a message", async () => {
    const onChange = vi.fn();
    render({ onChange });

    const textarea = await typeIntoField("bad");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.invalid"
    );
  });

  it("refuses a duplicate address", async () => {
    const onChange = vi.fn();
    render({ initial: ["a@example.com"], onChange });

    const textarea = await typeIntoField("A@example.com");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.duplicate"
    );
    expect(container.querySelectorAll('button[aria-label*="remove"]')).toHaveLength(1);
  });

  it("removes a chip through its own button", async () => {
    const onChange = vi.fn();
    render({ initial: ["a@example.com", "b@example.com"], onChange });

    const removeButton = [...container.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="crud.case_escalation.recipient.remove"]'
    )].find((button) => (button.parentElement?.textContent ?? "").includes("a@example.com"));
    if (!removeButton) throw new Error("remove button for a@example.com not found");
    await act(async () => {
      removeButton.click();
    });

    expect(onChange).toHaveBeenCalledWith(["b@example.com"]);
    expect(fieldBox().textContent).not.toContain("a@example.com");
  });

  it("refuses an address already present in another recipient field", async () => {
    const onChange = vi.fn();
    render({
      onChange,
      otherRecipients: [{ label: "To", values: ["a@example.com"] }]
    });

    const textarea = await typeIntoField("A@example.com");
    await pressEnter(textarea);

    expect(onChange).not.toHaveBeenCalled();
    expect(query<HTMLElement>('[role="alert"]').textContent).toContain(
      "crud.case_escalation.recipient.duplicate_in"
    );
  });

  it("hides the field label when a section header already names it", () => {
    render({ hideLabel: true });

    expect(container.querySelector('label[for="recipient-input"]')).toBeNull();
    expect(query<HTMLTextAreaElement>("#recipient-input").getAttribute("aria-label")).toBe("To");
  });

  it("shows the field error border only when hasError is true", () => {
    renderStatic(["a@example.com"], false);
    expect(fieldBox().className).not.toContain("border-error-500");

    renderStatic(["a@example.com"], true);
    expect(fieldBox().className).toContain("border-error-500");
  });
});
