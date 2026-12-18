// @vitest-environment jsdom
//
// The button is extracted so its wording and its icon spacing can be tested without rendering
// CaseCard, which drags in permissions, IndexedDB seeds and the upload API.
//
// The spacing defect is specific: `Button` treats an element child as "icon only" and wraps the
// children in a gapless span, so an icon followed by text ran together. `startIcon` is the prop
// that keeps the button's own `gap-2`.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import CaseMessageHistoryButton from "./CaseMessageHistoryButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  isLoading: false,
  t: (key: string) => key
};

let container: HTMLDivElement;
let root: Root;

const onClick = vi.fn();

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(
      <LanguageContext.Provider value={languageValue}>
        <CaseMessageHistoryButton onClick={onClick} />
      </LanguageContext.Provider> as ReactNode
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
};

beforeEach(() => {
  onClick.mockClear();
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

describe("CaseMessageHistoryButton", () => {
  it("labels the button with the catalog's action text", async () => {
    await render();
    const button = container.querySelector("button");
    expect(button?.textContent).toBe("message_history.action.open");
  });

  it("renders its icon through startIcon so the button's own gap spaces it", async () => {
    await render();
    const button = container.querySelector("button");
    // startIcon is rendered as its own leading span; the text is then a separate child.
    const iconWrapper = button?.firstElementChild;
    expect(iconWrapper?.tagName).toBe("SPAN");
    expect(iconWrapper?.querySelector("svg")).not.toBeNull();
    // The child after the icon wrapper is the label, not another wrapper.
    expect(button?.lastElementChild).toBe(iconWrapper);
  });

  it("calls onClick when pressed", async () => {
    await render();
    const button = container.querySelector("button");
    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
