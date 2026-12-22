// @vitest-environment jsdom
//
// The body editor offers two modes and one output: HTML. What this file proves is the seam between
// them — that neither direction of a switch loses the words, that a placeholder token survives the
// conversion, and that what is submitted is always HTML.
//
// `RichTextEditor` is mocked here on purpose: Tiptap's own behaviour (schema, token chips, the
// "external change vs echo" contract) is covered by the rich-text suite, and standing it up inside
// jsdom again would test Tiptap rather than this component's wiring. The mock is a controlled
// textarea with the same value/onChange contract, which is exactly the interface this component
// depends on.
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "@/core/context/LanguageContextObject";
import type { I18nContextType } from "@/core/types/i18n";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { SendEmailBodyDraft } from "./SendEmailBodyEditor";

vi.mock("@/core/components/rich-text/RichTextEditor", () => ({
  default: ({
    value,
    onChange,
    ariaLabel,
    renderToolbarActions
  }: {
    value: string;
    onChange: (html: string) => void;
    ariaLabel: string;
    renderToolbarActions?: (insertText: (text: string) => void) => ReactNode;
  }) => (
    <div>
      <textarea
        data-testid="mock-rich-text"
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <div data-testid="mock-toolbar-actions">
        {renderToolbarActions?.((text) => onChange(`${value}${text}`))}
      </div>
    </div>
  )
}));

vi.mock("@/core/components/email-placeholder/PlaceholderSelector", () => ({
  default: ({
    onSelect,
    variant
  }: {
    onSelect: (token: string) => void;
    variant?: "panel" | "chips";
  }) => (
    <button type="button" data-testid={`placeholder-${variant ?? "panel"}`} onClick={() => onSelect("{{case.id}}")}>
      insert placeholder
    </button>
  )
}));

import SendEmailBodyEditor, { resolveBodyHtml } from "./SendEmailBodyEditor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const languageValue: I18nContextType = {
  language: "en",
  setLanguage: async () => undefined,
  languages: [{ code: "en", name: "English", nativeName: "English" }],
  t: (key: string) => key
};

const source: EmailPlaceholderSource = {
  placeholders: [],
  isLoading: false,
  isError: false,
  refetch: () => undefined
};

let container: HTMLDivElement;
let root: Root;
let value: SendEmailBodyDraft;
let onChange: ReturnType<typeof vi.fn>;

const Probe: React.FC = () => (
  <LanguageContext.Provider value={languageValue}>
    <SendEmailBodyEditor
      id="body"
      fieldLabel="Email body"
      value={value}
      onChange={onChange as unknown as (next: SendEmailBodyDraft) => void}
      source={source}
      labels={{}}
      removeLabel={(label) => label}
      // The send form decides this from the resolved body; the editor only renders the state.
      hasError={value.mode === "text" && value.text === ""}
    />
  </LanguageContext.Provider>
);

const render = async (): Promise<void> => {
  await act(async () => {
    root.render(<Probe />);
  });
};

