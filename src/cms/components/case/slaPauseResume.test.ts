import { describe, expect, it } from "vitest";
import type { SlaPauseResumeEvent } from "@/cms/types/dispatch";
import { cancelAndCloseStatus } from "../ui/status/status";
import {
    SLA_EVENT_SOURCE_KEYS,
    SLA_PAUSE_PERMISSION,
    TERMINAL_SLA_CASE_STATUSES,
    buildSlaEventInput,
    canToggleSlaOnCase,
    formatSlaEventTime,
    formatSlaToggleToast,
    latestSlaEvent,
    nextSlaAction,
    readCaseWideSlaEvents,
    readPauseResumeEvents,
    readSlaFailureMessage,
    readSlaMutationOutcome,
    readSlaPaused,
    readSlaPauseState,
    resolveSlaEventSource,
    resolveSlaStatusLabel,
    slaScopeKey,
    type SlaToggleResult
} from "./slaPauseResume";

const event = (overrides: Partial<SlaPauseResumeEvent> = {}): SlaPauseResumeEvent => ({
    type: "pause",
    owner: "apiwat.jane",
    source: "pause-event",
    timestamp: 1_797_915_847,
    caseStatus: "S003",
    unitStatus: null,
    unitId: null,
    ...overrides
});

describe("readPauseResumeEvents", () => {
    it.each([
        ["undefined", undefined],
        ["null", null],
        ["a non-array object", { pauseResume: [] }]
    ])("returns [] for %s", (_label, payload) => {
        expect(readPauseResumeEvents(payload)).toEqual([]);
    });

    it("keeps every valid row and trims its strings, blank → null", () => {
        const events = readPauseResumeEvents([
            { type: " pause ", owner: " apiwat.jane ", source: "customer-reply", timestamp: "1797915847", caseStatus: " S003 ", unitStatus: "  ", unitId: "  " },
            event({ timestamp: 1_797_916_122 })
        ]);

        expect(events).toHaveLength(2);
        expect(events[0]).toEqual({
            type: "pause",
            owner: "apiwat.jane",
            source: "customer-reply",
            timestamp: 1_797_915_847,
            caseStatus: "S003",
            unitStatus: null,
            unitId: null
        });
    });

    it("drops rows without a usable type or timestamp, and non-objects", () => {
        const events = readPauseResumeEvents([
            null,
            "pause",
            { type: "", timestamp: 1 },
            { type: "pause", timestamp: "not-a-number" },
            { owner: "x", timestamp: 1 },
            event()
        ]);

        expect(events).toHaveLength(1);
    });
});

describe("event scope = the payload's own list (no unitId filter)", () => {
    // Backend rules (2026-12-23): Pause/Resume Case -> case flag + all units;
    // Pause/Resume Unit -> case flag + acting unit only; customer reply = Pause
    // Case; unit workflow = Resume Unit; close/cancel = Resume Case. Real rows
    // carry NO `unitId` (a unit row only has `unitStatus != null`), so neither a
    // case payload nor a unit payload is filtered by a unit id here.
    const realRows = [
        event({ timestamp: 1, unitStatus: null }),                              // case-wide Pause Case
        event({ timestamp: 2, unitStatus: "S003", type: "resume" }),            // unit action (Resume Unit)
        event({ timestamp: 3, unitStatus: null, type: "pause" }),               // case-wide customer-reply
        event({ timestamp: 4, unitStatus: "S004", type: "resume" })             // unit action / workflow
    ];

    it("readPauseResumeEvents keeps every row — including unit-scoped rows with no unitId", () => {
        expect(readPauseResumeEvents(realRows).map((e) => e.timestamp)).toEqual([1, 2, 3, 4]);
        expect(readPauseResumeEvents(realRows).some((e) => "unitId" in e && e.unitId !== null)).toBe(false);
    });

    it("the newest row of the list decides the flag (a unit action also sets the case flag)", () => {
        expect(readSlaPaused(readPauseResumeEvents(realRows))).toBe(false); // last is resume (unit action)
        expect(readSlaPaused(readPauseResumeEvents(realRows.slice(0, 3)))).toBe(true); // last is pause
    });

    it("rows that still carry a unitId are NOT filtered out (no scope inference from fields)", () => {
        const hypothetical = [event({ timestamp: 5, unitId: "UNIT-001", unitStatus: "S003" })];
        expect(readPauseResumeEvents(hypothetical)).toHaveLength(1);
    });
});

