import { describe, expect, it } from "vitest";
import type { SlaPauseResumeEvent } from "@/cms/types/dispatch";
import {
    attributeStepPauses,
    effectiveDueAtMs,
    effectiveElapsedMs,
    remainingSlaMs,
    summarizeWindowPauses,
    toEpochMs,
    toPauseIntervals,
    type SlaPauseInterval,
    type SlaStepWindow
} from "./slaPauseAccounting";

const SEC = 1000;
const MIN = 60 * SEC;

/** Timestamps are Unix SECONDS. */
const ev = (timestampSeconds: number, type: string, extra: Partial<SlaPauseResumeEvent> = {}): SlaPauseResumeEvent => ({
    type,
    owner: "apiwat.jane",
    source: type === "pause" ? "pause-event" : "resume-event",
    timestamp: timestampSeconds,
    caseStatus: "S003",
    unitStatus: null,
    unitId: null,
    ...extra
});

describe("toEpochMs", () => {
    it("accepts epoch ms numbers, numeric strings and ISO strings", () => {
        expect(toEpochMs(1_700_000_000_000)).toBe(1_700_000_000_000);
        expect(toEpochMs("1700000000000")).toBe(1_700_000_000_000);
        expect(toEpochMs("2026-12-22T14:24:07.000Z")).toBe(Date.parse("2026-12-22T14:24:07.000Z"));
    });

    it("returns null for anything unusable", () => {
        expect(toEpochMs(undefined)).toBeNull();
        expect(toEpochMs(null)).toBeNull();
        expect(toEpochMs("")).toBeNull();
        expect(toEpochMs("not a date")).toBeNull();
        expect(toEpochMs(Number.NaN)).toBeNull();
    });
});

describe("toPauseIntervals", () => {
    it("pairs pause → resume into ms intervals, sorted regardless of input order", () => {
        const intervals = toPauseIntervals([
            ev(1_797_915_985, "resume"),
            ev(1_797_915_847, "pause")
        ]);

        expect(intervals).toEqual([
            {
                startMs: 1_797_915_847 * SEC,
                endMs: 1_797_915_985 * SEC,
                owner: "apiwat.jane",
                source: "pause-event"
            }
        ]);
    });

    it("keeps an unclosed pause open (endMs null)", () => {
        expect(toPauseIntervals([ev(1_000, "pause")])).toEqual([
            { startMs: 1_000 * SEC, endMs: null, owner: "apiwat.jane", source: "pause-event" }
        ]);
    });

    it("ignores a second pause while paused (does not reset the start) and a resume while running", () => {
        const intervals = toPauseIntervals([
            ev(100, "resume"),
            ev(200, "pause"),
            ev(240, "pause", { owner: "someone-else" }),
            ev(300, "resume"),
            ev(400, "resume")
        ]);

        expect(intervals).toHaveLength(1);
        expect(intervals[0].startMs).toBe(200 * SEC);
        expect(intervals[0].endMs).toBe(300 * SEC);
        expect(intervals[0].owner).toBe("apiwat.jane");
    });

    it("ignores unknown types and handles several pairs", () => {
        const intervals = toPauseIntervals([
            ev(10, "hold"),
            ev(20, "pause"),
            ev(30, "resume"),
            ev(50, "PAUSE"),
            ev(70, "Resume")
        ]);

        expect(intervals.map((i) => [i.startMs / SEC, i.endMs === null ? null : i.endMs / SEC])).toEqual([
            [20, 30],
            [50, 70]
        ]);
    });

    it("empty list → no intervals", () => {
        expect(toPauseIntervals([])).toEqual([]);
    });
});

