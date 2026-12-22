// src/core/components/rich-text/RichTextPreview.test.tsx
//
// The preview renders the stored body as real elements, substitutes data fields, and
// is safe: it never injects the markup, drops anything executable, and keeps links
// as text so a click cannot leave an unsaved form.
//
// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import RichTextPreview from "./RichTextPreview";
import { readRichTextSpanStyle } from "@/core/utils/richTextColors";
import { createPreviewTokenResolver } from "@/core/utils/messageTemplatePreview";

const labels = { country: "ประเทศ", id: "เลขที่เคส" };
const resolveToken = createPreviewTokenResolver(labels, { country: "Thailand", id: "CC-2026-0001" });

// React 19 only writes into a jsdom container inside `act` when this is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const render = (html: string) => {
  act(() => {
    root.render(<RichTextPreview html={html} resolveToken={resolveToken} ariaLabel="Preview" />);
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

describe("RichTextPreview", () => {
  it("renders the body as elements, not as injected HTML text", () => {
    render("<p>Dear <strong>{{id}}</strong>, case {{country}} is late.</p>");

    expect(container.querySelector("p")).not.toBeNull();
    expect(container.querySelector("strong")?.textContent).toBe("CC-2026-0001");
    expect(container.textContent).toBe("Dear CC-2026-0001, case Thailand is late.");
  });

  it("keeps structure an admin can see: headings, lists, blockquote, breaks", () => {
    render(
      "<h2>Title</h2><ul><li>one</li><li>two</li></ul><blockquote><p>quoted</p></blockquote><p>a<br>b</p>"
    );

    expect(container.querySelector("h2")?.textContent).toBe("Title");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelector("blockquote")).not.toBeNull();
    expect(container.querySelectorAll("br")).toHaveLength(1);
  });

  it("substitutes a field it does not know with its label, never the token", () => {
    render("<p>Case {{id}} / {{mystery}}</p>");

    expect(container.textContent).toBe("Case CC-2026-0001 / [mystery]");
    expect(container.textContent).not.toContain("{{");
  });

  it("makes a link readable but not clickable, with the address on hover", () => {
    render('<p><a href="https://example.com/case/{{id}}">Open the case</a></p>');

    const link = container.querySelector("a");
    expect(link).toBeNull();
    const styled = container.querySelector("span[title]");
    expect(styled?.textContent).toBe("Open the case");
    expect(styled?.getAttribute("title")).toBe("https://example.com/case/CC-2026-0001");
  });

  it("drops anything executable instead of rendering it", () => {
    render(
      '<p>safe</p><script>alert(1)</script><iframe src="https://evil.test"></iframe><style>body{color:red}</style>'
    );

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("style")).toBeNull();
    expect(container.textContent).toBe("safe");
  });

  it("keeps the words of an unsupported wrapper but drops the tag itself", () => {
    render("<div><section>still here</section></div>");

    // `role="region"` is the preview's own frame; nothing from the body may add
    // another div or section inside it.
    const frame = container.querySelector('[role="region"]');
    expect(frame?.querySelector("div")).toBeNull();
    expect(frame?.querySelector("section")).toBeNull();
    expect(frame?.textContent).toBe("still here");
  });

  it("renders palette text colour and background highlight on a span", () => {
    render('<p><span style="color: #b91c1c; background-color: #fef08a">important</span></p>');

    const span = container.querySelector("span");
    expect(span?.textContent).toBe("important");
    expect(readRichTextSpanStyle(span?.getAttribute("style"))).toEqual({
      color: "#b91c1c",
      backgroundColor: "#fef08a",
      hasUnsupportedDeclaration: false
    });
  });

  it("substitutes a field inside a coloured span", () => {
    render('<p><span style="color: #1d4ed8">{{id}}</span></p>');

    const span = container.querySelector("span");
    expect(span?.textContent).toBe("CC-2026-0001");
    expect(readRichTextSpanStyle(span?.getAttribute("style")).color).toBe("#1d4ed8");
  });

  it("drops style declarations outside the palette from a span", () => {
    render(
      '<p><span style="color: #1d4ed8; font-size: 40px; background-image: url(https://evil.test/x)">blue</span></p>'
    );

    const span = container.querySelector("span");
    expect(span?.textContent).toBe("blue");
    expect(readRichTextSpanStyle(span?.getAttribute("style"))).toEqual({
      color: "#1d4ed8",
      backgroundColor: null,
      hasUnsupportedDeclaration: false
    });
    expect((span as HTMLElement | null)?.style.fontSize).toBe("");
  });

  it("renders the preview on a white paper surface in any theme", () => {
    render("<p>paper</p>");

    const frame = container.querySelector('[role="region"]');
    expect(frame?.className).toContain("bg-white");
    expect(frame?.className).toContain("text-gray-900");
    expect(frame?.className).not.toContain("dark:");
  });

  it("ignores attributes the editor does not own", () => {
    render('<p class="MsoNormal" style="color:red" data-x="1">text</p>');

    const paragraph = container.querySelector("p");
    expect(paragraph?.getAttribute("style")).toBeNull();
    expect(paragraph?.getAttribute("data-x")).toBeNull();
  });

  it("shows nothing for an empty body", () => {
    render("");
    expect(container.textContent).toBe("");
  });
});