describe("2B / 3B: case clock rows vs unit rows", () => {
    it("readCaseWideSlaEvents keeps A/C/BG1/BG3/BG4 rows and drops unit-scoped rows (unitStatus != null)", () => {
        const rows = [
            event({ timestamp: 1, unitStatus: null }),                              // A/C case-wide
            event({ timestamp: 2, unitStatus: "S003", type: "resume" }),            // B/D unit action
            event({ timestamp: 3, unitStatus: "S004", source: "unit-event" }),      // unit workflow (D)
            readPauseResumeEvents([{ type: "pause", timestamp: 4 }])[0]             // old sparse row → case-wide
        ];

        expect(readCaseWideSlaEvents(rows).map((e) => e.timestamp)).toEqual([1, 4]);
        // The STATE list still sees the unit rows (a unit action sets the case flag)
        expect(readPauseResumeEvents(rows)).toHaveLength(4);
    });

    it("3B: BG3/BG4 per-unit rows + case row resolve per unit from that unit's SOPUnit list", () => {
        // Unit-1 SOPUnit list (3B shape): case-wide pause row + its own per-unit resume rows
        const unitOne = [
            event({ timestamp: 10, unitStatus: null, type: "pause", source: "pause-event" }),
            event({ timestamp: 20, unitStatus: "S003", type: "resume", source: "unit-event" }),
            event({ timestamp: 30, unitStatus: "S003", type: "resume", source: "case-cancel" })
        ];
        // Unit-2 SOPUnit list has its own per-unit resume row from BG4, no unit-1 rows
        const unitTwo = [
            event({ timestamp: 10, unitStatus: null, type: "pause", source: "pause-event" }),
            event({ timestamp: 25, unitStatus: "S004", type: "resume", source: "unit-event" }),
            event({ timestamp: 30, unitStatus: "S004", type: "resume", source: "case-cancel" })
        ];

        expect(readSlaPaused(unitOne)).toBe(false); // newest = resume
        expect(readSlaPaused(unitTwo)).toBe(false);
        // Both units see the case-wide pause in their own list (case-wide row appears in each SOPUnit)
        expect(unitOne.filter((e) => e.unitStatus === null)).toHaveLength(1);
        expect(unitTwo.filter((e) => e.unitStatus === null)).toHaveLength(1);
    });
});

describe("paused state", () => {
    it("newest event wins regardless of input order", () => {
        const events = [event({ timestamp: 300, type: "resume" }), event({ timestamp: 100, type: "pause" })];
        expect(latestSlaEvent(events)?.timestamp).toBe(300);
        expect(readSlaPaused(events)).toBe(false);
    });

    it("a tie goes to the LATER array element", () => {
        const events = [
            event({ timestamp: 100, type: "pause" }),
            event({ timestamp: 100, type: "resume", source: "resume-event" })
        ];
        expect(latestSlaEvent(events)?.type).toBe("resume");
        expect(readSlaPaused(events)).toBe(false);
    });

    it("empty or unknown type is not paused", () => {
        expect(readSlaPaused([])).toBe(false);
        expect(readSlaPaused([event({ type: "hold" })])).toBe(false);
        expect(latestSlaEvent([])).toBeNull();
    });

    it("flips the next action", () => {
        expect(nextSlaAction(true)).toBe("resume");
        expect(nextSlaAction(false)).toBe("pause");
    });

    it("readSlaPauseState reports paused + owner + since (×1000), and idle otherwise", () => {
        expect(readSlaPauseState([event({ timestamp: 1_797_915_847, type: "pause", owner: "apiwat.jane" })])).toEqual({
            paused: true,
            owner: "apiwat.jane",
            sinceMs: 1_797_915_847 * 1000
        });
        expect(readSlaPauseState([event({ type: "pause", timestamp: 1 }), event({ type: "resume", timestamp: 2 })])).toEqual({
            paused: false,
            owner: null,
            sinceMs: null
        });
        expect(readSlaPauseState([])).toEqual({ paused: false, owner: null, sinceMs: null });
    });
});

