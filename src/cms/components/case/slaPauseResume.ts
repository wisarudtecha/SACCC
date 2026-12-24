// Pure rules for the Case / Unit SLA Pause & Resume feature.
//
// Everything here is framework-free so the rules can be tested without React, a
// network or a DOM. The parts that touch the SOP's time arithmetic live in
// `slaPauseAccounting.ts`; this file owns:
//   * reading `pauseResume` rows (tolerant, never loses a valid row),
//   * deriving "paused now" from the NEWEST row of a scope's own list,
//   * building the mutation payload (`{caseId}` for case scope — the `unitId`
//     KEY must be absent, and `{caseId, unitId}` for unit scope),
//   * reading the mutation verdict (an HTTP-style status such as "401" is
//     `"unknown"` to `readEnvelopeStatus`, so it is promoted to failed here),
//   * formatting (event time from SECOND-unix, source / status labels, toasts).
//
// Contract facts (verified against staging on 2026-12-23):
//   * `CaseSlaEvent.PauseCaseSlaEvent` / `ResumeCaseSlaEvent(input:
//     CaseSlaEventInput!)`, input `{caseId: String!, unitId: String}`;
//   * `pauseResume` rows carry NO `unitId` in the real payload. A row is
//     `{type, owner?, source?, timestamp, caseStatus?, unitStatus?}`; a unit
//     action has `unitStatus != null` yet still names no unit;
//   * each payload's list is already the flag history of THAT record:
//     - backend rules: Pause/Resume Case set the case flag + all units; Pause/
//       Resume Unit ALSO set the CASE flag + only the acting unit; customer
//       reply = Pause Case; unit workflow = Resume Unit; close/cancel = Resume
//       Case. So every action appears in `SOPCase.pauseResume` (the case flag
//       history) and `SOPUnit.pauseResume` is backend-scoped to that unit
//       (case-wide rows + its own unit rows, other units' rows excluded);
//   * therefore NEVER filter rows by a `unitId` field — there is none, and a
//     unit action still changes the case flag;
//   * `timestamp` is Unix SECONDS; the backend does NOT move paused time out of
//     its durations — the frontend does (slaPauseAccounting);
//   * decisions 2026-12-24 (1B / 2B / 3B):
//     - 1B: `slaTimelines[].duration` of row i spans [prev entry, entry i] —
//       deduct pauses in the `elapsed` window (not `own`);
//     - 2B: case STATE follows every row of `SOPCase.pauseResume`, but case
//       TIME deducts only rows with `unitStatus == null` (case-wide: A/C/BG1/
//       BG3/BG4). Unit-scoped rows (`unitStatus != null`: B/D/BG2) change the
//       case flag but not the case clock. A SOPUnit's TIME uses every row of
//       its own payload (case-wide rows + its own unit rows);
//     - 3B: BG3/BG4 append per-unit rows + the case row; SOPUnit payloads are
//       read whole, so no frontend merge/fallback is needed.
import type {
    CaseSlaEventInput,
    CaseSop,
    SlaPauseResumeAction,
    SlaPauseResumeEvent
} from "@/cms/types/dispatch";
import {
    readEnvelopeStatus,
    readGraphQLErrorMessage,
    readMutationError,
    type EnvelopeLike
} from "@/core/utils/apiResponseStatus";
import { statusIdToStatusTitle } from "../ui/status/status";

/** The permission that may toggle SLA pause/resume (one place to change). */
export const SLA_PAUSE_PERMISSION = "case.assign";

/**
 * `cancelAndCloseStatus` of `ui/status/status.tsx`, duplicated as a local
 * constant so this module stays free of icon imports. A test asserts the two
 * arrays stay equal — change them together.
 */
export const TERMINAL_SLA_CASE_STATUSES: readonly string[] = ["S007", "S014"];

/**
 * Known `source` values → i18n keys. Anything else renders its raw (trimmed)
 * string, never a blank.
 */
export const SLA_EVENT_SOURCE_KEYS: Readonly<Record<string, string>> = {
    "customer-reply": "case.sla.source.customer_reply",
    "unit-event": "case.sla.source.unit_event",
    "pause-event": "case.sla.source.pause_event",
    "resume-event": "case.sla.source.resume_event",
    "case-cancel": "case.sla.source.case_cancel"
};

export type SlaScope = { unitId?: string | null };
export type SlaTarget = "case" | "unit";

export type SlaToggleResult =
    | { ok: true; action: SlaPauseResumeAction; target: SlaTarget; unitId: string | null }
    | {
        ok: false;
        action: SlaPauseResumeAction;
        target: SlaTarget;
        unitId: string | null;
        reason: "invalid-payload" | "rejected" | "request" | "busy";
        message: string;
    };

export type SlaTranslate = (key: string, params?: Record<string, string | number>) => string;

const nonEmptyString = (value: unknown): string | null => {
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
};

const finiteNumber = (value: unknown): number | null => {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
};

/**
 * `SOPCase.pauseResume` / `SOPUnit.pauseResume` → valid rows.
 *
 * Non-array, null or an object means "no events" (the field is optional before
 * the backend ships it). A row without a usable `type` or `timestamp` is
 * skipped; every other row survives with its strings trimmed (blank → null).
 */
