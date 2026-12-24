// Pause-aware SOP mapping.
//
// Decisions 2026-12-24 (1B / 2B / 3B):
// - 1B: `slaTimelines[].duration` of row i spans [prev entry, entry i] — deduct pauses in
//   the `elapsed` window (not `own`);
// - 2B: case STATE follows every row of `SOPCase.pauseResume`, but case TIME deducts only
//   case-wide rows (`unitStatus == null`: A/C/BG1/BG3/BG4). Unit-scoped rows
//   (`unitStatus != null`: B/D/BG2) move the case flag but not the case clock. A SOPUnit's
//   TIME uses every row of its own (backend-scoped) list — `scope: "unit"`;
// - 3B: BG3/BG4 append per-unit rows + the case row; SOPUnit lists are read whole.
// Real rows carry NO `unitId` (verified on staging).
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CaseSop, SlaPauseResumeEvent } from "@/cms/types/dispatch";
import type { SlaPauseWindowSummary } from "./slaPauseAccounting";
import {
    getTimeDifference,
    isSlaViolated,
    mapSopToOrderedProgress,
    type ProgressSteps
} from "./sopStepTranForm";
import { readPauseResumeEvents, readSlaPaused } from "./slaPauseResume";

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

const sec = (ms: number) => Math.floor(ms / 1000);

const stepById = (steps: ReturnType<typeof mapSopToOrderedProgress>, id: string) => {
    const step = steps.find((item) => item.id === id);
    if (!step) {
        throw new Error(`step ${id} missing`);
    }
    return step;
};

/**
 * Mapped steps: id 1 = S001 (T0), id 2 = S003 (T1), id 3 = S004 (T2, current), id 4 = S007 (next).
 * elapsed windows: id2 = [T0,T1], id3 = [T1,T2]; own windows: id2 = [T1,T2], id3 = [T2,NOW].
 */
