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
import type { ComponentProps } from "react";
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