export function readPauseResumeEvents(value: unknown): SlaPauseResumeEvent[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const events: SlaPauseResumeEvent[] = [];
    for (const raw of value) {
        if (!raw || typeof raw !== "object") {
            continue;
        }
        const row = raw as Record<string, unknown>;
        const type = nonEmptyString(row.type);
        const timestamp = finiteNumber(row.timestamp);
        if (!type || timestamp === null) {
            continue;
        }
        events.push({
            type,
            owner: nonEmptyString(row.owner),
            source: nonEmptyString(row.source),
            timestamp,
            caseStatus: nonEmptyString(row.caseStatus),
            unitStatus: nonEmptyString(row.unitStatus),
            unitId: nonEmptyString(row.unitId)
        });
    }
    return events;
}

// NOTE: there is deliberately no scope filter here. Every scope's payload is
// already the flag history the backend publishes for that record (see the
// header): `SOPCase.pauseResume` = the CASE flag history, `SOPUnit.pauseResume`
// = backend-filtered to that unit. Real rows carry no `unitId` (verified), and a
// unit action still sets the case flag, so filtering by `unitId` would both
// match nothing and drop rows that legitimately move the case flag.

/**
 * Case-CLOCK events for decision 2B: rows whose `unitStatus` is null/absent.
 * These are the case-wide actions (A Pause Case, C Resume Case, BG1 customer
 * reply, BG3 close, BG4 cancel). Rows with `unitStatus != null` are unit-scoped
 * (B/D/BG2) — they change the case FLAG (state) but must not deduct case TIME.
 *
 * NOTE: this is NOT `unitId` filtering (rows have no `unitId`); `unitStatus` is
 * the marker the backend puts on unit-scoped rows, verified on staging.
 */
export function readCaseWideSlaEvents(events: readonly SlaPauseResumeEvent[]): SlaPauseResumeEvent[] {
    return events.filter((event) => nonEmptyString(event.unitStatus) === null);
}

/**
 * The newest event by `timestamp`. Equal timestamps go to the LATER element of
 * the array (the order the server appends in), never the earlier one.
 */
export function latestSlaEvent(events: readonly SlaPauseResumeEvent[]): SlaPauseResumeEvent | null {
    let latest: SlaPauseResumeEvent | null = null;
    for (const event of events) {
        if (!latest || event.timestamp >= latest.timestamp) {
            latest = event;
        }
    }
    return latest;
}

/** What the badge shows: paused, by whom, since when (the newest pause event). */
export interface SlaPauseState {
    paused: boolean;
    /** `owner` of the newest event when paused, else null. */
    owner: string | null;
    /** Epoch ms of the newest pause event (seconds × 1000) when paused, else null. */
    sinceMs: number | null;
}

/** Paused now ⇔ the newest event is a pause. Unknown `type` is not a pause. */
export function readSlaPauseState(events: readonly SlaPauseResumeEvent[]): SlaPauseState {
    const latest = latestSlaEvent(events);
    if (!latest || latest.type.toLowerCase() !== "pause") {
        return { paused: false, owner: null, sinceMs: null };
    }
    return {
        paused: true,
        owner: latest.owner,
        sinceMs: Number.isFinite(latest.timestamp) ? latest.timestamp * 1000 : null
    };
}

/** Paused now ⇔ the newest event is a pause. Unknown `type` is not a pause. */
export function readSlaPaused(events: readonly SlaPauseResumeEvent[]): boolean {
    return readSlaPauseState(events).paused;
}

export function nextSlaAction(paused: boolean): SlaPauseResumeAction {
    return paused ? "resume" : "pause";
}

/**
 * Build the mutation input for a scope.
 *
 * Case scope has NO `unitId` key at all (not `undefined`, not `""` — the
 * GraphQL mapper strips empty values, and the server reads a unit-less action
 * as the case-level one). A scope that named a unit but left it blank is
 * invalid rather than silently widened to the whole case.
 */
export function buildSlaEventInput(scope: {
    caseId?: string | null;
    unitId?: string | null;
}): CaseSlaEventInput | null {
    const caseId = nonEmptyString(scope.caseId);
    if (!caseId) {
        return null;
    }
    const rawUnitId = scope.unitId;
    const unitId = nonEmptyString(rawUnitId);
    if (rawUnitId !== undefined && rawUnitId !== null && unitId === null) {
        return null;
    }
    return unitId ? { caseId, unitId } : { caseId };
}

/** The pending key of a scope: `"case"` or the trimmed unit id. */
export function slaScopeKey(scope: SlaScope): string {
    return nonEmptyString(scope.unitId) ?? "case";
}

/**
 * May the buttons be shown on this case? UI convenience only — the server stays
 * the refuser and its message is shown in the toast. False for a missing SOP, a
 * draft, and a closed/cancelled case (history is still displayed).
 */
export function canToggleSlaOnCase(
    sop: Pick<CaseSop, "statusId" | "caseVersion"> | undefined | null
): boolean {
    if (!sop) {
        return false;
    }
    if (sop.caseVersion === "draft") {
        return false;
    }
    const statusId = nonEmptyString(sop.statusId) ?? "";
    return !TERMINAL_SLA_CASE_STATUSES.includes(statusId);
}

