// Pause / resume SLA time accounting — the arithmetic the backend does NOT do.
//
// Confirmed 2026-12-24 (decision 1B): the backend does not move paused time out
// of its SLA durations, and `slaTimelines[].duration` of row i measures the time
// BEFORE entering status i — window `[prev.createdAt, this.createdAt]`, which is
// the per-step `elapsed` window. The frontend therefore subtracts the elapsed
// window's paused time wherever a SOP duration is shown or compared. `own`
// (`[enter_i, next enter]`) remains the LIVE window for countdowns / due dates
// and the "paused while in this step" chip.
//
// This module is framework-free and is the ONLY place the arithmetic lives:
//   * events → intervals (a pause/resume pair; stray pause/resume ignored; an
//     unclosed pause stays open),
//   * intervals → clipped totals per window (a pause spanning a step change is
//     SPLIT at the boundary, never attributed whole to one step),
//   * per-step summaries: `own` = time spent in the step ([enter, leave]),
//     `elapsed` = window of the server duration ([prev.enter, enter]),
//   * effective server duration = `timeline.duration − elapsed.pausedMs/1000`,
//   * remaining / elapsed / due-date helpers that FREEZE while paused.
import type { SlaPauseResumeEvent } from "@/cms/types/dispatch";

/** One pause interval in epoch milliseconds. `endMs === null` = still paused. */
export interface SlaPauseInterval {
    startMs: number;
    endMs: number | null;
    owner: string | null;
    source: string | null;
}

export interface SlaPauseWindowSummary {
    /** Paused ms inside the window (an open interval clipped at the window end). */
    pausedMs: number;
    /** Same, counting only intervals that ended (closed) — what the countdown needs. */
    closedMs: number;
    /** Start of an interval that is still open at the window end and began inside it. */
    openStartedAtMs: number | null;
    /** The intervals clipped to the window, for the breakdown popover. */
    intervals: SlaPauseInterval[];
}

export interface SlaPauseStepInfo {
    /** Window `[enterMs, leaveMs]` — the time spent in this step (live countdown window). */
    own: SlaPauseWindowSummary;
    /**
     * Window `[previous.enterMs, this.enterMs]` — time used BEFORE entering this
     * step; this is what the server's `timeline.duration` of this row measures
     * (decision 1B, 2026-12-24).
     */
    elapsed: SlaPauseWindowSummary;
    /** Server `timeline.duration` (seconds) minus `elapsed.pausedMs`, clamped ≥ 0. */
    effectiveDurationSeconds?: number;
}

export interface SlaStepWindow {
    id: string;
    enterMs: number | null;
    /** Next step's enterMs, or `nowMs` for the current / last step. */
    leaveMs: number | null;
}

export interface SlaPauseWindow {
    /** null = no lower bound (the first step's entry is unknown). */
    startMs: number | null;
    endMs: number;
    /** The render's "now", used to tell an open pause from one clipped at a step boundary. */
    nowMs?: number;
}

export interface SlaAttributeOptions {
    /** Server `timeline.duration` per step id, in SECONDS. */
    serverDurationSecondsById?: Record<string, number>;
    /**
     * Escape hatch for a payload whose server duration is already pause-adjusted
     * (verified per environment). Default false — the backend does not deduct.
     */
    serverAlreadyExcludesPauses?: boolean;
}

export interface SlaRemainingInput {
    /** Window start: the time the measured step was entered. */
    startMs: number;
    /** SLA allowed, in minutes (as the SOP carries it). */
    slaMinutes: number;
    /** Closed paused ms inside the window before any current open pause. */
    closedMs?: number;
    /** Start (ms) of the currently open pause inside the window, else null/absent. */
    pauseStartedAtMs?: number | null;
    nowMs: number;
}

const emptySummary = (): SlaPauseWindowSummary => ({
    pausedMs: 0,
    closedMs: 0,
    openStartedAtMs: null,
    intervals: []
});

