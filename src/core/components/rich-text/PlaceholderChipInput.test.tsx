// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import PlaceholderChipInput from "./PlaceholderChipInput";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("PlaceholderChipInput", () => {
  it("draws a token as a badge carrying its label, and keeps the token in the DOM text", () => {
    act(() => {
      root.render(
        <PlaceholderChipInput
          value="Case {{case.id}} needs attention"
          onChange={() => {}}
          labels={{ "case.id": "Case number" }}
          removeLabel={label => `Remove ${label}`}
          ariaLabel="Subject"
        />
      );
    });

    const badge = container.querySelector(".rc-token");
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute("data-label")).toBe("Case number");
    // The token stays in the document: that is what keeps the wire value intact.
    expect(container.textContent).toContain("{{case.id}}");
  });

  it("never renders the raw token as visible label text", () => {
    act(() => {
      root.render(
        <PlaceholderChipInput
          value="{{case.id}}"
          onChange={() => {}}
          labels={{ "case.id": "Case number" }}
          removeLabel={label => label}
          ariaLabel="Subject"
        />
      );
    });
    const badge = container.querySelector(".rc-token");
    expect(badge?.getAttribute("data-label")).toBe("Case number");
  });
});