/**
 * Is a fulfilled mutation response a failure?
 *
 * `readEnvelopeStatus` classifies `"failure"` conclusively and everything it
 * does not recognise as `"unknown"` — which includes HTTP-style codes like
 * `"401"`. `"unknown"` cannot be treated as success when the visible effect is
 * "SLA is now paused", so a numeric status ≥ 400 is failed here. An omitted
 * status / `-1` stays ok (endpoints that do not echo `status`).
 */
export function readSlaMutationOutcome(response: unknown): "ok" | "failed" {
    const envelope = (response !== null && typeof response === "object"
        ? response
        : null) as EnvelopeLike | null;
    const outcome = readEnvelopeStatus(envelope?.status);
    if (outcome === "failure") {
        return "failed";
    }
    if (outcome === "success") {
        return "ok";
    }
    const status = envelope?.status;
    const numeric = typeof status === "number"
        ? status
        : typeof status === "string" && status.trim() !== ""
            ? Number(status)
            : Number.NaN;
    if (Number.isFinite(numeric) && numeric >= 400) {
        return "failed";
    }
    return "ok";
}

/** `msg` first (the sentence), then `desc` (the detail) when it adds something. */
const envelopeSentence = (value: unknown): string => {
    if (!value || typeof value !== "object") {
        return "";
    }
    const envelope = value as { msg?: unknown; message?: unknown; desc?: unknown };
    const head = nonEmptyString(envelope.msg) ?? nonEmptyString(envelope.message) ?? "";
    const desc = nonEmptyString(envelope.desc) ?? "";
    if (head && desc && desc !== head) {
        return `${head} — ${desc}`;
    }
    return head || desc;
};

/**
 * The server's own wording for a failure, when it gave one. Prefers the
 * response `msg` sentence (the previous resolver order put `desc` first and
 * lost the actionable sentence), then GraphQL errors, then `Error.message`.
 * `""` when nothing usable is there, so the caller's translated sentence stands.
 */
export function readSlaFailureMessage(error: unknown): string {
    if (error === null || error === undefined) {
        return "";
    }
    const direct = envelopeSentence(error);
    if (direct) {
        return direct;
    }
    const fromData = envelopeSentence((error as { data?: unknown } | null | undefined)?.data);
    if (fromData) {
        return fromData;
    }
    const graphql = readGraphQLErrorMessage(error).trim();
    if (graphql) {
        return graphql;
    }
    if (error instanceof Error && error.message.trim() !== "") {
        return error.message.trim();
    }
    const fallback = readMutationError(error).trim();
    return fallback === "[object Object]" || fallback === "undefined" ? "" : fallback;
}

/**
 * A `pauseResume.timestamp` (Unix SECONDS) as a locale date-time string.
 * Invalid input → `""`. The `× 1000` conversion lives here and nowhere else.
 */
export function formatSlaEventTime(timestampSeconds: unknown, language: string): string {
    const seconds = finiteNumber(timestampSeconds);
    if (seconds === null) {
        return "";
    }
    const date = new Date(seconds * 1000);
    if (Number.isNaN(date.getTime())) {
        return "";
    }
    const locale = language === "th" ? "th-TH" : language === "cn" ? "zh-CN" : "en-GB";
    try {
        return new Intl.DateTimeFormat(locale, {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).format(date);
    } catch {
        return date.toISOString();
    }
}

/** Known source → translated label; unknown source → the raw trimmed code; blank → `""`. */
export function resolveSlaEventSource(
    source: string | null | undefined,
    translate: SlaTranslate
): string {
    const trimmed = nonEmptyString(source);
    if (!trimmed) {
        return "";
    }
    const key = SLA_EVENT_SOURCE_KEYS[trimmed] ?? SLA_EVENT_SOURCE_KEYS[trimmed.toLowerCase()];
    return key ? translate(key) : trimmed;
}

/** Status code label from the existing case-status catalog; unknown code stays the code. */
export function resolveSlaStatusLabel(
    code: string | null | undefined,
    language: string
): string {
    const trimmed = nonEmptyString(code);
    if (!trimmed) {
        return "";
    }
    const label = statusIdToStatusTitle(trimmed, language);
    return typeof label === "string" && label.trim() !== "" ? label : trimmed;
}

/** Toast wording for a toggle result — one formatter so every surface agrees. */
export function formatSlaToggleToast(
    result: SlaToggleResult,
    translate: SlaTranslate,
    targetLabel: string
): { type: "success" | "error"; message: string } {
    if (result.ok) {
        const key = result.action === "pause"
            ? "case.sla.toast.pause_success"
            : "case.sla.toast.resume_success";
        return { type: "success", message: translate(key, { target: targetLabel }) };
    }
    const key = result.action === "pause"
        ? "case.sla.toast.pause_fail"
        : "case.sla.toast.resume_fail";
    const base = translate(key, { target: targetLabel });
    const detail = result.message.trim();
    return { type: "error", message: detail ? `${base}: ${detail}` : base };
}