describe("buildSlaEventInput", () => {
    it("case scope carries caseId only — no unitId key", () => {
        const input = buildSlaEventInput({ caseId: " D261222-00007 " });
        expect(input).toEqual({ caseId: "D261222-00007" });
        expect(input && "unitId" in input).toBe(false);
        expect(buildSlaEventInput({ caseId: "D1", unitId: null })).toEqual({ caseId: "D1" });
    });

    it("unit scope carries both ids", () => {
        expect(buildSlaEventInput({ caseId: "D1", unitId: " UNIT-001 " })).toEqual({
            caseId: "D1",
            unitId: "UNIT-001"
        });
    });

    it("refuses a blank case id or a unit scope with a blank unit id", () => {
        expect(buildSlaEventInput({ caseId: "" })).toBeNull();
        expect(buildSlaEventInput({ caseId: "  ", unitId: "UNIT-001" })).toBeNull();
        expect(buildSlaEventInput({ caseId: "D1", unitId: "   " })).toBeNull();
        expect(buildSlaEventInput({})).toBeNull();
    });

    it("pending key is 'case' or the trimmed unit id", () => {
        expect(slaScopeKey({})).toBe("case");
        expect(slaScopeKey({ unitId: null })).toBe("case");
        expect(slaScopeKey({ unitId: " UNIT-001 " })).toBe("UNIT-001");
    });
});

describe("canToggleSlaOnCase", () => {
    it("the permission constant is case.assign", () => {
        expect(SLA_PAUSE_PERMISSION).toBe("case.assign");
    });

    it("the terminal status list never drifts from cancelAndCloseStatus", () => {
        expect([...TERMINAL_SLA_CASE_STATUSES].sort()).toEqual([...cancelAndCloseStatus].sort());
    });

    it.each([
        ["a missing SOP", undefined, false],
        ["a draft", { statusId: "S001", caseVersion: "draft" }, false],
        ["a closed case", { statusId: "S007", caseVersion: "v3" }, false],
        ["a cancelled case", { statusId: "S014", caseVersion: "v3" }, false],
        ["an active case", { statusId: "S003", caseVersion: "v3" }, true],
        ["a case with blank status", { statusId: "", caseVersion: "v3" }, true]
    ])("%s → %s", (_label, sop, expected) => {
        expect(canToggleSlaOnCase(sop as Parameters<typeof canToggleSlaOnCase>[0])).toBe(expected);
    });
});

describe("readSlaMutationOutcome", () => {
    it.each([
        [{ status: "0", msg: "success", data: null }, "ok"],
        [{ status: "true" }, "ok"],
        [{ status: 0 }, "ok"],
        [{ status: "-1", msg: "failure" }, "failed"],
        [{ status: "failed" }, "failed"],
        [{ status: false }, "failed"],
        [{ status: "401", msg: "Unauthorized" }, "failed"],
        [{ status: 500 }, "failed"],
        // The NUMBER -1 is what normalizeToApiResponse substitutes when the
        // server omits `status`; the STRING "-1" is the BFF's real failure code.
        [{ status: -1 }, "ok"],
        [{}, "ok"],
        [{ status: "" }, "ok"],
        [null, "ok"]
    ])("%j → %s", (response, expected) => {
        expect(readSlaMutationOutcome(response)).toBe(expected);
    });
});

describe("readSlaFailureMessage", () => {
    it("prefers the envelope msg sentence and keeps desc when it adds detail", () => {
        expect(readSlaFailureMessage({ status: "-1", msg: "SLA is already paused", desc: "" }))
            .toBe("SLA is already paused");
        expect(readSlaFailureMessage({ status: "-1", msg: "Unauthorized", desc: "Missing Authorization header" }))
            .toBe("Unauthorized — Missing Authorization header");
    });

    it("reads an RTK rejection carrying the envelope in error.data", () => {
        expect(readSlaFailureMessage({ data: { status: "401", msg: "Unauthorized", desc: "" } }))
            .toBe("Unauthorized");
    });

    it("reads GraphQL error messages and Error.message, and returns '' when nothing is usable", () => {
        expect(readSlaFailureMessage({ errors: [{ message: "Field \"unitId\" is not defined" }] }))
            .toBe("Field \"unitId\" is not defined");
        expect(readSlaFailureMessage(new Error("network down"))).toBe("network down");
        expect(readSlaFailureMessage(null)).toBe("");
        expect(readSlaFailureMessage({ status: "-1" })).toBe("");
    });
});