const clickMode = async (mode: "html" | "text"): Promise<void> => {
  const button = Array.from(container.querySelectorAll("button[aria-pressed]")).find(
    (element) => element.getAttribute("data-mode") === mode
  );
  if (!button) {
    throw new Error(`no ${mode} mode control`);
  }
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

const lastChange = (): SendEmailBodyDraft => {
  const calls = onChange.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][0] as SendEmailBodyDraft;
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onChange = vi.fn();
  value = { mode: "html", html: "<p>Hello</p>", text: "" };
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("resolveBodyHtml", () => {
  it("returns the editor's html untouched in html mode", () => {
    expect(resolveBodyHtml({ mode: "html", html: "<p>a &amp; b</p>", text: "" })).toBe("<p>a &amp; b</p>");
  });

  it("escapes and paragraph-breaks plain text, keeping tokens", () => {
    expect(resolveBodyHtml({ mode: "text", html: "<p>ignored</p>", text: "Hi {{case.id}}\n\n<b>x</b>" })).toBe(
      "<p>Hi {{case.id}}</p><p><br></p><p>&lt;b&gt;x&lt;/b&gt;</p>"
    );
  });
});

describe("SendEmailBodyEditor", () => {
  it("renders the rich text editor in html mode and the textarea in plain mode", async () => {
    await render();
    expect(container.querySelector('[data-testid="mock-rich-text"]')).not.toBeNull();
    expect(container.querySelector("textarea#body")).toBeNull();

    await clickMode("text");
    value = { ...value, mode: "text" };
    await render();
    expect(container.querySelector("textarea#body")).not.toBeNull();
    expect(container.querySelector('[data-testid="mock-rich-text"]')).toBeNull();
  });

  it("converts html to readable text when switching to plain mode, keeping the words", async () => {
    value = { mode: "html", html: "<p>First line</p><p>Second &amp; last</p>", text: "" };
    await render();
    await clickMode("text");

    expect(lastChange()).toMatchObject({ mode: "text", text: "First line\nSecond & last" });
    // The html is kept, so switching back cannot lose formatting.
    expect(lastChange().html).toBe("<p>First line</p><p>Second &amp; last</p>");
  });

  it("restores the RICH text unchanged when the plain view was not edited", async () => {
    // The requirement: switching to Plain text and back must leave the rich document exactly as it
    // was. The textarea was seeded with the readable text, so nothing in it counts as an edit.
    value = { mode: "html", html: "<p><strong>Bold</strong> and <em>italic</em></p>", text: "" };
    await render();
    await clickMode("text");
    const seeded = lastChange();
    expect(seeded.mode).toBe("text");
    expect(seeded.html).toBe("<p><strong>Bold</strong> and <em>italic</em></p>");

    // Now the reader switches back without typing, from the value the component itself produced.
    value = seeded;
    await render();
    await clickMode("html");
    expect(lastChange()).toMatchObject({
      mode: "html",
      html: "<p><strong>Bold</strong> and <em>italic</em></p>"
    });
  });

  it("keeps colour markup in html mode and via the untouched round trip through plain mode", async () => {
    const coloured =
      '<p><span style="color: #b91c1c; background-color: #fef08a">important</span></p>';
    value = { mode: "html", html: coloured, text: "" };
    await render();
    expect(resolveBodyHtml(value)).toBe(coloured);

    await clickMode("text");
    const seeded = lastChange();
    expect(seeded.mode).toBe("text");
    expect(seeded.text).toBe("important");
    // The html is kept, so switching back without editing restores the colours.
    expect(seeded.html).toBe(coloured);

    value = seeded;
    await render();
    await clickMode("html");
    expect(lastChange()).toMatchObject({ mode: "html", html: coloured });
  });

  it("converts an EDITED plain text into html, escaping it and keeping tokens", async () => {
    value = { mode: "text", html: "<p>old</p>", text: "Line <one>\nLine two {{case.id}}" };
    await render();
    await clickMode("html");

    expect(lastChange()).toMatchObject({
      mode: "html",
      html: "<p>Line &lt;one&gt;</p><p>Line two {{case.id}}</p>"
    });
  });

  it("does not convert when the mode is already the one clicked", async () => {
    await render();
    await clickMode("html");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("inserts a placeholder at the caret in plain mode", async () => {
    value = { mode: "text", html: "", text: "Hello , regards" };
    await render();

    const textarea = container.querySelector<HTMLTextAreaElement>("textarea#body");
    expect(textarea).not.toBeNull();
    textarea!.setSelectionRange(6, 6);

    const insert = container.querySelector<HTMLButtonElement>('[data-testid="placeholder-panel"]');
    if (!insert) {
      throw new Error("the plain-mode placeholder control is missing");
    }
    await act(async () => {
      insert.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(lastChange().text).toBe("Hello {{case.id}}, regards");
  });

  it("offers the placeholder control inside the rich editor's toolbar in html mode", async () => {
    await render();
    expect(container.querySelector('[data-testid="mock-toolbar-actions"] [data-testid="placeholder-panel"]')).not.toBeNull();
  });

  it("shows the empty-body message and marks the plain field invalid", async () => {
    value = { mode: "text", html: "", text: "" };
    await render();

    const textarea = container.querySelector<HTMLTextAreaElement>("textarea#body");
    expect(textarea?.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "message_history.send.field.required"
    );
  });

  it("says that formatting is lost when switching to plain text", async () => {
    await render();
    expect(container.textContent).toContain("message_history.send.body.mode.switch_hint");
  });
});
