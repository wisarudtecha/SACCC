// @vitest-environment jsdom
import { act } from "react";
import type { FC } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { EmailPlaceholderSource } from "./useEmailPlaceholders";
import PlaceholderSelector from "./PlaceholderSelector";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => {},
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

const SOURCE: EmailPlaceholderSource = {
  placeholders: [
    {
      key: "case.id",
      token: "{{case.id}}",
      label: "Case number",
      labelTh: "เลขที่เคส",
      category: "cms",
      description: "The case identifier",
      example: ""
    },
    {
      key: "case.typeName",
      token: "{{case.typeName}}",
      label: "Case type",
      labelTh: "ประเภทเคส",
      category: "cms",
      description: "",
      example: ""
    },
    {
      key: "customer.name",
      token: "{{customer.name}}",
      label: "Customer name",
      labelTh: "ชื่อลูกค้า",
      category: "crm",
      description: "",
      example: ""
    }
  ],
  isLoading: false,
  isError: false,
  refetch: () => {}
};

interface Props {
  variant?: "panel" | "chips";
  onSelect?: (token: string) => void;
}

const Render: FC<Props> = ({ variant = "panel", onSelect = () => {} }) => (
  <PlaceholderSelector
    source={SOURCE}
    onSelect={onSelect}
    variant={variant}
    fieldLabel="Subject"
  />
);

let container: HTMLDivElement;
let root: Root;

const render = (props: Props = {}): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <Render {...props} />
      </LanguageContext.Provider>
    );
  });
};

const trigger = (): HTMLButtonElement => {
  const button = container.querySelector<HTMLButtonElement>(
    'button[aria-haspopup="dialog"]'
  );
  if (!button) throw new Error("placeholder trigger not found");
  return button;
};

const openPanel = (): void => {
  act(() => {
    trigger().click();
  });
};

const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');

const groupButton = (category: string): HTMLButtonElement => {
  const panel = dialog();
  if (!panel) throw new Error("dialog not open");
  const button = [...panel.querySelectorAll<HTMLButtonElement>("button")].find(
    candidate =>
      candidate.getAttribute("aria-expanded") !== null &&
      (candidate.textContent ?? "").includes(category)
  );
  if (!button) throw new Error(`group button "${category}" not found`);
  return button;
};

const setSearch = (value: string): void => {
  const input = dialog()?.querySelector<HTMLInputElement>('input[type="search"]');
  if (!input) throw new Error("search input not found");
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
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

describe("PlaceholderSelector", () => {
  it("opens a full-height right-side drawer when the trigger is clicked", () => {
    render();
    openPanel();

    const panel = dialog();
    expect(panel).not.toBeNull();
    expect(panel?.className).toContain("h-full");
    expect(panel?.className).toContain("sm:max-w-2xl");
    expect(panel?.textContent).toContain("crud.email_placeholder.title");
    expect(panel?.textContent).toContain("crud.email_placeholder.hint");
    expect(
      panel?.querySelector('button[aria-label="crud.email_placeholder.action.close"]')
    ).not.toBeNull();
  });

  it("expands only the first group by default and toggles headers", () => {
    render();
    openPanel();

    const panel = dialog();
    expect(groupButton("cms").getAttribute("aria-expanded")).toBe("true");
    expect(groupButton("crm").getAttribute("aria-expanded")).toBe("false");
    expect(panel?.textContent).toContain("Case number");
    expect(panel?.textContent).not.toContain("Customer name");

    act(() => {
      groupButton("crm").click();
    });
    expect(groupButton("crm").getAttribute("aria-expanded")).toBe("true");
    expect(dialog()?.textContent).toContain("Customer name");

    act(() => {
      groupButton("cms").click();
    });
    expect(groupButton("cms").getAttribute("aria-expanded")).toBe("false");
    expect(dialog()?.textContent).not.toContain("Case number");
    expect(dialog()?.textContent).toContain("Customer name");
  });

  it("renders placeholders as inline token badges", () => {
    render();
    openPanel();

    const panel = dialog();
    const badges = [...(panel?.querySelectorAll<HTMLButtonElement>("ul button") ?? [])];
    const caseNumber = badges.find(button => (button.textContent ?? "") === "Case number");
    expect(caseNumber).not.toBeUndefined();
    expect(caseNumber?.className).toContain("rounded-full");
    expect(caseNumber?.className).toContain("min-h-8");
  });

  it("searches by key and keeps the first visible group expanded", () => {
    render();
    openPanel();

    setSearch("case.id");

    expect(dialog()?.textContent).toContain("Case number");
    expect(dialog()?.textContent).not.toContain("Customer name");
    expect(groupButton("cms").getAttribute("aria-expanded")).toBe("true");
  });

  it("closes on Escape without closing the layer underneath and returns focus to the trigger", () => {
    const bubbleSpy = vi.fn();
    document.addEventListener("keydown", bubbleSpy);
    try {
      render();
      openPanel();
      expect(dialog()).not.toBeNull();

      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
      });

      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(trigger());
      expect(bubbleSpy).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", bubbleSpy);
    }
  });

  it("closes on backdrop click and on the close button", () => {
    render();
    openPanel();

    const backdrop = document.querySelector<HTMLElement>(
      '[data-testid="placeholder-panel-backdrop"]'
    );
    expect(backdrop).not.toBeNull();
    act(() => {
      backdrop?.click();
    });
    expect(dialog()).toBeNull();

    openPanel();
    const close = dialog()?.querySelector<HTMLButtonElement>(
      'button[aria-label="crud.email_placeholder.action.close"]'
    );
    expect(close).not.toBeNull();
    act(() => {
      close?.click();
    });
    expect(dialog()).toBeNull();
  });

  it("keeps the chips variant unchanged", () => {
    const onSelect = vi.fn();
    render({ variant: "chips", onSelect });

    expect(dialog()).toBeNull();
    const quick = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      button => (button.textContent ?? "") === "Case number"
    );
    expect(quick).not.toBeUndefined();
    act(() => {
      quick?.click();
    });
    expect(onSelect).toHaveBeenCalledWith("{{case.id}}");
  });
});