describe("mapSopToOrderedProgress pause accounting (1B/2B/3B)", () => {
    it("without a pauseResume field every step has zero pause and the server duration unchanged", () => {
        const steps = mapSopToOrderedProgress(makeSop(), "en", { nowMs: NOW });

        expect(steps.map((s) => s.id)).toEqual(["1", "2", "3", "4"]);
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(0);
        expect(stepById(steps, "2").pause?.elapsed.pausedMs).toBe(0);
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(200);
        expect(stepById(steps, "4").pause?.effectiveDurationSeconds).toBeUndefined();
    });

    it("1B: a case-wide pause deducts from the NEXT row's elapsed window (the row whose duration spans it)", () => {
        // pause T1+50 → T1+300 (=T2), 250s inside [T1,T2]
        const sop = makeSop({
            pauseResume: [ev(sec(T1 + 50 * S), "pause"), ev(sec(T1 + 300 * S), "resume")]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        // pause happened while in step 2 (own window) …
        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(250 * S);
        // … and is deducted from step 3's duration (elapsed [T1,T2]), not step 2's
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(250 * S);
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(0); // 200 − 250 clamped
    });

    it("2B: a unit-scoped row (unitStatus set) moves the case STATE but never deducts case TIME", () => {
        const events = [
            ev(sec(T1 + 100 * S), "pause", { unitStatus: "S003", source: "pause-event" }) // open unit pause
        ];
        const sop = makeSop({ pauseResume: events });

        // case state (flag) follows every row, including the unit-scoped one
        expect(readSlaPaused(readPauseResumeEvents(events))).toBe(true);

        const caseSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });
        expect(caseSteps[0].pause).toBeDefined();
        expect(caseSteps.every((s) => s.pause?.own.pausedMs === 0 && s.pause?.elapsed.pausedMs === 0)).toBe(true);
        expect(stepById(caseSteps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(caseSteps, "3").pause?.effectiveDurationSeconds).toBe(200);

        // unit scope (SOPUnit payload) applies that row: it lies in own(id2)/elapsed(id3) [T1,T2]
        const unitSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW, scope: "unit" });
        expect(stepById(unitSteps, "2").pause?.own.pausedMs).toBe(200 * S); // T1+100 → T2
        expect(stepById(unitSteps, "3").pause?.elapsed.pausedMs).toBe(200 * S);
        expect(stepById(unitSteps, "3").pause?.effectiveDurationSeconds).toBe(0); // 200 − 200
    });

    it("2B: case-wide rows (unitStatus null) deduct case time; 3B: per-unit rows deduct unit time", () => {
        // BG3/BG4 style per-unit rows + case-wide rows inside a SOPUnit list (3B)
        const events = [
            ev(sec(T1 + 50 * S), "pause", { unitStatus: null, source: "pause-event" }),   // case-wide A
            ev(sec(T1 + 150 * S), "resume", { unitStatus: "S003", source: "unit-event" }) // per-unit row
        ];
        const sop = makeSop({ pauseResume: events });

        // case scope: sees the unitStatus null row only (pause at T1+50, no later case-wide resume → open)
        const caseSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });
        expect(stepById(caseSteps, "2").pause?.own.pausedMs).toBe(250 * S);       // T1+50 → T2
        expect(stepById(caseSteps, "3").pause?.elapsed.pausedMs).toBe(250 * S);
        expect(stepById(caseSteps, "3").pause?.effectiveDurationSeconds).toBe(0); // 200 − 250 clamped

        // unit scope: whole list (case-wide + per-unit) → pause T1+50 → T1+150 = 100s
        const unitSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW, scope: "unit" });
        expect(stepById(unitSteps, "2").pause?.own.pausedMs).toBe(100 * S);
        expect(stepById(unitSteps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(unitSteps, "3").pause?.elapsed.pausedMs).toBe(100 * S);
        expect(stepById(unitSteps, "3").pause?.effectiveDurationSeconds).toBe(100); // 200 − 100
        expect(readSlaPaused(readPauseResumeEvents(events))).toBe(false); // newest row = resume
    });

    it("a pause spanning a step boundary is SPLIT between the two steps' windows", () => {
        const sop = makeSop({
            pauseResume: [
                ev(sec(T2 - 100 * S), "pause"),
                ev(sec(T2 + 100 * S), "resume")
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "2").pause?.own.pausedMs).toBe(100 * S);      // [T1,T2]
        expect(stepById(steps, "3").pause?.own.pausedMs).toBe(100 * S);      // [T2,NOW]
        expect(stepById(steps, "3").pause?.elapsed.pausedMs).toBe(100 * S);  // [T1,T2]
        expect(stepById(steps, "2").pause?.elapsed.pausedMs).toBe(0);        // [T0,T1]
        expect(stepById(steps, "2").pause?.effectiveDurationSeconds).toBe(300);
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(100); // 200 − 100
        expect(stepById(steps, "1").pause?.own.pausedMs).toBe(0);
    });

    it("an open pause after this row was entered is clipped at now for own, not deducted from this row's duration", () => {
        const sop = makeSop({
            pauseResume: [ev(sec(T2 + 50 * S), "pause")]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "3").pause?.own.pausedMs).toBe(150 * S);      // T2+50 → NOW
        expect(stepById(steps, "3").pause?.own.openStartedAtMs).toBe(T2 + 50 * S);
        expect(stepById(steps, "3").pause?.own.intervals[0].endMs).toBeNull();
        // elapsed(id3) = [T1,T2] has no pause → this row's duration is untouched
        expect(stepById(steps, "3").pause?.effectiveDurationSeconds).toBe(200);
    });

    it("the effective duration never goes below zero when the elapsed pause exceeds the server duration", () => {
        const sop = makeSop({
            // pause inside elapsed(id2) = [T0,T1]: 110s > server duration 30
            pauseResume: [
                ev(sec(T0 + 10 * S), "pause"),
                ev(sec(T0 + 120 * S), "resume")
            ],
            slaTimelines: [
                { statusId: "S001", createdAt: iso(T0), duration: 60, userOwner: "a" },
                { statusId: "S003", createdAt: iso(T1), duration: 30, userOwner: "b" },
                { statusId: "S004", createdAt: iso(T2), duration: 200, userOwner: "c" }
            ]
        });

        const steps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });

        expect(stepById(steps, "2").pause?.elapsed.pausedMs).toBe(110 * S);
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