/** The number (epoch ms) `mapSopToOrderedProgress` stores, or an ISO/numeric string; else null. */
export function toEpochMs(value: unknown): number | null {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    if (trimmed === "") {
        return null;
    }
    if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
        const numeric = Number(trimmed);
        return Number.isFinite(numeric) ? numeric : null;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Pair pause / resume events (one scope's list) into intervals.
 *
 * Sorted ascending by `timestamp` (SECONDS → ms here, ×1000); equal timestamps
 * keep the array order. A `pause` while already paused does not reset the open
 * interval; a `resume` while not paused is ignored; an unknown `type` is
 * ignored; a pause with no resume stays open (`endMs: null`) and is clipped by
 * the window later, never counted forever.
 */
export function toPauseIntervals(events: readonly SlaPauseResumeEvent[]): SlaPauseInterval[] {
    const ordered = events
        .map((event, index) => ({ event, index }))
        .sort((a, b) => a.event.timestamp - b.event.timestamp || a.index - b.index);

    const intervals: SlaPauseInterval[] = [];
    let open: { startMs: number; owner: string | null; source: string | null } | null = null;

    for (const { event } of ordered) {
        const ms = event.timestamp * 1000;
        if (!Number.isFinite(ms)) {
            continue;
        }
        const type = event.type.trim().toLowerCase();
        if (type === "pause") {
            if (!open) {
                open = { startMs: ms, owner: event.owner, source: event.source };
            }
            continue;
        }
        if (type === "resume") {
            if (open) {
                intervals.push({
                    startMs: open.startMs,
                    endMs: Math.max(ms, open.startMs),
                    owner: open.owner,
                    source: open.source
                });
                open = null;
            }
        }
    }

    if (open) {
        intervals.push({ startMs: open.startMs, endMs: null, owner: open.owner, source: open.source });
    }

    return intervals;
}

/**
 * Total paused ms inside `[window.startMs, window.endMs]`, plus the clipped
 * intervals for the breakdown popover.
 *
 * An interval with no resume is counted up to `window.endMs`. It is shown as
 * still open (`endMs: null`) only when the window reaches `nowMs` (the current
 * step); in a past step's window the same pause is clipped at the step boundary
 * and shown with that end time, so the row's duration matches the time actually
 * attributed to that step.
 */
export function summarizeWindowPauses(
    intervals: readonly SlaPauseInterval[],
    window: SlaPauseWindow
): SlaPauseWindowSummary {
    const summary = emptySummary();
    const windowEndMs = window.endMs;
    if (!Number.isFinite(windowEndMs)) {
        return summary;
    }
    const lowerBound = window.startMs !== null && Number.isFinite(window.startMs)
        ? window.startMs
        : Number.NEGATIVE_INFINITY;
    const nowMs = Number.isFinite(window.nowMs) ? (window.nowMs as number) : windowEndMs;

    for (const interval of intervals) {
        if (!Number.isFinite(interval.startMs)) {
            continue;
        }
        const rawEnd = interval.endMs ?? windowEndMs;
        const clipStart = Math.max(interval.startMs, lowerBound);
        const clipEnd = Math.min(rawEnd, windowEndMs);
        if (clipEnd <= clipStart) {
            continue;
        }
        const stillOpenAtEnd = interval.endMs === null && windowEndMs >= nowMs;
        const clipped: SlaPauseInterval = {
            startMs: clipStart,
            endMs: stillOpenAtEnd ? null : clipEnd,
            owner: interval.owner,
            source: interval.source
        };
        summary.intervals.push(clipped);
        summary.pausedMs += clipEnd - clipStart;
        if (stillOpenAtEnd) {
            if (summary.openStartedAtMs === null) {
                summary.openStartedAtMs = clipStart;
            }
        } else {
            summary.closedMs += clipEnd - clipStart;
        }
    }

    return summary;
}

/**
 * Per-step pause info for `mapSopToOrderedProgress`.
 *
 * - `own` window = `[enterMs, leaveMs]` — time spent in that step (live
 *   countdown / due-date window of the current step);
 * - `elapsed` window = `[previous step's enterMs, this enterMs]` — time used
 *   BEFORE entering this step; the window the server's `timeline.duration` of
 *   this row measures (decision 1B, 2026-12-24);
 * - `effectiveDurationSeconds` = server seconds − elapsed.pausedMs/1000 (clamped
 *   ≥ 0) unless `serverAlreadyExcludesPauses` is set; undefined when none.
 */
export function attributeStepPauses(
    intervals: readonly SlaPauseInterval[],
    windows: readonly SlaStepWindow[],
    options: SlaAttributeOptions = {}
): Record<string, SlaPauseStepInfo> {
    const result: Record<string, SlaPauseStepInfo> = {};
    const serverById = options.serverDurationSecondsById ?? {};
    const nowMs = windows.reduce<number | null>((latest, window) => {
        const leave = window.leaveMs;
        if (leave === null || !Number.isFinite(leave)) {
            return latest;
        }
        return latest === null || leave > latest ? leave : latest;
    }, null) ?? Date.now();

    windows.forEach((window, index) => {
        const previousEnterMs = index > 0 ? windows[index - 1].enterMs : null;
        const own = window.enterMs !== null && window.leaveMs !== null
            ? summarizeWindowPauses(intervals, {
                startMs: window.enterMs,
                endMs: window.leaveMs,
                nowMs
            })
            : emptySummary();
        const elapsed = previousEnterMs !== null && window.enterMs !== null
            ? summarizeWindowPauses(intervals, {
                startMs: previousEnterMs,
                endMs: window.enterMs,
                nowMs
            })
            : emptySummary();

        const serverSeconds = serverById[window.id];
        let effectiveDurationSeconds: number | undefined;
        if (typeof serverSeconds === "number" && Number.isFinite(serverSeconds)) {
            // 1B: row i's server duration spans [prev entry, this entry] = the
            // elapsed window, so deduct paused time inside THAT window.
            effectiveDurationSeconds = options.serverAlreadyExcludesPauses
                ? serverSeconds
                : Math.max(0, serverSeconds - elapsed.pausedMs / 1000);
        }

        result[window.id] = { own, elapsed, effectiveDurationSeconds };
    });

    return result;
}

const finiteOr = (value: unknown, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;

/**
 * Elapsed SLA time inside the measured window, in ms.
 *
 * Running: `now − start − closedPaused`. Paused: frozen at the pause start
 * (`pausedAt − start − closedPaused`) so the remaining time stops moving.
 * Never negative and never NaN.
 */
export function effectiveElapsedMs(input: SlaRemainingInput): number {
    const startMs = finiteOr(input.startMs, Number.NaN);
    if (!Number.isFinite(startMs)) {
        return 0;
    }
    const nowMs = finiteOr(input.nowMs, Date.now());
    const closedMs = Math.max(0, finiteOr(input.closedMs, 0));
    const pausedAtMs = typeof input.pauseStartedAtMs === "number" && Number.isFinite(input.pauseStartedAtMs)
        ? input.pauseStartedAtMs
        : null;
    const effectiveNowMs = pausedAtMs !== null ? Math.min(nowMs, pausedAtMs) : nowMs;
    return Math.max(0, effectiveNowMs - startMs - closedMs);
}

/** Remaining SLA ms (negative when overdue). Frozen while a pause is open. */
export function remainingSlaMs(input: SlaRemainingInput): number {
    const slaMinutes = finiteOr(input.slaMinutes, Number.NaN);
    if (!Number.isFinite(slaMinutes)) {
        return 0;
    }
    return slaMinutes * 60_000 - effectiveElapsedMs(input);
}

/** The deadline (ms) as of `now`: shifts later by every paused millisecond. */
export function effectiveDueAtMs(input: SlaRemainingInput): number {
    const nowMs = finiteOr(input.nowMs, Date.now());
    return nowMs + remainingSlaMs(input);
}
