// @vitest-environment jsdom
//
// The shared searchable picker's contract, pinned at the level jsdom can prove:
//   - it exposes the combobox/listbox/option pattern (it used to be divs with onClick);
//   - `placement="fixed"` draws the open list as an OVERLAY (`position: fixed`), which is
//     what stops a dropdown inside a scrolling dialog from resizing that dialog;
//   - opening focuses the search box WITHOUT scrolling the list (measured in a real
//     browser: `focus()` scrolled the list 21px and pushed the search box 20px above the
//     list's top edge).
import { act } from "react";
import { useState } from "react";
import type { ComponentProps, FC } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import CustomizableSelect from "./CustomizableSelect";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => {},
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

const OPTIONS = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Bravo" },
  { value: "c", label: "Charlie" }
];

interface PreviewOption {
  value: string;
  label: string;
  body?: string;
}

const OPTIONS_WITH_BODY: PreviewOption[] = [
  { value: "a", label: "Alpha", body: "<p>Hello, {{case.unitName}}.</p>" },
  { value: "b", label: "Bravo" }
];

const ControlledPreviewSelect: FC<{
  options: PreviewOption[];
  resolvePreviewToken?: (key: string) => string;
  hideSelectedPreview?: boolean;
}> = ({ options, resolvePreviewToken, hideSelectedPreview }) => {
  const [value, setValue] = useState("");
  return (
    <CustomizableSelect
      id="picker"
      multiple={false}
      options={options}
      value={value}
      onChange={next => setValue(typeof next === "string" ? next : next[0] ?? "")}
      resolvePreviewToken={resolvePreviewToken}
      hideSelectedPreview={hideSelectedPreview}
    />
  );
};

const renderControlled = (
  options: PreviewOption[],
  resolvePreviewToken?: (key: string) => string,
  hideSelectedPreview?: boolean
): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <ControlledPreviewSelect
          options={options}
          resolvePreviewToken={resolvePreviewToken}
          hideSelectedPreview={hideSelectedPreview}
        />
      </LanguageContext.Provider>
    );
  });
};

const hoverOption = (option: HTMLElement): void => {
  act(() => {
    option.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  });
};

const chooseOption = (label: string): void => {
  const option = [...(listbox()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])].find(
    candidate => (candidate.textContent ?? "").trim() === label
  );
  if (!option) throw new Error(`option "${label}" not found`);
  act(() => {
    option.click();
  });
};

let container: HTMLDivElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn>;

const render = (
  props: Partial<ComponentProps<typeof CustomizableSelect>> = {}
): void => {
  act(() => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <CustomizableSelect
          id="picker"
          multiple={false}
          options={OPTIONS}
          value=""
          onChange={onChange}
          {...props}
        />
      </LanguageContext.Provider>
    );
  });
};

const openList = (): void => {
  act(() => {
    container.querySelector<HTMLElement>("#picker")?.click();
  });
};

const listbox = (): HTMLElement | null =>
  container.querySelector<HTMLElement>("#picker-listbox");