describe("summarizeWindowPauses", () => {
    const interval = (startSec: number, endSec: number | null): SlaPauseInterval => ({
        startMs: startSec * SEC,
        endMs: endSec === null ? null : endSec * SEC,
        owner: "u",
        source: "pause-event"
    });

    it("clips partial overlaps on both ends and skips intervals outside the window", () => {
        const summary = summarizeWindowPauses(
            [interval(10, 20), interval(50, 90), interval(200, 250), interval(95, 100)],
            { startMs: 40 * SEC, endMs: 100 * SEC }
        );

        // 50..90 = 40s inside; 95..100 = 5s inside. 10..20 and 200..250 are outside.
        expect(summary.pausedMs).toBe(45 * SEC);
        expect(summary.closedMs).toBe(45 * SEC);
        expect(summary.openStartedAtMs).toBeNull();
        expect(summary.intervals.map((i) => [i.startMs / SEC, i.endMs === null ? null : i.endMs! / SEC])).toEqual([
            [50, 90],
            [95, 100]
        ]);
    });

    it("clips an open interval at the window end and marks it open when the window reaches now", () => {
        const summary = summarizeWindowPauses([interval(70, null)], {
            startMs: 40 * SEC,
            endMs: 100 * SEC,
            nowMs: 100 * SEC
        });

        expect(summary.pausedMs).toBe(30 * SEC);
        expect(summary.closedMs).toBe(0);
        expect(summary.openStartedAtMs).toBe(70 * SEC);
        expect(summary.intervals[0].endMs).toBeNull();
    });

    it("a pause still open in the present is CLOSED at a past step's boundary (window end < now)", () => {
        const summary = summarizeWindowPauses([interval(70, null)], {
            startMs: 40 * SEC,
            endMs: 100 * SEC,
            nowMs: 500 * SEC
        });

        expect(summary.pausedMs).toBe(30 * SEC);
        expect(summary.closedMs).toBe(30 * SEC);
        expect(summary.intervals[0].endMs).toBe(100 * SEC);
    });

    it("null start = no lower bound (first step)", () => {
        const summary = summarizeWindowPauses([interval(10, 20)], { startMs: null, endMs: 100 * SEC });
        expect(summary.pausedMs).toBe(10 * SEC);
    });

    it("zero-length intervals contribute nothing and are not listed", () => {
        const summary = summarizeWindowPauses([interval(30, 30)], { startMs: null, endMs: 100 * SEC });
        expect(summary.pausedMs).toBe(0);
        expect(summary.intervals).toEqual([]);
    });

    it("invalid window end → empty summary; never negative", () => {
        expect(summarizeWindowPauses([interval(10, 20)], { startMs: 0, endMs: Number.NaN })).toEqual({
            pausedMs: 0, closedMs: 0, openStartedAtMs: null, intervals: []
        });
    });
});

