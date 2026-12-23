// Option D UI pieces: the toggle button + confirmation, the paused-interval
// breakdown popover, and how the case stepper mounts them on the current step.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaPauseInterval } from "./slaPauseAccounting";
import type { ProgressSteps } from "./sopStepTranForm";

vi.mock("@/core/hooks/useTranslation", () => ({
    useTranslation: () => ({
        t: (key: string, params?: Record<string, string | number>) =>
            params ? `${key}(${Object.values(params).join("|")})` : key,
        language: "en"
    })
}));

import { SlaPauseBreakdown } from "./SlaPauseBreakdown";
import { SlaPauseToggleButton } from "./SlaPauseToggleButton";
import { SlaPauseCurrentStepControl, SlaPauseDeductedLabel } from "./SlaPauseStepParts";
import ProgressStepPreview from "./activityTimeline/caseActivityTimeline";
import ProgressStepPreviewUnit from "./activityTimeline/officerActivityTimeline";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const mount = async (ui: React.ReactNode) => {
    await act(async () => {
        root.render(ui);
    });
};

const click = async (element: Element) => {
    await act(async () => {
        (element as HTMLElement).click();
    });
};

const buttons = (): HTMLButtonElement[] => [...container.querySelectorAll("button")];

beforeEach(() => {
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

const MIN = 60_000;
const intervals = (): SlaPauseInterval[] => [
    { startMs: 1_797_915_847_000, endMs: 1_797_915_967_000, owner: "apiwat.jane", source: "pause-event" },
    { startMs: 1_797_916_000_000, endMs: null, owner: "apiwat.rod", source: "some-new-source" }
];

describe("SlaPauseToggleButton", () => {
    it("running: shows Pause SLA and confirms before reporting 'pause'", async () => {
        const onConfirm = vi.fn();
        await mount(<SlaPauseToggleButton paused={false} pending={false} targetLabel="D1" onConfirm={onConfirm} />);

        expect(buttons()).toHaveLength(1);
        expect(container.textContent).toBe("case.sla.action.pause");
        expect(onConfirm).not.toHaveBeenCalled();

        await click(buttons()[0]);
        const dialog = document.querySelector(".modal");
        expect(dialog).not.toBeNull();
        // Outside a Radix dialog the modal is PORTALED to body inside its own
        // high stacking context (above the SuperTopbar z-9999 and above the
        // stepper overlay stacks' z-20, whose Overdue badge used to cover it).
        expect(container.querySelector(".modal")).toBeNull();
        const portalRoot = dialog?.parentElement;
        expect(portalRoot?.parentElement).toBe(document.body);
        expect(portalRoot?.className).toContain("z-[200000]");
        expect(document.body.textContent).toContain("case.sla.confirm.pause_title(D1)");
        expect(document.body.textContent).toContain("case.sla.confirm.pause_detail(D1)");
        // Regression (2026-12-23): a translated ancestor is the containing block for
        // `position: fixed`, which shrank this dialog to the overlay stack's tiny box.
        expect(dialog?.closest('[class*="translate"]')).toBeNull();
        expect(dialog?.closest('[class*="transform"]')).toBeNull();

        // the dialog's confirm button is rendered after the trigger button
        const confirm = Array.from(dialog?.querySelectorAll("button") ?? [])
            .filter((button) => button.textContent === "case.sla.action.pause")
            .pop();
        expect(confirm).toBeTruthy();
        await click(confirm!);
        expect(onConfirm).toHaveBeenCalledWith("pause");
        expect(document.querySelector(".modal")).toBeNull();
    });

    it("paused: shows Resume SLA and confirms 'resume'", async () => {
        const onConfirm = vi.fn();
        await mount(<SlaPauseToggleButton paused pending={false} targetLabel="UNIT-001" onConfirm={onConfirm} />);

        expect(container.textContent).toBe("case.sla.action.resume");
        await click(buttons()[0]);
        const dialog = document.querySelector(".modal");
        expect(dialog).not.toBeNull();
        expect(dialog?.textContent).toContain("case.sla.confirm.resume_title(UNIT-001)");
        const confirm = Array.from(dialog?.querySelectorAll("button") ?? [])
            .filter((button) => button.textContent === "case.sla.action.resume")
            .pop();
        expect(confirm).toBeTruthy();
        await click(confirm!);

        expect(onConfirm).toHaveBeenCalledWith("resume");
    });

    it("inside a Radix-style role=dialog the dialog stays INLINE (no portal)", async () => {
        const onConfirm = vi.fn();
        await mount(
            <div role="dialog">
                <SlaPauseToggleButton paused={false} pending={false} targetLabel="D1" onConfirm={onConfirm} />
            </div>
        );

        await click(buttons()[0]);
        const dialog = container.querySelector(".modal");
        expect(dialog).not.toBeNull();
        // Inline keeps the confirm dialog inside the Radix dialog's aria tree and
        // focus trap (portaling out would land it under aria-hidden/pointer lock).
        expect(container.contains(dialog)).toBe(true);
        expect(dialog?.closest('[role="dialog"]')).not.toBeNull();
        expect(dialog?.closest('[class*="z-[200000]"]')).toBeNull();
        expect(dialog?.closest('[class*="translate"]')).toBeNull();
    });

    it("pending disables the button and shows the pending label", async () => {
        const onConfirm = vi.fn();
        await mount(<SlaPauseToggleButton paused={false} pending targetLabel="D1" onConfirm={onConfirm} />);

        expect(container.textContent).toContain("case.sla.pending");
        expect(buttons()[0].disabled).toBe(true);
        await click(buttons()[0]);
        expect(document.body.textContent).not.toContain("case.sla.confirm.pause_title");
    });
});

describe("SlaPauseBreakdown", () => {
    it("renders nothing when there are no intervals", async () => {
        await mount(<SlaPauseBreakdown label="Paused 2m" intervals={[]} />);
        expect(container.innerHTML).toBe("");
    });

    it("matches the Button height classes when given a button size (xxs), compact by default", async () => {
        await mount(<SlaPauseBreakdown size="xxs" label="Paused 2m" intervals={intervals()} />);
        const sized = buttons()[0].className;
        // Same padding + font size as `<Button size="xxs">` (28px tall); ring, not
        // border, so the box height equals the adjacent buttons on that row.
        expect(sized).toContain("px-3 py-1.5 text-xs");
        expect(sized).not.toContain("border");

        await mount(<SlaPauseBreakdown label="Paused 2m" intervals={intervals()} />);
        expect(buttons()[0].className).toContain("text-[10.5px]");
    });

    it("lists the intervals only after a click, with an open interval labelled, and closes on Escape / outside click", async () => {
        await mount(<SlaPauseBreakdown label="Paused 2m" intervals={intervals()} />);

        const trigger = buttons()[0];
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(container.textContent).not.toContain("case.sla.breakdown.title");

        await click(trigger);
        expect(trigger.getAttribute("aria-expanded")).toBe("true");
        const text = container.textContent ?? "";
        expect(text).toContain("case.sla.breakdown.title");
        expect(text).toContain("apiwat.jane");
        expect(text).toContain("case.sla.source.pause_event");
        // unknown source renders raw, never blank
        expect(text).toContain("some-new-source");
        // the open interval says it has not resumed yet
        expect(text).toContain("case.sla.breakdown.open_end");
        // closed interval shows its duration (2 minutes)
        expect(text).toContain("2m");

        await act(async () => {
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        });
        expect(container.textContent).not.toContain("case.sla.breakdown.title");

        await click(trigger);
        expect(container.textContent).toContain("case.sla.breakdown.title");
        await act(async () => {
            document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        });
        expect(container.textContent).not.toContain("case.sla.breakdown.title");
    });
});

describe("SlaPauseStepParts", () => {
    const stepWithPause = (pausedMs: number, extra: Partial<ProgressSteps> = {}): ProgressSteps => ({
        id: "1",
        title: "รับทราบ",
        completed: true,
        pause: {
            own: {
                pausedMs,
                closedMs: pausedMs,
                openStartedAtMs: null,
                intervals: pausedMs > 0
                    ? [{ startMs: 1_797_915_847_000, endMs: 1_797_915_847_000 + pausedMs, owner: "u", source: "pause-event" }]
                    : []
            },
            elapsed: { pausedMs: 0, closedMs: 0, openStartedAtMs: null, intervals: [] },
            effectiveDurationSeconds: 10
        },
        ...extra
    });

    it("SlaPauseDeductedLabel shows the paused label above 1s and hides sub-second noise", async () => {
        await mount(<SlaPauseDeductedLabel step={stepWithPause(2 * MIN)} />);
        expect(container.textContent).toContain("case.sla.paused_duration(2m)");
        expect(buttons()).toHaveLength(1); // it is the breakdown trigger

        await mount(<SlaPauseDeductedLabel step={stepWithPause(500)} />);
        expect(container.innerHTML).toBe("");
    });

    it("SlaPauseCurrentStepControl: paused shows the badge, owner+time and Resume when allowed", async () => {
        const onToggle = vi.fn();
        await mount(
            <SlaPauseCurrentStepControl
                size="xs"
                align="start"
                controls={{
                    canManage: true,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.jane",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "D1",
                    onToggle
                }}
            />
        );

        const text = container.textContent ?? "";
        expect(text).toContain("case.sla.status.paused");
        expect(text).toContain("case.sla.paused_since(apiwat.jane|");
        expect(buttons()[0].textContent).toBe("case.sla.action.resume");
    });

    it("SlaPauseCurrentStepControl: showPausedBadge=false hides the duplicate badge but keeps owner line + button", async () => {
        await mount(
            <SlaPauseCurrentStepControl
                showPausedBadge={false}
                controls={{
                    canManage: true,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.jane",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "D1",
                    onToggle: vi.fn()
                }}
            />
        );

        const text = container.textContent ?? "";
        expect(text).not.toContain("case.sla.status.paused");
        expect(text).toContain("case.sla.paused_since(apiwat.jane|");
        expect(buttons()[0].textContent).toBe("case.sla.action.resume");
    });

    it("SlaPauseCurrentStepControl: no permission → badge only, no button; absent controls → nothing", async () => {
        await mount(
            <SlaPauseCurrentStepControl
                controls={{
                    canManage: false,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.jane",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "D1",
                    onToggle: vi.fn()
                }}
            />
        );
        expect(container.textContent).toContain("case.sla.status.paused");
        expect(buttons()).toHaveLength(0);

        await mount(<SlaPauseCurrentStepControl controls={undefined} />);
        expect(container.innerHTML).toBe("");
    });
});

describe("case SOP stepper (Option D)", () => {
    const steps = (): ProgressSteps[] => [
        {
            id: "1",
            title: "รับเรื่อง",
            completed: true,
            timeline: { completedAt: "2026-12-22T07:00:00.000Z" },
            pause: {
                own: {
                    pausedMs: 2 * MIN,
                    closedMs: 2 * MIN,
                    openStartedAtMs: null,
                    intervals: [{ startMs: 1_797_915_847_000, endMs: 1_797_915_847_000 + 2 * MIN, owner: "u", source: "pause-event" }]
                },
                elapsed: { pausedMs: 0, closedMs: 0, openStartedAtMs: null, intervals: [] },
                effectiveDurationSeconds: 10
            }
        },
        { id: "2", title: "รับทราบ", completed: false, current: true, sla: 10, timeline: { completedAt: "2026-12-22T07:10:00.000Z" } },
        { id: "3", title: "ปิดงาน", completed: false, nextStage: true, sla: 5 }
    ];

    it("mounts the paused badge + Resume on the current step only, and the deducted label on a paused step", async () => {
        const onToggle = vi.fn();
        await mount(
            <ProgressStepPreview
                progressSteps={steps()}
                slaControls={{
                    canManage: true,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.jane",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "D1",
                    onToggle
                }}
            />
        );

        const text = container.textContent ?? "";
        expect(text).toContain("case.sla.status.paused");
        expect(text).toContain("case.sla.paused_duration(2m)");
        // only the current step carries the toggle button
        const toggles = buttons().filter((b) => b.textContent === "case.sla.action.resume");
        expect(toggles.length).toBeGreaterThan(0);
        // no pause button on a completed step; the breakdown button is the only other one
        expect(buttons().filter((b) => b.textContent === "case.sla.action.pause")).toHaveLength(0);
    });

    it("without slaControls the steppers render no pause/resume button (read-only SOP)", async () => {
        await mount(<ProgressStepPreview progressSteps={steps()} />);
        expect(container.textContent).not.toContain("case.sla.action.pause");
        expect(container.textContent).not.toContain("case.sla.status.paused");
        // the completed step's paused label is still shown (history display stays)
        expect(container.textContent).toContain("case.sla.paused_duration(2m)");
    });

    it("when the current step shows its own Paused chip, the plain 'SLA paused' badge is not repeated", async () => {
        const currentWithPause: ProgressSteps[] = [
            { id: "1", title: "รับเรื่อง", completed: true, timeline: { completedAt: "2026-12-22T07:00:00.000Z" } },
            {
                id: "2",
                title: "รับทราบ",
                completed: false,
                current: true,
                sla: 10,
                timeline: { completedAt: "2026-12-22T07:10:00.000Z" },
                pause: {
                    own: {
                        pausedMs: 2 * MIN,
                        closedMs: 2 * MIN,
                        openStartedAtMs: null,
                        intervals: [{ startMs: 1_797_915_847_000, endMs: 1_797_915_847_000 + 2 * MIN, owner: "u", source: "pause-event" }]
                    },
                    elapsed: { pausedMs: 0, closedMs: 0, openStartedAtMs: null, intervals: [] },
                    effectiveDurationSeconds: 10
                }
            },
            { id: "3", title: "ปิดงาน", completed: false, nextStage: true, sla: 5 }
        ];
        await mount(
            <ProgressStepPreview
                progressSteps={currentWithPause}
                slaControls={{
                    canManage: true,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.jane",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "D1",
                    onToggle: vi.fn()
                }}
            />
        );

        const text = container.textContent ?? "";
        expect(text).toContain("case.sla.paused_duration(2m)");
        expect(text).not.toContain("case.sla.status.paused");
        expect(text).toContain("case.sla.action.resume");

        // Regression: the confirmation dialog opened from the on-line button must
        // have no translated/transformed ancestor (position: fixed would be trapped
        // inside the overlay stack and render as a tiny illegible box).
        const trigger = Array.from(container.querySelectorAll("button"))
            .find((button) => button.textContent === "case.sla.action.resume");
        expect(trigger).toBeTruthy();
        await click(trigger!);
        const dialog = document.querySelector(".modal");
        expect(dialog).not.toBeNull();
        // Portaled to body in a z-[200000] stacking context (above SuperTopbar and
        // the neighbouring step's Overdue badge), with no translate ancestor.
        expect(container.querySelector(".modal")).toBeNull();
        expect(dialog?.parentElement?.className).toContain("z-[200000]");
        expect(dialog?.closest('[class*="translate"]')).toBeNull();
        expect(dialog?.closest('[class*="transform"]')).toBeNull();
        expect(document.body.textContent).toContain("case.sla.confirm.resume_title(D1)");
    });
});

describe("unit SOP stepper (Option D, overlay on the line)", () => {
    it("renders the paused chip + Resume as overlays and hides the duplicate badge", async () => {
        const unitSteps: ProgressSteps[] = [
            { id: "1", title: "รับแจ้ง", completed: true, timeline: { completedAt: "2026-12-22T07:00:00.000Z" } },
            {
                id: "2",
                title: "ตอบรับ",
                completed: false,
                current: true,
                sla: 10,
                timeline: { completedAt: "2026-12-22T07:10:00.000Z" },
                pause: {
                    own: {
                        pausedMs: 2 * MIN,
                        closedMs: 2 * MIN,
                        openStartedAtMs: null,
                        intervals: [{ startMs: 1_797_915_847_000, endMs: 1_797_915_847_000 + 2 * MIN, owner: "u", source: "pause-event" }]
                    },
                    elapsed: { pausedMs: 0, closedMs: 0, openStartedAtMs: null, intervals: [] },
                    effectiveDurationSeconds: 10
                }
            },
            { id: "3", title: "ถึงที่เกิดเหตุ", completed: false, nextStage: true, sla: 5 }
        ];
        await mount(
            <ProgressStepPreviewUnit
                progressSteps={unitSteps}
                sliceIndex={false}
                slaControls={{
                    canManage: true,
                    pending: false,
                    paused: true,
                    pausedOwner: "apiwat.rod",
                    pausedSinceMs: 1_797_915_847_000,
                    targetLabel: "UNIT-001",
                    onToggle: vi.fn()
                }}
            />
        );

        const text = container.textContent ?? "";
        expect(text).toContain("case.sla.paused_duration(2m)");
        expect(text).not.toContain("case.sla.status.paused");
        expect(text).toContain("case.sla.action.resume");

        // Regression: no translated ancestor traps the dialog's position: fixed.
        const trigger = Array.from(container.querySelectorAll("button"))
            .find((button) => button.textContent === "case.sla.action.resume");
        expect(trigger).toBeTruthy();
        await click(trigger!);
        const dialog = document.querySelector(".modal");
        expect(dialog).not.toBeNull();
        expect(container.querySelector(".modal")).toBeNull();
        expect(dialog?.parentElement?.className).toContain("z-[200000]");
        expect(dialog?.closest('[class*="translate"]')).toBeNull();
        expect(dialog?.closest('[class*="transform"]')).toBeNull();
        expect(document.body.textContent).toContain("case.sla.confirm.resume_title(UNIT-001)");
    });
});
