// src/core/components/rich-text/RichTextEditor.test.tsx
//
// The React contract of the editor, through the real component and a real Tiptap
// instance:
//
//   1. the initial HTML is what is displayed, and loading it does NOT report a change;
//   2. an unrelated parent re-render neither replaces the document nor emits;
//   3. a genuinely different `value` (Reset / another record) DOES replace it, still
//      without emitting;
//   4. the placeholder seam inserts into the document and reports the new HTML;
//   5. the empty-state hint follows the document;
//   6. `disabled` stops both editing and insertion.
//
// Typing is not simulated: jsdom has no beforeinput pipeline, so a "typed" keystroke
// would be a test of the harness rather than of the editor. The document-change path
// is exercised through the same insertion the Placeholder Selector uses, which is
// the one this integration adds. The caret rule itself is proven in
// richTextInsertion.test.ts.
//
// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RichTextEditor from "./RichTextEditor";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(",")}` : key,
    language: "en"
  })
}));

interface HarnessProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

/** Mirrors how EmailTemplateFormModal renders the editor. */
const Harness: React.FC<HarnessProps> = ({ value, onChange, disabled, placeholder }) => (
  <RichTextEditor
    value={value}
    onChange={onChange}
    disabled={disabled}
    placeholder={placeholder}
    ariaLabel="Email body"
    id="message-template-body"
    renderToolbarActions={(insertText) => (
      <button type="button" data-testid="insert-placeholder" onClick={() => insertText("{{caseId}}")}>
        insert
      </button>
    )}
  />
);

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const render = (element: React.ReactElement) => {
  act(() => {
    root.render(element);
  });
};

const editable = () => container.querySelector<HTMLElement>("[contenteditable='true']");
const content = () => container.querySelector<HTMLElement>(".tiptap")?.innerHTML ?? "";

const clickInsert = () => {
  const button = container.querySelector<HTMLButtonElement>("[data-testid='insert-placeholder']");
  act(() => {
    button?.click();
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

describe("RichTextEditor", () => {
  it("renders the stored HTML and reports nothing while loading it", () => {
    const onChange = vi.fn();

    render(<Harness value="<p>Hello {{customerName}}</p>" onChange={onChange} />);

    expect(content()).toContain("Hello {{customerName}}");
    expect(editable()).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the document untouched when the parent re-renders with the same value", () => {
    const onChange = vi.fn();

    render(<Harness value="<p>Keep me</p>" onChange={onChange} />);
    const before = content();
    const element = editable();

    // An unrelated parent state change, landing on the same value.
    render(<Harness value="<p>Keep me</p>" onChange={vi.fn()} />);

    expect(content()).toBe(before);
    // Replacing the document would have recreated the editable element's contents;
    // the same node is still in place.
    expect(editable()).toBe(element);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("applies a genuinely different value without emitting it back", () => {
    const onChange = vi.fn();

    render(<Harness value="<p>Edited</p>" onChange={onChange} />);
    render(<Harness value="<p>Original</p>" onChange={onChange} />);

    expect(content()).toContain("Original");
    expect(content()).not.toContain("Edited");
    // An external load must never look like a user edit.
    expect(onChange).not.toHaveBeenCalled();
  });

  it("inserts the token into the document and reports the serialized HTML", () => {
    const onChange = vi.fn();

    render(<Harness value="" onChange={onChange} />);
    clickInsert();

    // One change per insertion (token and its separator travel together) and the
    // separator is part of the emitted HTML: it is what keeps the caret visible
    // next to the badge.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("<p>{{caseId}} </p>");
    expect(content()).toContain("{{caseId}}");
  });

  it("keeps successive insertions in order", () => {
    const onChange = vi.fn();

    render(<Harness value="" onChange={onChange} />);
    clickInsert();
    clickInsert();

    expect(onChange).toHaveBeenLastCalledWith("<p>{{caseId}} {{caseId}} </p>");
  });

  it("shows the empty hint only while the document is empty", () => {
    render(<Harness value="" onChange={vi.fn()} placeholder="Dear {{assigneeName}}," />);

    expect(container.textContent).toContain("Dear {{assigneeName}},");

    clickInsert();

    expect(container.textContent).not.toContain("Dear {{assigneeName}},");
  });

  it("is read-only and refuses insertion when disabled", () => {
    const onChange = vi.fn();

    render(<Harness value="<p>Saved</p>" onChange={onChange} disabled />);

    expect(container.querySelector("[contenteditable='true']")).toBeNull();
    expect(container.querySelector("[contenteditable='false']")).not.toBeNull();

    clickInsert();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("exposes the field id and accessible name on the editable element", () => {
    render(<Harness value="<p>x</p>" onChange={vi.fn()} />);

    const element = editable();
    expect(element?.getAttribute("id")).toBe("message-template-body");
    expect(element?.getAttribute("aria-label")).toBe("Email body");
    expect(element?.getAttribute("role")).toBe("textbox");
  });

  it("renders the colour controls in the toolbar, disabled when the editor is disabled", () => {
    render(<Harness value="<p>x</p>" onChange={vi.fn()} />);
    const toolbar = container.querySelector('[role="toolbar"]');
    const labels = Array.from(toolbar?.querySelectorAll("button") ?? []).map((button) =>
      button.getAttribute("aria-label")
    );
    expect(labels).toContain("crud.rich_text.color.text.label");
    expect(labels).toContain("crud.rich_text.color.background.label");

    render(<Harness value="<p>x</p>" onChange={vi.fn()} disabled />);
    const disabledButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')
    ).filter((button) =>
      button.getAttribute("aria-label")?.startsWith("crud.rich_text.color.")
    );
    expect(disabledButtons.length).toBeGreaterThan(0);
    expect(disabledButtons.every((button) => button.disabled)).toBe(true);
  });
});
