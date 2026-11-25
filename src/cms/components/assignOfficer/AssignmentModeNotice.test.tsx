// The one-line explanation of an org's assignment-mode choice, shown where work is
// actually handed out (Plan 2, decisions A2/A5).
//
// It deliberately owns no hook and no state: it renders what it is given, or nothing.
// The behaviour that matters is the SILENCE - an unconfigured sub-type, or an unknown
// one, must produce no line at all, because a notice saying "not set" on every case of
// a tenant that never configured anything is noise (decision A3), and it would read as
// a warning about the case rather than a statement about the org.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssignmentModeChoice } from "@/core/types/organization";
import { AssignmentModeNotice } from "./AssignmentModeNotice";

vi.mock("@/core/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PREFIX = "case.assign_officer_modal.assignment_mode";

let container: HTMLDivElement;
let root: Root;

async function mount(choice: AssignmentModeChoice | null, appliedBySystem?: boolean) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AssignmentModeNotice choice={choice} appliedBySystem={appliedBySystem} />
    );
  });
}

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("AssignmentModeNotice", () => {
  it("renders nothing when the sub-type is not configured", async () => {
    await mount(null);

    expect(container.innerHTML).toBe("");
  });

  it("names the PIC step and its status", async () => {
    await mount({ target: "pic", mode: "auto" });

    expect(container.textContent).toContain(`${PREFIX}.pic_auto`);
    expect(container.textContent).not.toContain(`${PREFIX}.assignment_auto`);
  });

  it("names a manual PIC step", async () => {
    await mount({ target: "pic", mode: "manual" });

    expect(container.textContent).toContain(`${PREFIX}.pic_manual`);
  });

  it("warns that assigning by hand overrides an automatic case assignment", async () => {
    await mount({ target: "assignment", mode: "auto" });

    expect(container.textContent).toContain(`${PREFIX}.assignment_auto`);
    expect(container.textContent).toContain(`${PREFIX}.assignment_auto_override`);
  });

  it("does not warn when the case assignment is manual", async () => {
    await mount({ target: "assignment", mode: "manual" });

    expect(container.textContent).toContain(`${PREFIX}.assignment_manual`);
    expect(container.textContent).not.toContain(`${PREFIX}.assignment_auto_override`);
  });

  it("says when the case was actually assigned by the system", async () => {
    await mount({ target: "assignment", mode: "auto" }, true);

    expect(container.textContent).toContain(`${PREFIX}.applied_by_system`);
  });

  it("is announced as a status, not as an alert", async () => {
    await mount({ target: "pic", mode: "manual" });

    // role="status" is polite: this is context for the picker, not something that
    // interrupts. An alert here would fire on every case the modal opens.
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
