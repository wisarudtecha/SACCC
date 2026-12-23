// Pause-aware SOP mapping.
//
// Backend rules (2026-12-23): Pause/Resume Case set the case flag + all units; Pause/Resume
// Unit ALSO set the CASE flag + only the acting unit; background actions follow the same
// table. Real `pauseResume` rows carry NO `unitId` — `SOPCase.pauseResume` is the case flag
// history (every action appears) and `SOPUnit.pauseResume` is backend-scoped to that unit
// (case-wide rows + its own rows). So the mapping applies the WHOLE list of whichever payload
// it is given, with no unit-id filtering.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CaseSop, SlaPauseResumeEvent } from "@/cms/types/dispatch";
import type { SlaPauseWindowSummary } from "./slaPauseAccounting";
import {
    getTimeDifference,
    isSlaViolated,
    mapSopToOrderedProgress,
    type ProgressSteps
} from "./sopStepTranForm";

vi.mock("@/core/hooks/useTranslation", () => ({
    useTranslation: () => ({ t: (key: string) => key, language: "en" })
}));

/** The mapping reads the status catalog from localStorage; an empty catalog falls back to node labels. */
beforeAll(() => {
    (globalThis as { localStorage?: unknown }).localStorage = {
        getItem: () => "[]",
        setItem: () => undefined,
        removeItem: () => undefined,
        clear: () => undefined
    };
});

const T0 = Date.parse("2026-12-22T07:00:00.000Z");
const S = 1000;
const T1 = T0 + 600 * S;      // S003 entered 10 min after S001
const T2 = T1 + 300 * S;      // S004 entered 5 min after S003
const NOW = T2 + 200 * S;     // "now" for the deterministic mapping run

const iso = (ms: number) => new Date(ms).toISOString();

const node = (nodeId: string, type: string, action: string, label: string, sla = "10") => ({
    nodeId,
    type,
    section: "nodes",
    data: { data: { label, description: "", config: { action, sla } } },
    position: { x: 0, y: 0 }
});

const links = (ids: string[]) => ({
    section: "connections",
    data: ids.slice(0, -1).map((source, i) => ({ source, target: ids[i + 1], label: "" }))
});

function makeSop(overrides: {
    pauseResume?: SlaPauseResumeEvent[] | null;
    slaTimelines?: Array<{ statusId: string; createdAt: string; duration: number; userOwner: string }>;
    currentStage?: { nodeId: string };
} = {}): CaseSop {
    const ids = ["n-start", "n-1", "n-2", "n-3", "n-4"];
    return {
        caseId: "D261222-00007",
        sop: [
            node("n-start", "start", "", "Start"),
            node("n-1", "process", "S001", "รับเรื่อง", "10"),
            node("n-2", "process", "S003", "รับทราบ", "15"),
            node("n-3", "process", "S004", "ดำเนินการ", "20"),
            node("n-4", "process", "S007", "ปิดงาน", "5"),
            links(ids)
        ],
        currentStage: overrides.currentStage ?? { nodeId: "n-3" },
        slaTimelines: overrides.slaTimelines ?? [
            { statusId: "S001", createdAt: iso(T0), duration: 60, userOwner: "a" },
            { statusId: "S003", createdAt: iso(T1), duration: 300, userOwner: "b" },
            { statusId: "S004", createdAt: iso(T2), duration: 200, userOwner: "c" }
        ],
        pauseResume: overrides.pauseResume ?? undefined
    } as unknown as CaseSop;
}

/** Real row shapes on staging: no `unitId`; a unit action row has `unitStatus != null`. */
const ev = (
    timestampSec: number,
    type: string,
    extra: Partial<SlaPauseResumeEvent> = {}
): SlaPauseResumeEvent => ({
    type,
    owner: "watee.tha",
    source: type === "pause" ? "pause-event" : "resume-event",
    timestamp: timestampSec,
    caseStatus: "S003",
    unitStatus: null,
    ...extra
});

const stepById = (steps: ReturnType<typeof mapSopToOrderedProgress>, id: string) => {
    const step = steps.find((item) => item.id === id);
    if (!step) {
        throw new Error(`step ${id} missing`);
    }
    return step;
};