describe("formatSlaEventTime", () => {
    it("treats the number as Unix SECONDS (×1000), not milliseconds", () => {
        const seconds = 1_797_915_847;
        const expected = new Intl.DateTimeFormat("en-GB", {
            day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false
        }).format(new Date(seconds * 1000));
        expect(formatSlaEventTime(seconds, "en")).toBe(expected);
        expect(formatSlaEventTime(seconds, "th")).not.toBe("");
        expect(formatSlaEventTime(1_797_915_847, "en")).not.toBe(formatSlaEventTime(1_797_919_047, "en"));
    });

    it("returns '' for an invalid timestamp", () => {
        expect(formatSlaEventTime("", "en")).toBe("");
        expect(formatSlaEventTime(null, "en")).toBe("");
        expect(formatSlaEventTime(Number.NaN, "en")).toBe("");
    });
});

describe("labels", () => {
    const t = (key: string) => `[${key}]`;

    it("maps the four known sources and shows an unknown source raw", () => {
        expect(Object.keys(SLA_EVENT_SOURCE_KEYS)).toEqual([
            "customer-reply", "unit-event", "pause-event", "resume-event", "case-cancel"
        ]);
        expect(resolveSlaEventSource("case-cancel", t)).toBe("[case.sla.source.case_cancel]");
        expect(resolveSlaEventSource("customer-reply", t)).toBe("[case.sla.source.customer_reply]");
        expect(resolveSlaEventSource("Pause-Event", t)).toBe("[case.sla.source.pause_event]");
        expect(resolveSlaEventSource("sla-webhook", t)).toBe("sla-webhook");
        expect(resolveSlaEventSource("  ", t)).toBe("");
        expect(resolveSlaEventSource(null, t)).toBe("");
    });

    it("status labels come from the status catalog; an unknown code stays the code", () => {
        expect(resolveSlaStatusLabel("S003", "en")).not.toBe("");
        expect(resolveSlaStatusLabel("S003", "en")).not.toBe("S003");
        expect(resolveSlaStatusLabel("S999", "en")).toBe("S999");
        expect(resolveSlaStatusLabel("", "en")).toBe("");
        expect(resolveSlaStatusLabel(null, "th")).toBe("");
    });
});

describe("formatSlaToggleToast", () => {
    const t = (key: string, params?: Record<string, string | number>) =>
        params ? `${key}(${params.target})` : key;

    it("success picks the pause / resume sentence with the target label", () => {
        const result: SlaToggleResult = { ok: true, action: "pause", target: "case", unitId: null };
        expect(formatSlaToggleToast(result, t, "D1")).toEqual({
            type: "success",
            message: "case.sla.toast.pause_success(D1)"
        });
        expect(formatSlaToggleToast({ ...result, action: "resume" }, t, "D1")).toEqual({
            type: "success",
            message: "case.sla.toast.resume_success(D1)"
        });
    });

    it("failure carries the server message only when there is one", () => {
        const base: SlaToggleResult = {
            ok: false, action: "pause", target: "unit", unitId: "U1", reason: "rejected", message: ""
        };
        expect(formatSlaToggleToast(base, t, "UNIT-001")).toEqual({
            type: "error",
            message: "case.sla.toast.pause_fail(UNIT-001)"
        });
        expect(formatSlaToggleToast({ ...base, message: "SLA is already paused" }, t, "UNIT-001")).toEqual({
            type: "error",
            message: "case.sla.toast.pause_fail(UNIT-001): SLA is already paused"
        });
        expect(formatSlaToggleToast({ ...base, action: "resume" }, t, "U").message)
            .toBe("case.sla.toast.resume_fail(U)");
    });
});
