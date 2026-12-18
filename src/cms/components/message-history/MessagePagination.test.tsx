// @vitest-environment jsdom
//
// The footer is the part the browser turned out to break: the shared `Pagination` switches its
// layout at `xl`, so inside a ~22rem list pane it stacked three blocks and overflowed. This one is
// built for a narrow pane first and grows at `sm`.
//
// The catalog values are supplied for the six shared `crud.common.*` keys, because the component
// interpolates them with `.replace("_START_", …)`: an echoing `t` would make every number in this
// file invisible, and the numbers are the point.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COPY: Record<string, string> = {
  "crud.common.info": "Showing _START_-_END_ of _TOTAL_ entries",
  "crud.common.paginate.info": "Page _PAGE_ of _TOTAL_",
  "crud.common.paginate.previous": "Previous",
  "crud.common.paginate.next": "Next",
  "crud.common.length_menu.show": "Show",
  "crud.common.length_menu.entries": "entries",
  "crud.common.length_menu.select": "Select a pagination"
};

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => COPY[key] ?? key
};

import MessagePagination from "./MessagePagination";
import type { MessagePaginationProps } from "./MessagePagination";

let container: HTMLDivElement;
let root: Root;

const onPageChange = vi.fn();
const onPageSizeChange = vi.fn();

const baseProps = (overrides: Partial<MessagePaginationProps> = {}): MessagePaginationProps => ({
  page: 1,
  pageSize: 10,
  totalFiltered: 31,
  totalPage: 4,
  itemCount: 10,
  onPageChange,
  onPageSizeChange,
  ...overrides
});

const render = async (props: MessagePaginationProps): Promise<void> => {
  await act(async () => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <MessagePagination {...props} />
      </LanguageContext.Provider> as ReactNode
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
};

const text = (): string => container.textContent ?? "";

const click = async (element: Element): Promise<void> => {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const buttonByText = (label: string): HTMLButtonElement => {
  const button = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    candidate => (candidate.textContent ?? "").trim() === label
  );
  if (!button) {
    throw new Error(`no button labelled "${label}" in: ${text()}`);
  }
  return button;
};

beforeEach(() => {
  onPageChange.mockClear();
  onPageSizeChange.mockClear();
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

describe("summary", () => {
  it("shows the visible range and the total on the wide layout", async () => {
    await render(baseProps());
    expect(text()).toContain("Showing 1-10 of 31 entries");
  });

  it("counts a short last page correctly", async () => {
    await render(baseProps({ page: 4, itemCount: 1 }));
    expect(text()).toContain("Showing 31-31 of 31 entries");
  });

  it("shows a page indicator on the compact layout", async () => {
    await render(baseProps({ page: 2 }));
    expect(text()).toContain("Page 2 of 4");
  });

  it("names the pagination region for assistive tech", async () => {
    await render(baseProps());
    expect(container.querySelector("nav")?.getAttribute("aria-label")).toBe(
      "message_history.list.pagination"
    );
  });
});

describe("responsive layout", () => {
  it("keeps exactly one layout visible per breakpoint", async () => {
    await render(baseProps());
    const compact = container.querySelector("[data-testid='pagination-compact']");
    const full = container.querySelector("[data-testid='pagination-full']");
    expect(compact).not.toBeNull();
    expect(full).not.toBeNull();
    // One row for narrow panes, hidden from `sm` up; the full row is the reverse.
    expect(compact?.className).toContain("sm:hidden");
    expect(full?.className).toContain("hidden");
    expect(full?.className).toContain("sm:flex");
    expect(full?.className).toContain("flex-wrap");
  });
});

describe("page changes", () => {
  it("hands the clicked page number to the hook", async () => {
    await render(baseProps({ page: 2 }));
    await click(buttonByText("3"));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("marks the current page", async () => {
    await render(baseProps({ page: 2 }));
    const current = container.querySelector("[aria-current='page']");
    expect(current?.textContent).toBe("2");
  });

  it("disables Previous on the first page and Next on the last", async () => {
    // The aria-label is the TRANSLATED word, not the key, so it is looked up by its copy — and
    // the arrays are asserted non-empty, because an empty list would make `every` vacuously true.
    const buttonsLabelled = (label: string): HTMLButtonElement[] =>
      Array.from(container.querySelectorAll<HTMLButtonElement>("button")).filter(
        button => button.getAttribute("aria-label") === label
      );

    await render(baseProps({ page: 1 }));
    const previous = buttonsLabelled("Previous");
    expect(previous.length).toBeGreaterThan(0);
    expect(previous.every(button => button.disabled)).toBe(true);
    expect(buttonsLabelled("Next").every(button => button.disabled)).toBe(false);

    await render(baseProps({ page: 4 }));
    const next = buttonsLabelled("Next");
    expect(next.length).toBeGreaterThan(0);
    expect(next.every(button => button.disabled)).toBe(true);
    expect(buttonsLabelled("Previous").every(button => button.disabled)).toBe(false);
  });

  it("steps one page at a time from the middle", async () => {
    await render(baseProps({ page: 2, totalPage: 4 }));
    const nextButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).filter(
      button => button.getAttribute("aria-label") === "Next"
    );
    expect(nextButtons.length).toBeGreaterThan(0);
    await click(nextButtons[0]);
    expect(onPageChange).toHaveBeenCalledWith(3);

    const previousButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).filter(
      button => button.getAttribute("aria-label") === "Previous"
    );
    await click(previousButtons[0]);
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("keeps a five-page window around the current page", async () => {
    await render(baseProps({ page: 7, totalPage: 10 }));
    const numbers = Array.from(container.querySelectorAll<HTMLButtonElement>("button"))
      .map(button => (button.textContent ?? "").trim())
      .filter(label => /^\d+$/.test(label));
    expect(numbers).toEqual(["5", "6", "7", "8", "9"]);
  });
});

describe("page size", () => {
  it("is a labelled control that reports the chosen size", async () => {
    await render(baseProps());
    const select = container.querySelector<HTMLSelectElement>("select");
    if (!select) {
      throw new Error("no page-size select");
    }
    const label = container.querySelector(`label[for='${select.id}']`);
    expect(label?.textContent).toBe("Show");

    await act(async () => {
      select.value = "20";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it("offers the current size as the selected option", async () => {
    await render(baseProps({ pageSize: 20 }));
    const select = container.querySelector<HTMLSelectElement>("select");
    expect(select?.value).toBe("20");
  });
});
