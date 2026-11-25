// The target selector: exactly one of PIC / CASE ASSIGNMENT per case sub-type.
//
// Three things are silent when wrong and are pinned here:
//   1. two options, one selection - not a pair of toggles (a set of aria-pressed
//      buttons announces "two independent switches", which is the model this control
//      exists to replace);
//   2. the empty state is expressible - a sub-type nobody configured must render with
//      nothing checked, not with PIC pre-selected;
//   3. it reports the chosen target through onChange and nothing else.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssignmentModeTarget } from "@/core/types/organization";
import { AssignmentTargetControl } from "./AssignmentTargetControl";

vi.mock("@/core/hooks/useTranslation", () => ({
  // Returning the key makes every label assertable without a catalog.
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABEL_PIC = "settings.assignment.mode_table.column_pic";
const LABEL_ASSIGNMENT = "settings.assignment.mode_table.column_assignment";
const ARIA_LABEL = "101-Alarm - target";

let container: HTMLDivElement;
let root: Root;
let changed: AssignmentModeTarget[] = [];

async function mount(value: AssignmentModeTarget | null) {
  changed = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AssignmentTargetControl
        value={value}
        onChange={(target) => changed.push(target)}
        ariaLabel={ARIA_LABEL}
      />
    );
  });
}

const group = () => container.querySelector<HTMLElement>('[role="radiogroup"]');

const radioByLabel = (labelKey: string): HTMLButtonElement | null => {
  const radios = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[role="radio"]')
  );
  return radios.find((radio) => (radio.textContent ?? "").trim() === labelKey) ?? null;
};

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("AssignmentTargetControl", () => {
  it("offers exactly two targets and checks the selected one", async () => {
    await mount("pic");

    expect(group()?.getAttribute("aria-label")).toBe(ARIA_LABEL);
    expect(container.querySelectorAll('[role="radio"]').length).toBe(2);
    expect(radioByLabel(LABEL_PIC)?.getAttribute("aria-checked")).toBe("true");
    expect(radioByLabel(LABEL_ASSIGNMENT)?.getAttribute("aria-checked")).toBe("false");
  });

  it("renders nothing selected when the sub-type has no target yet", async () => {
    await mount(null);

    expect(radioByLabel(LABEL_PIC)?.getAttribute("aria-checked")).toBe("false");
    expect(radioByLabel(LABEL_ASSIGNMENT)?.getAttribute("aria-checked")).toBe("false");
  });

  it("reports the chosen target", async () => {
    await mount("pic");

    await act(async () => {
      radioByLabel(LABEL_ASSIGNMENT)?.click();
    });

    expect(changed).toEqual(["assignment"]);
  });

  it("moves the selection with the arrow keys", async () => {
    await mount("pic");

    await act(async () => {
      group()?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });

    expect(changed).toEqual(["assignment"]);
  });

  it("is a single tab stop - only the selected option is in the tab order", async () => {
    await mount("assignment");

    expect(radioByLabel(LABEL_ASSIGNMENT)?.tabIndex).toBe(0);
    expect(radioByLabel(LABEL_PIC)?.tabIndex).toBe(-1);
  });
});