describe("attributeStepPauses", () => {
    // Steps entered at 0s, 10s, 20s; the last step is current (window ends at now = 30s).
    const windows: SlaStepWindow[] = [
        { id: "1", enterMs: 0, leaveMs: 10 * SEC },
        { id: "2", enterMs: 10 * SEC, leaveMs: 20 * SEC },
        { id: "3", enterMs: 20 * SEC, leaveMs: 30 * SEC }
    ];
    const seconds = (n: number) => n * SEC;

    it("splits a pause that spans a step boundary across both steps", () => {
        // pause 15s → resume 25s: 5s inside step 2 [10,20], 5s inside step 3 [20,30]
        const intervals = toPauseIntervals([ev(15, "pause"), ev(25, "resume")]);
        const result = attributeStepPauses(intervals, windows);

        expect(result["2"].own.pausedMs).toBe(5 * SEC);
        expect(result["3"].own.pausedMs).toBe(5 * SEC);
        expect(result["1"].own.pausedMs).toBe(0);
        // elapsed window of a row = [previous enter, this enter]
        expect(result["2"].elapsed.pausedMs).toBe(0);      // [0, 10]
        expect(result["3"].elapsed.pausedMs).toBe(5 * SEC); // [10, 20] -> the 5s in step 2
        expect(result["3"].elapsed.intervals[0].startMs).toBe(15 * SEC);
        expect(result["3"].elapsed.intervals[0].endMs).toBe(20 * SEC);
    });

    it("1B: deducts ELAPSED paused time (the row's duration window) from the server duration, clamped at 0", () => {
        // pause 15s → 25s: own(2)=5s, own(3)=5s; elapsed(2)=[0,10]=0s, elapsed(3)=[10,20]=5s
        const intervals = toPauseIntervals([ev(15, "pause"), ev(25, "resume")]);
        const result = attributeStepPauses(intervals, windows, {
            serverDurationSecondsById: { "2": 20, "3": 3, "1": 5 }
        });

        expect(result["1"].effectiveDurationSeconds).toBe(5);  // 5 − elapsed(1)=0
        expect(result["2"].effectiveDurationSeconds).toBe(20); // 20 − elapsed(2)=0 (own 5s is NOT this row's window)
        expect(result["3"].effectiveDurationSeconds).toBe(0);  // 3 − elapsed(3)=5s clamped
        expect(result["2"].own.pausedMs).toBe(5 * SEC);
    });

    it("keeps the server duration when serverAlreadyExcludesPauses is set", () => {
        const intervals = toPauseIntervals([ev(15, "pause"), ev(25, "resume")]);
        const result = attributeStepPauses(intervals, windows, {
            serverDurationSecondsById: { "2": 20 },
            serverAlreadyExcludesPauses: true
        });
        expect(result["2"].effectiveDurationSeconds).toBe(20);
        expect(result["2"].own.pausedMs).toBe(5 * SEC);
    });

    it("no server duration → effectiveDurationSeconds undefined; missing enter → zero summaries", () => {
        const intervals = toPauseIntervals([ev(15, "pause"), ev(25, "resume")]);
        const result = attributeStepPauses(intervals, [
            { id: "1", enterMs: null, leaveMs: 10 * SEC },
            { id: "2", enterMs: 10 * SEC, leaveMs: null }
        ]);

        expect(result["1"].own.pausedMs).toBe(0);
        expect(result["1"].effectiveDurationSeconds).toBeUndefined();
        expect(result["2"].own.pausedMs).toBe(0);
        expect(result["2"].elapsed.pausedMs).toBe(0);
    });

    it("a pause still open today clips at the current step's now", () => {
        const intervals = toPauseIntervals([ev(22, "pause")]);
        const result = attributeStepPauses(intervals, windows);

        expect(result["3"].own.pausedMs).toBe(8 * SEC); // 22..30
        expect(result["3"].own.openStartedAtMs).toBe(22 * SEC);
        expect(result["3"].own.intervals[0].endMs).toBeNull();
        expect(result["2"].own.pausedMs).toBe(0);
    });
});

describe("remaining / elapsed / due-date helpers", () => {
    it("running: remaining = SLA − elapsed, elapsed excludes closed pauses", () => {
        const input = { startMs: 0, slaMinutes: 10, closedMs: 3 * MIN, nowMs: 6 * MIN };
        expect(effectiveElapsedMs(input)).toBe(3 * MIN);
        expect(remainingSlaMs(input)).toBe(7 * MIN);
        expect(effectiveDueAtMs(input)).toBe(6 * MIN + 7 * MIN);
    });

    it("paused: elapsed and remaining are FROZEN at the pause start, whatever now is", () => {
        const base = { startMs: 0, slaMinutes: 10, closedMs: MIN, pauseStartedAtMs: 5 * MIN };
        expect(effectiveElapsedMs({ ...base, nowMs: 9 * MIN })).toBe(4 * MIN);
        expect(remainingSlaMs({ ...base, nowMs: 9 * MIN })).toBe(6 * MIN);
        expect(remainingSlaMs({ ...base, nowMs: 60 * MIN })).toBe(6 * MIN);
        // the deadline moves forward with real time while paused
        expect(effectiveDueAtMs({ ...base, nowMs: 9 * MIN })).toBe(15 * MIN);
    });

    it("overdue: negative remaining is preserved (not clamped)", () => {
        expect(remainingSlaMs({ startMs: 0, slaMinutes: 5, nowMs: 8 * MIN })).toBe(-3 * MIN);
    });

    it("never NaN and never yields negative elapsed", () => {
        expect(effectiveElapsedMs({ startMs: 100, slaMinutes: 5, nowMs: 50 })).toBe(0);
        expect(effectiveElapsedMs({ startMs: Number.NaN, slaMinutes: 5, nowMs: 50 })).toBe(0);
        expect(remainingSlaMs({ startMs: 0, slaMinutes: Number.NaN, nowMs: 50 })).toBe(0);
        expect(remainingSlaMs({ startMs: 0, slaMinutes: 5, closedMs: 99 * MIN, nowMs: 5 * MIN })).toBe(5 * MIN);
    });
});
