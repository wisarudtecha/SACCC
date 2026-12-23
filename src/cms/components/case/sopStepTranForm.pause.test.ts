// Pause-aware SOP mapping: `mapSopToOrderedProgress` attaches the pause accounting
// each step needs, scoped to the payload (SOPCase = case-level events only,
// SOPUnit = that unit's events), with windows derived from the step entry times.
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

const ev = (
    timestampSec: number,
    type: string,
    extra: Partial<SlaPauseResumeEvent> = {}
): SlaPauseResumeEvent => ({
    type,
    owner: "apiwat.jane",
    source: type === "pause" ? "pause-event" : "resume-event",
    timestamp: timestampSec,
    caseStatus: "S003",
    unitStatus: null,
    unitId: null,
    ...extra
});

const sec = (ms: number) => ms / 1000;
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
        // the last step has no timeline entry → no duration, no crash
        expect(stepById(steps, "4").pause?.effectiveDurationSeconds).toBeUndefined();
        expect(stepById(steps, "4").pause?.own.pausedMs).toBe(0);
    });

    it("case scope ignores unit-labelled events (they belong to another scope's times)", () => {
        const base = Math.floor(T1 / 1000);
        const sop = makeSop({
            pauseResume: [
                ev(base + 100, "pause", { unitId: "UNIT-001" }),
                ev(base + 160, "resume", { unitId: "UNIT-001" }),
                ev(base + 200, "pause"),
                ev(base + 260, "resume")
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        // only the case-level 60s counts on step 2 ("2" = S003 entered T1, left T2)
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(60 * S);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(240);
        expect(stepById(steps, "1").pause?.own.pausedMs).toBe(0);
        expect(stepById(steps, "3").pause?.own.pausedMs).toBe(0);
    });

    it("unit scope (SOPUnit: ...{ unitId }) uses that unit's event and ignores the case-level one", () => {
        const base = Math.floor(T1 / 1000);
        const sop = makeSop({
            pauseResume: [
                ev(base + 50, "pause", { unitId: "UNIT-001" }),
                ev(base + 300, "resume", { unitId: "UNIT-001" }),
                ev(base + 200, "pause"),                 // case-level
                ev(base + 260, "resume"),
                ev(base + 10, "pause", { unitId: "UNIT-002" }) // another unit
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { unitId: "UNIT-001", nowMs: NOW });

        // UNIT-001 paused T1+50..T2 exactly (250s) — all inside step 2's window
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(250 * S);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(50);
        // elapsed window of step 3 is [T1, T2] = the same 250s
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(250 * S);
    });

    it("a SOPUnit list with no unitId labels is kept whole (the list is already that unit's SOP)", () => {
        const base = Math.floor(T1 / 1000);
        const sop = makeSop({
            pauseResume: [
                ev(base + 100, "pause", { unitId: undefined }),
                ev(base + 160, "resume", { unitId: undefined })
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { unitId: "UNIT-001", nowMs: NOW });

        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(60 * S);
    });

    it("a pause spanning a step boundary is SPLIT between the two steps", () => {
        // pause T2-100s → T2+100s: 100s in step 2 ([T1,T2]) and 100s in step 3 ([T2,NOW])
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
        // the elapsed window of step 3 is [T1, T2] → only the portion inside step 2
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(100 * S);
        // step 1 untouched
        expect(stepById(steps, "1").pause?.own.pausedMs).toBe(0);
    });

    it("an open pause is clipped at now for the current step and marked open", () => {
        const sop = makeSop({
            pauseResume: [ev(Math.floor((T2 + 50 * S) / 1000), "pause")]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        // NOW - (T2 + 50s) = 150s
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
                { statusId: "S003", createdAt: iso(T1), duration: 30, userOwner: "b" }, // 30s < 249s pause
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

        expect(isSlaViolated(rawOver)).toBe(true);          // 700s > 600s
        expect(isSlaViolated(deducted)).toBe(false);        // 580s <= 600s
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

        // 600s − 120s paused = 480s = 8m
        expect(getTimeDifference(from, to)).toBe("8time.m");
    });

    it("getTimeDifference returns '' when the deducted time drops to zero or below", () => {
        const from = step({ timeline: { completedAt: new Date(T0).toISOString() } });
        const to = step({
            timeline: { completedAt: new Date(T0 + 600 * S).toISOString() },
            pause: { own: windowSummary(0), elapsed: windowSummary(700 * S) }
        });

        expect(getTimeDifference(from, to)).toBe("");
        // unchanged without pause info
        expect(getTimeDifference(from, step({ timeline: { completedAt: new Date(T0 + 600 * S).toISOString() } }))).toBe("10time.m");
    });
});