describe("mapSopToOrderedProgress pause accounting", () => {
    it("without a pauseResume field every step has zero pause and the server duration unchanged", () => {
        const steps = mapSopToOrderedProgress(makeSop(), "en", { nowMs: NOW });

        expect(steps.map((s) => s.id)).toEqual(["1", "2", "3", "4"]);
        expect(stepById(steps, "1").pause?.own.pausedMs).toBe(0);
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(0);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(200);
        expect(stepById(steps, "4").pause?.effectiveDurationSeconds).toBeUndefined();
        expect(stepById(steps, "4").pause?.own.pausedMs).toBe(0);
    });

    it("SOPCase list: a unit-action row (unitStatus set, no unitId) still moves the case's paused state and time", () => {
        // Backend B/D: Pause/Resume Unit also sets the CASE flag. One row, no unitId.
        const base = Math.floor(T1 / 1000);
        const sop = makeSop({
            pauseResume: [
                ev(base + 100, "pause", { unitStatus: "S003", source: "pause-event" }),
                ev(base + 160, "resume", { unitStatus: "S003", source: "resume-event" })
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        // pause T1+100 → T1+160 (60s) lies in step 2's own window [T1, T2]
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(60 * S);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(240);
        // case state is driven by the same list: the newest row wins
        expect(steps.length).toBe(4);
    });

    it("SOPUnit list: all provided rows apply (case-wide rows + the unit's own), no unitId filter", () => {
        const base = Math.floor(T1 / 1000);
        // A case-wide Pause Case row (unitStatus null) + the unit's own Resume Unit row
        const sop = makeSop({
            pauseResume: [
                ev(base + 50, "pause", { unitStatus: null, source: "pause-event" }),
                ev(base + 300, "resume", { unitStatus: "S003", source: "resume-event" })
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(250 * S);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(50);
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(250 * S);
    });

    it("a pause spanning a step boundary is SPLIT between the two steps", () => {
        const sec_at = (ms: number) => Math.floor(ms / 1000);
        const sop = makeSop({
            pauseResume: [
                ev(sec_at(T2 - 100 * S), "pause"),
                ev(sec_at(T2 + 100 * S), "resume")
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(100 * S);
        expect(stepById(steps, "3").pause?.own.pausedMs).toBe(100 * S);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(200);
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(100);
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(100 * S);
        expect(stepById(steps, "1").pause?.own.pausedMs).toBe(0);
    });

    it("an open pause is clipped at now for the current step and marked open", () => {
        const sop = makeSop({
            pauseResume: [ev(Math.floor((T2 + 50 * S) / 1000), "pause")]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "3").pause?.own.pausedMs).toBe(150 * S);
        expect(stepById(steps, "3").pause?.own.openStartedAtMs).toBe(T2 + 50 * S);
        expect(stepById(steps, "3").pause?.own.intervals[0].endMs).toBeNull();
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(50);
    });

    it("the effective duration never goes below zero when the pause is longer than the server duration", () => {
        const sop = makeSop({
            pauseResume: [ev(Math.floor((T1 + 1 * S) / 1000), "pause"), ev(Math.floor((T1 + 250 * S) / 1000), "resume")],
            slaTimelines: [
                { statusId: "S001", createdAt: iso(T0), duration: 60, userOwner: "a" },
                { statusId: "S003", createdAt: iso(T1), duration: 30, userOwner: "b" },
                { statusId: "S004", createdAt: iso(T2), duration: 200, userOwner: "c" }
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(0);
    });

    it("no pauseResume / null pauseResume does not throw", () => {
        expect(mapSopToOrderedProgress(makeSop({ pauseResume: null }), "en", { nowMs: NOW })).toHaveLength(4);
    });
});

const windowSummary = (pausedMs: number): SlaPauseWindowSummary => ({
    pausedMs,
    closedMs: pausedMs,
    openStartedAtMs: null,
    intervals: []
});

const step = (overrides: Partial<ProgressSteps> = {}): ProgressSteps => ({
    id: "x",
    title: "step",
    completed: false,
    sla: 10,
    ...overrides
});

describe("pause-aware SLA helpers", () => {
    it("isSlaViolated uses the DEDUCTED duration when present (raw-over SLA, under after pause)", () => {
        const rawOver = step({ sla: 10, timeline: { duration: 700 } });
        const deducted = step({
            sla: 10,
            timeline: { duration: 700 },
            pause: { own: windowSummary(120), elapsed: windowSummary(0), effectiveDurationSeconds: 580 }
        });

        expect(isSlaViolated(rawOver)).toBe(true);
        expect(isSlaViolated(deducted)).toBe(false);
        expect(isSlaViolated(step({ sla: 10, timeline: { duration: 700 }, pause: { own: windowSummary(0), elapsed: windowSummary(0), effectiveDurationSeconds: 601 } }))).toBe(true);
    });

    it("isSlaViolated falls back to the server duration for a step with no pause info", () => {
        expect(isSlaViolated(step({ sla: 1, timeline: { duration: 59 } }))).toBe(false);
        expect(isSlaViolated(step({ sla: 1, timeline: { duration: 61 } }))).toBe(true);
        expect(isSlaViolated(step({ sla: 1 }))).toBe(false);
    });

    it("getTimeDifference subtracts the target step's elapsed pause", () => {
        const from = step({ timeline: { completedAt: new Date(T0).toISOString() } });
        const to = step({
            timeline: { completedAt: new Date(T0 + 600 * S).toISOString() },
            pause: { own: windowSummary(0), elapsed: windowSummary(120 * S) }
        });

        expect(getTimeDifference(from, to)).toBe("8time.m");
    });

    it("getTimeDifference returns '' when the deducted time drops to zero or below", () => {
        const from = step({ timeline: { completedAt: new Date(T0).toISOString() } });
        const to = step({
            timeline: { completedAt: new Date(T0 + 600 * S).toISOString() },
            pause: { own: windowSummary(0), elapsed: windowSummary(700 * S) }
        });

        expect(getTimeDifference(from, to)).toBe("");
        expect(getTimeDifference(from, step({ timeline: { completedAt: new Date(T0 + 600 * S).toISOString() } }))).toBe("10time.m");
    });
});