beforeEach(() => {
  onChange = vi.fn();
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

describe("semantics", () => {
  it("renders the trigger as a combobox and the list as a listbox of options", () => {
    render();
    const trigger = container.querySelector("#picker");
    expect(trigger?.getAttribute("role")).toBe("combobox");
    expect(trigger?.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");

    openList();

    expect(container.querySelector("#picker")?.getAttribute("aria-expanded")).toBe("true");
    expect(listbox()?.getAttribute("role")).toBe("listbox");
    const options = [...(listbox()?.querySelectorAll('[role="option"]') ?? [])];
    expect(options.map(option => option.textContent)).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("chooses an option on click and closes", () => {
    render();
    openList();

    act(() => {
      listbox()?.querySelectorAll<HTMLElement>('[role="option"]')[1]?.click();
    });

    expect(onChange).toHaveBeenCalledWith("b");
    expect(listbox()).toBeNull();
  });
});

describe("placement", () => {
  it('draws the list as a fixed OVERLAY when asked, so a dialog cannot grow', () => {
    render({ placement: "fixed" });
    openList();

    const list = listbox();
    expect(list).not.toBeNull();
    // Inline style, so the browser is told explicitly rather than via a utility class.
    expect(list?.style.position).toBe("fixed");
    // Out of the document flow: this is what stops an open list from resizing its parent.
    expect(list?.className).not.toContain("absolute");
  });

  it("keeps the default in-flow-adjacent behaviour (absolute) when no placement is given", () => {
    render();
    openList();

    expect(listbox()?.className).toContain("absolute");
    expect(listbox()?.style.position).toBe("");
  });
});

describe("preview", () => {
  it("shows a large tooltip preview on hover and none for options without a body", () => {
    renderControlled(OPTIONS_WITH_BODY);
    openList();

    const options = [...(listbox()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    hoverOption(options[0]);
    const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toContain("Hello, [case.unitName].");

    hoverOption(options[1]);
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("uses the resolver and never prints raw token syntax", () => {
    renderControlled(OPTIONS_WITH_BODY, key => (key === "case.unitName" ? "Unit A" : key));
    openList();
    chooseOption("Alpha");

    const preview = container.querySelector<HTMLElement>('[role="region"]');
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain("Hello, Unit A.");
    expect(preview?.textContent).not.toContain("{{");
  });

  it("shows the selected preview below the dropdown and toggles it", () => {
    renderControlled(OPTIONS_WITH_BODY);
    openList();
    chooseOption("Alpha");

    const hideButton = [...container.querySelectorAll<HTMLButtonElement>("button")].find(button =>
      (button.textContent ?? "").includes("common.hide_preview")
    );
    expect(hideButton).not.toBeUndefined();
    expect(container.querySelector('[role="region"]')?.textContent).toContain(
      "Hello, [case.unitName]."
    );

    act(() => {
      hideButton?.click();
    });
    expect(hideButton?.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector('[role="region"]')).toBeNull();

    const showButton = [...container.querySelectorAll<HTMLButtonElement>("button")].find(button =>
      (button.textContent ?? "").includes("common.show_preview")
    );
    expect(showButton).not.toBeUndefined();
    act(() => {
      showButton?.click();
    });
    expect(container.querySelector('[role="region"]')?.textContent).toContain(
      "Hello, [case.unitName]."
    );
  });

  it("positions the clear control on the field, not inside the selected preview", () => {
    renderControlled(OPTIONS_WITH_BODY);
    openList();
    chooseOption("Alpha");

    const clear = container.querySelector<HTMLButtonElement>('button[aria-label="Clear selection"]');
    expect(clear).not.toBeNull();
    // The button must be positioned against the trigger only; otherwise its absolute `top-1/2`
    // lands in the middle of the preview panel that sits below the field.
    const owner = clear?.parentElement ?? null;
    expect(owner?.querySelector('[role="region"]')).toBeNull();
    expect(owner?.querySelector("#picker")).not.toBeNull();
  });

  it("can hide the selected preview while keeping the hover tooltip", () => {
    renderControlled(OPTIONS_WITH_BODY, undefined, true);
    openList();

    const options = [...(listbox()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    hoverOption(options[0]);
    expect(container.querySelector('[role="tooltip"]')).not.toBeNull();

    chooseOption("Alpha");
    expect(container.querySelector('[role="region"]')).toBeNull();
    expect(
      [...container.querySelectorAll("button")].some(button =>
        (button.textContent ?? "").includes("common.hide_preview")
      )
    ).toBe(false);
  });

  it("renders no preview for an option without a body", () => {
    renderControlled(OPTIONS_WITH_BODY);
    openList();
    chooseOption("Bravo");

    expect(container.querySelector('[role="region"]')).toBeNull();
    expect(
      [...container.querySelectorAll("button")].some(button =>
        (button.textContent ?? "").match(/common\.(show|hide)_preview/)
      )
    ).toBe(false);
  });

  it("renders untrusted body HTML through the allowlist", () => {
    const hostile: PreviewOption[] = [
      {
        value: "x",
        label: "Hostile",
        body: "<p>Safe text</p><script>window.__xss=1</script><img src='x' onerror='alert(1)'>"
      }
    ];
    renderControlled(hostile);
    openList();
    chooseOption("Hostile");

    const preview = container.querySelector<HTMLElement>('[role="region"]');
    expect(preview?.textContent).toContain("Safe text");
    expect(preview?.querySelector("script")).toBeNull();
    expect(preview?.querySelector("img")).toBeNull();
  });
});

describe("focusing the search box", () => {
  it("focuses the search input on open", () => {
    render();
    openList();

    const search = listbox()?.querySelector('input[type="text"]');
    expect(document.activeElement).toBe(search);
  });

  // The `preventScroll` half of that focus call is NOT asserted here: jsdom does not model
  // scrolling, and which prototype owns `focus` is an implementation detail of the DOM
  // shim, so a spy on it proves nothing. It is verified where it can be measured - in a
  // real browser the list's `scrollTop` is 0 on open and the search box sits fully inside
  // the panel (it was 21px outside before the fix).
});
