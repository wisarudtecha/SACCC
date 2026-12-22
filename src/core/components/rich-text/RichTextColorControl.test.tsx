// src/core/components/rich-text/RichTextColorControl.test.tsx
//
// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Editor } from "@tiptap/react";
import RichTextColorControl from "./RichTextColorControl";
import { createRichTextExtensions } from "./richTextEditorExtensions";
import {
  RICH_TEXT_BACKGROUND_COLORS,
  RICH_TEXT_TEXT_COLORS,
  readRichTextSpanStyle
} from "@/core/utils/richTextColors";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    language: "en"
  })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let editor: Editor | null = null;
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot> | null = null;

const createEditor = (content = "<p>hello</p>"): Editor => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: createRichTextExtensions(),
    content
  });
  return editor;
};

const mount = (instance: Editor, role: "text" | "background", activeColor: string | null = null) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <RichTextColorControl editor={instance} disabled={false} role={role} activeColor={activeColor} />
    );
  });
};

const trigger = () => container.querySelector<HTMLButtonElement>("button[aria-haspopup='dialog']");
const dialog = () => container.querySelector<HTMLElement>("[role='dialog']");

const click = (element: Element | null) => {
  act(() => {
    (element as HTMLElement | null)?.click();
  });
};

const spanStyle = (instance: Editor) => {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = instance.getHTML();
  return readRichTextSpanStyle(wrapper.querySelector("span")?.getAttribute("style"));
};

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container?.remove();
  editor?.destroy();
  editor = null;
});

describe("RichTextColorControl", () => {
  it("exposes an accessible trigger and palette dialog", () => {
    const instance = createEditor();
    mount(instance, "text");

    const button = trigger();
    expect(button?.getAttribute("aria-label")).toBe("crud.rich_text.color.text.label");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(dialog()).toBeNull();

    click(button);

    expect(button?.getAttribute("aria-expanded")).toBe("true");
    const paletteDialog = dialog();
    expect(paletteDialog?.getAttribute("aria-label")).toBe("crud.rich_text.color.text.label");
    const swatches = paletteDialog?.querySelectorAll("button[aria-pressed]") ?? [];
    expect(swatches).toHaveLength(RICH_TEXT_TEXT_COLORS.length);
    expect(swatches[0].getAttribute("aria-label")).toBe(RICH_TEXT_TEXT_COLORS[0].labelKey);
  });

  it("applies the chosen text colour to the selection and closes", () => {
    const instance = createEditor();
    instance.commands.selectAll();
    mount(instance, "text");

    click(trigger());
    const swatch = dialog()?.querySelector<HTMLButtonElement>(
      `button[aria-label='${RICH_TEXT_TEXT_COLORS[0].labelKey}']`
    );
    click(swatch ?? null);

    expect(dialog()).toBeNull();
    expect(spanStyle(instance)).toEqual({
      color: RICH_TEXT_TEXT_COLORS[0].value,
      backgroundColor: null,
      hasUnsupportedDeclaration: false
    });
  });

  it("applies the chosen background highlight to the selection", () => {
    const instance = createEditor();
    instance.commands.selectAll();
    mount(instance, "background");

    click(trigger());
    const paletteDialog = dialog();
    const swatches = paletteDialog?.querySelectorAll("button[aria-pressed]") ?? [];
    expect(swatches).toHaveLength(RICH_TEXT_BACKGROUND_COLORS.length);
    click(
      paletteDialog?.querySelector<HTMLButtonElement>(
        `button[aria-label='${RICH_TEXT_BACKGROUND_COLORS[0].labelKey}']`
      ) ?? null
    );

    expect(spanStyle(instance)).toEqual({
      color: null,
      backgroundColor: RICH_TEXT_BACKGROUND_COLORS[0].value,
      hasUnsupportedDeclaration: false
    });
  });

  it("marks the currently applied swatch as pressed", () => {
    const instance = createEditor();
    instance.commands.selectAll();
    instance.chain().setRichTextTextColor(RICH_TEXT_TEXT_COLORS[1].value).run();
    mount(instance, "text", RICH_TEXT_TEXT_COLORS[1].value);

    click(trigger());

    const pressed = dialog()?.querySelectorAll("button[aria-pressed='true']") ?? [];
    expect(pressed).toHaveLength(1);
    expect(pressed[0].getAttribute("aria-label")).toBe(RICH_TEXT_TEXT_COLORS[1].labelKey);
  });

  it("removes the colour from the selected text", () => {
    const instance = createEditor();
    instance.commands.selectAll();
    instance.chain().setRichTextTextColor(RICH_TEXT_TEXT_COLORS[0].value).run();
    mount(instance, "text", RICH_TEXT_TEXT_COLORS[0].value);

    click(trigger());
    const removeButton = dialog()?.querySelector<HTMLButtonElement>(
      "button:not([aria-pressed])"
    );
    expect(removeButton?.textContent).toContain("crud.rich_text.color.remove");
    click(removeButton ?? null);

    expect(instance.getHTML()).toBe("<p>hello</p>");
  });

  it("closes on Escape and returns focus to the trigger without scrolling", () => {
    const instance = createEditor();
    mount(instance, "text");

    const button = trigger();
    act(() => {
      button?.focus();
    });
    click(button);
    expect(dialog()).not.toBeNull();

    act(() => {
      dialog()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
