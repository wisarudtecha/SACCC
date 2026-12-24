# Case & Unit SLA Pause/Resume Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a dispatcher pause and resume the SLA clock of a Case or of one assigned Unit (one unit-on-this-case assignment), and show the pause/resume state **as part of the SOP** (Option D: pause-aware step times, breakdown on the step's time badge), with **the frontend deducting paused time itself** — the backend does not.

**Architecture:** Two GraphQL mutations (`CaseSlaEvent.PauseCaseSlaEvent` / `ResumeCaseSlaEvent`, input `CaseSlaEventInput { caseId, unitId? }`) mapped in `dispatchQueries.ts` onto REST-shaped `/case/sla/*` keys, served through `dispatch.ts`. Framework-free modules own all rules: `slaPauseResume.ts` (read/scope/derive paused/payload/envelope/toasts) and `slaPauseAccounting.ts` (pair events into intervals, clip them to each SOP step window, compute paused ms / effective duration / frozen remaining). `mapSopToOrderedProgress` attaches the accounting to each `ProgressSteps` row; the two SOP steppers and their SLA helpers read the adjusted fields. Pause/Resume buttons sit on the SOP's current step; history is a breakdown popover on the step's time label.

**Tech Stack:** React 19 + TypeScript (strict), RTK Query (`baseApi.injectEndpoints`, `hybridBaseQuery` + `GQL_MAP`), Tailwind v4, Vitest (`environment: "node"` default; `// @vitest-environment jsdom` + `createRoot`/`act` for components — no Testing Library in this repo).

**Spec:** the requirement sent 2026-12-23 + clarification answers:

| Question | Answer |
|---|---|
| Scope of `pauseResume` | `SOPCase.pauseResume` carries **all** events (case + every unit); unit events carry `unitId`. Case-level events have no `unitId`. |
| Permission | `case.assign` (one constant `SLA_PAUSE_PERMISSION`). |
| Display (decided 2026-12-23) | **Option D — pause-aware step time**, integrated with the SOP, no standalone section below the card, no separate timeline block. Chosen from `2026-12-23-sla-pause-resume-display-options.md`. |
| Who deducts paused time | **Frontend.** Backend's `slaTimelines.duration` includes paused time; the FE must subtract paused time from every SOP time it shows or compares. |
| Surfaces | Case SOP stepper (`CaseCard`), unit SOP stepper in `OfficerDataModal`, the same SOP steppers in `OverviewTab` (both), officer chips + `singleAssignOfficer` picker row as compact **badge + button** (no SOP there; picker badge opens the breakdown popover). |
| Paused state | Newest event in the scope's list (`type === "pause"`). No separate flag. |
| `timestamp` | Unix **seconds** (sample `1797915847` ≈ 2026-12-22); convert in one function. |

## Global Constraints

- **Backend owns SLA transitions; the FRONTEND owns the pause arithmetic.** One click = one request: case scope `{ caseId }` only (server cascades to every unit on that case); unit scope `{ caseId, unitId }`. No optimistic UI — a re-read of `SOPCase` / `SOPUnit` is the truth.
- **One accounting module.** Every pause-interval pairing, clipping and deduction lives in `slaPauseAccounting.ts` (pure, no React). Components never do their own interval arithmetic; they read fields attached to `ProgressSteps` by `mapSopToOrderedProgress`.
- **Never deduct twice.** If Task 0 shows the server's `slaTimelines.duration` already excludes paused time for some status, that status' `effectiveDurationSeconds` equals the server value (record the finding and adjust the mapping's rule in one place). Timestamp-derived numbers (actual duration, countdown, due date, elapsed) always subtract paused time.
- **Scope rules (exactly these):** case scope = events with no `unitId`; unit scope = events whose `unitId` matches. Other units' pauses must never reduce this unit's times.
- **Unpaired events:** duplicate `pause` while paused ignored; `resume` while running ignored; a pause with no resume is clipped at the window end (`now` for the current step) and never counts beyond it.
- **A pause spanning a step boundary is split at that boundary** — each step's window takes only the part inside it. No whole-pause attribution to the starting step.
- **Additive only:** `ProgressSteps` fields, `mapSopToOrderedProgress` options, `CompactCountdownTimer` / `TimeBadge` props and stepper props are all optional — both components are also used by `src/cms/components/crm/request/inventoryViewRequest.tsx`, and `mapHistoryToOrderedProgress` / `mapSopToSimpleProgress` keep producing steps with no pause info (treated as zero pause).
- **Refresh is unconditional.** Call `refetch()` + `triggerRefetchUnit()` in `finally` after the request leaves the browser; success comes from `readSlaMutationOutcome(response)` (envelope + HTTP-style ≥400), never from `.unwrap()` alone.
- **Unknown renders raw** (`source`, status codes); missing/null `pauseResume` = no pause (numbers unchanged), not an error.
- **i18n:** new keys in all three `public/i18n/{en,th,cn}.json` spliced at unique text anchors (never re-serialise a catalog), verified by a catalog coverage test; never `t(k) || "fallback"`.
- **One payload builder** (`buildSlaEventInput`); case scope omits the `unitId` key entirely.
- **No component declared inside another component body**; controls are real `<button>`s with translated accessible names and visible focus.
- **Not in scope:** `src/cms/components/assignOfficer/AssignOfficerModel.tsx` (deprecated), `src/cms/components/case/CaseTimelineSteps.tsx` (imported nowhere live), `src/cms/mocks/caseUnitPauseResumeCURL.sh` (owner's reference document — read only), a pause-aware redesign of `calculateTimelinesSLA` (used by history, not SOP).
- `npx tsc -b`, ESLint on touched files, and the **whole** `pnpm test` suite must be green before each commit (no CI, no hooks).

## Review Focus

1. **A pause that starts in one step and resumes in the next must be split, not placed wholly in either step.** The part before the step change stays in the old step; the rest counts against the new step. (Tasks 2, 6.)
2. **Violation must flip with the deduction.** A step whose raw `timeline.duration` exceeds its SLA but whose deducted duration does not must lose its red/violated state (and it must never be deducted below zero when the pause is longer than the recorded duration). (Tasks 2, 7.)
3. **The countdown and due date must freeze while paused, and continue with the remaining time after resume** — never keep ticking through the pause. (Tasks 2, 3, 7.)
4. **Stray and stray-free events:** duplicate pause, resume without pause, an open pause at the current step, a pause whose `unitId` is another unit, and an event list with malformed rows must all leave the numbers either correct or unchanged — never NaN, never negative, never another unit's pause. (Tasks 1, 2.)
5. **Shared components stay backward-compatible:** `CompactCountdownTimer` and `TimeBadge` keep their current behaviour when the new props are absent (used by inventory requests); `mapHistoryToOrderedProgress` steps have no `pause` field and render as today. (Task 7.)
6. **`OverviewTab` and `CaseCard` both map the case SOP the same way** — the deduction must be identical in both, and the unit SOP inside `OfficerDataModal` must use the unit's own events, not the case-level ones. (Task 6.)

---

### Task 0: Confirm the remote contract before mapping (gate)

What the mock says but nothing has verified live (staging and QA answered **HTTP 530** on 2026-12-23; `metthier` host is a different schema without `Dispatch.SOPCase/SOPUnit`):

- mutation root `CaseSlaEvent`, fields `PauseCaseSlaEvent` / `ResumeCaseSlaEvent`, input `CaseSlaEventInput!` with `caseId` (+ `unitId` optional);
- `data.pauseResume` rows: `type, owner, source, timestamp, caseStatus, unitStatus, unitId`;
- `timestamp` unit, `source` vocabulary, status-code vocabulary;
- **new for Option D:** what `slaTimelines[].duration` measures and whether it is in seconds; whether it includes paused time (the requirement says it does) for case **and** unit SOP payloads; whether `slaTimelines[].createdAt` is the time the status was **entered**; whether a case-level pause cascade also emits unit-level events with `unitId`;
- whether a step can complete while a pause is open (pause event at S003, resume at S004 in the sample) and what `unitStatus` is on unit events.

**Files:** none modified; captured payloads (no tokens) go to a NEW file `src/cms/mocks/slaPauseResumePayloads.json`.

- [ ] **Step 1:** When a host answers, introspect `__schema` for the two field names and both input types (print `NON_NULL` wrappers; a hand-rolled printer that flattens them invents optional fields). Record host, HTTP status, date.
- [ ] **Step 2:** One authenticated `SOPCase` read + one `SOPUnit` read on a case with units; store the complete `pauseResume`, `slaTimelines`, `sop` nodes, `currentStage`, dates into the fixture.
- [ ] **Step 3:** One throwaway write cycle: pause case → read envelope + re-read `SOPCase`; resume case; pause one assigned unit with `{ caseId, unitId }` → confirm new row carries `unitId`, other units unchanged; resume it. Re-read `slaTimelines` before/after: compare `duration` with the `createdAt` gaps for a step that had a pause → record whether the server's duration already subtracts the pause (it must not, per requirement).
- [ ] **Step 4: Gate.** Rename mapping constants if names differ. If the server duration turns out to **exclude** pauses, record it and change `effectiveDurationSeconds` in Task 6 to not subtract for that scope (never deduct twice). If `unitId` is absent from unit rows or unit SOP payloads do not carry the unit's events separately, stop and re-confirm the display design before Tasks 6–9.

---

### Task 1: Types + SLA event rules

**Files:** modify `src/cms/types/dispatch.ts`; create `src/cms/components/case/slaPauseResume.ts`; test `src/cms/components/case/slaPauseResume.test.ts` (fixture from Task 0).

**Interfaces:**

```ts
// src/cms/types/dispatch.ts
export type SlaPauseResumeAction = "pause" | "resume";
export interface SlaPauseResumeEvent {
    type: string;            // "pause" | "resume"; unknown kept raw
    owner: string | null;
    source: string | null;
    timestamp: number;       // Unix SECONDS
    caseStatus: string | null;
    unitStatus: string | null;
    unitId?: string | null;  // absent/null on case-level events
}
export interface CaseSlaEventInput { caseId: string; unitId?: string; }
export interface CaseSop { /* … */ pauseResume?: SlaPauseResumeEvent[] | null; }
```

```ts
// src/cms/components/case/slaPauseResume.ts
export const SLA_PAUSE_PERMISSION = "case.assign";
export const SLA_EVENT_SOURCE_KEYS: Readonly<Record<string, string>>;
export const TERMINAL_SLA_CASE_STATUSES: readonly string[];
export type SlaScope = { unitId?: string | null };
export type SlaTarget = "case" | "unit";
export type SlaTranslate = (key: string, params?: Record<string, string | number>) => string;
export type SlaToggleResult =
  | { ok: true; action: SlaPauseResumeAction; target: SlaTarget; unitId: string | null }
  | { ok: false; action: SlaPauseResumeAction; target: SlaTarget; unitId: string | null;
      reason: "invalid-payload" | "rejected" | "request"; message: string };

export function readPauseResumeEvents(value: unknown): SlaPauseResumeEvent[];
export function readCaseSlaEvents(events: readonly SlaPauseResumeEvent[]): SlaPauseResumeEvent[];
export function readUnitSlaEvents(events: readonly SlaPauseResumeEvent[], unitId: string): SlaPauseResumeEvent[];
export function readSopUnitSlaEvents(events: readonly SlaPauseResumeEvent[], unitId: string): SlaPauseResumeEvent[];
export function latestSlaEvent(events: readonly SlaPauseResumeEvent[]): SlaPauseResumeEvent | null;
export function readSlaPaused(events: readonly SlaPauseResumeEvent[]): boolean;
export function nextSlaAction(paused: boolean): SlaPauseResumeAction;
export function buildSlaEventInput(scope: { caseId?: string | null; unitId?: string | null }): CaseSlaEventInput | null;
export function slaScopeKey(scope: SlaScope): string;                // "case" or trimmed unitId
export function canToggleSlaOnCase(sop: Pick<CaseSop, "statusId" | "caseVersion"> | undefined): boolean;
export function readSlaMutationOutcome(response: unknown): "ok" | "failed";
export function readSlaFailureMessage(error: unknown): string;
export function formatSlaEventTime(timestampSeconds: unknown, language: string): string;
export function resolveSlaEventSource(source: string | null | undefined, translate: SlaTranslate): string;
export function resolveSlaStatusLabel(code: string | null | undefined, language: string): string;
export function formatSlaToggleToast(result: SlaToggleResult, translate: SlaTranslate, targetLabel: string)
  : { type: "success" | "error"; message: string };
```

Rules (one test each): non-array/garbage rows ignored while valid rows survive; blank `unitId` = case-level; `readUnitSlaEvents` strict by `unitId`; `readSopUnitSlaEvents` strict when any row is labelled, whole list when none is (already scoped); latest = max `timestamp`, tie → LATER array element; `readSlaPaused` = latest `type === "pause"`; `buildSlaEventInput` returns `{ caseId }` with `"unitId" in input === false`, unit scope requires both ids, invalid → `null`; `slaScopeKey`; `canToggleSlaOnCase` false for undefined/draft/terminal, and its terminal list asserted equal to `cancelAndCloseStatus` from `ui/status/status.tsx`; `readSlaMutationOutcome` — `"failure"` failed, `"success"` ok, `"unknown"` with finite numeric status ≥400 failed, other unknown (`-1`, `""`, absent) ok; `formatSlaEventTime` uses `Date(seconds * 1000)`, invalid → `""`; source map for `customer-reply | unit-event | pause-event | resume-event`, unknown raw, blank `""`; status label delegates to `statusIdToStatusTitle`; `readSlaFailureMessage` via `readMutationError`; toast formatter picks keys and appends `: message` only when present.

- [ ] Steps: types → failing tests → implement → PASS → `npx tsc -b`.

---

### Task 2: Pause accounting — intervals, step windows, deduction helpers

**Files:** create `src/cms/components/case/slaPauseAccounting.ts`; test `src/cms/components/case/slaPauseAccounting.test.ts`.

**Interfaces:**

```ts
export interface SlaPauseInterval {
  startMs: number;                 // pause event timestamp × 1000
  endMs: number | null;            // resume timestamp × 1000; null = still paused
  owner: string | null;
  source: string | null;
}
export interface SlaStepWindow {
  id: string;                      // ProgressSteps.id
  enterMs: number | null;          // when this step was entered
  leaveMs: number | null;          // next step's enterMs, or nowMs for the current/last step
}
export interface SlaPauseWindowSummary {
  pausedMs: number;                // clipped to [windowStartMs, windowEndMs], open interval clipped at windowEndMs
  closedMs: number;                // same but only intervals that ended
  openStartedAtMs: number | null;  // start of an open interval inside the window, else null
  intervals: SlaPauseInterval[];   // the clipped intervals (for the breakdown popover)
}
export interface SlaPauseStepInfo {
  own: SlaPauseWindowSummary;      // window [enterMs, leaveMs]  -> time spent in this step
  elapsed: SlaPauseWindowSummary;  // window [prev.enterMs, enterMs] -> the elapsed the steppers measure
  effectiveDurationSeconds?: number; // server timeline.duration − own.pausedMs/1000, clamped ≥ 0
}

export function toEpochMs(value: unknown): number | null;       // number (ms) or ISO string; invalid → null
export function toPauseIntervals(events: readonly SlaPauseResumeEvent[]): SlaPauseInterval[];
export function summarizeWindowPauses(
  intervals: readonly SlaPauseInterval[],
  windowStartMs: number | null,
  windowEndMs: number
): SlaPauseWindowSummary;
export function attributeStepPauses(
  intervals: readonly SlaPauseInterval[],
  windows: readonly SlaStepWindow[],
  options?: { serverDurationSecondsById?: Record<string, number>; serverAlreadyExcludesPauses?: boolean }
): Record<string, SlaPauseStepInfo>;
export interface SlaRemainingInput {
  startMs: number; slaMinutes: number;
  closedMs?: number;               // closed paused ms inside the window (before pauseStartedAtMs)
  pauseStartedAtMs?: number | null;
  nowMs: number;
}
export function effectiveElapsedMs(input: SlaRemainingInput): number;
export function remainingSlaMs(input: SlaRemainingInput): number;
export function effectiveDueAtMs(input: SlaRemainingInput): number;
```

Rules (one test each):

- `toPauseIntervals`: sorts ascending by timestamp, ties keep array order; `pause` when closed opens; second `pause` while open ignored; `resume` when idle ignored; pair closes; last open stays `endMs: null`; unknown `type` ignored; millisecond conversion exactly `timestamp * 1000`.
- `summarizeWindowPauses`: interval fully inside / partly before / partly after / spanning whole window / open interval clipped at `windowEndMs`; start before `windowStartMs` clipped; zero-length → 0; window with null start treats every interval start as inside; never negative; `intervals` are clipped copies.
- `attributeStepPauses`: windows built from `[prev.enter, this.enter]` for elapsed and `[enter, next.enter|now]` for own — the same interval is split across two steps (Review Focus 1); missing `enterMs` → zero summary; `effectiveDurationSeconds` = server − own.pausedMs/1000 clamped ≥0, undefined when no server duration; `serverAlreadyExcludesPauses: true` keeps the server value.
- `remainingSlaMs`: running (no open pause) = `slaMs − (now − start − closedMs)`; paused = frozen value computed at `pauseStartedAtMs` regardless of `now`; `effectiveDueAtMs` = `now + remaining`; `effectiveElapsedMs` clamped ≥0; `closedMs` larger than elapsed → remaining larger than SLA is allowed only up to SLA total? (test: never negative elapsed, never NaN).
- `toEpochMs`: accepts the number `mapSopToOrderedProgress` actually stores in `timeline.completedAt` despite its `string` type, and ISO strings; rejects garbage.

- [ ] Steps: failing tests → implement → PASS → `tsc -b`.

---

### Task 3: API layer — RTK mutations + GraphQL mapping

**Files:** modify `src/cms/store/api/dispatch.ts`, `src/cms/store/api/graphql/dispatchQueries.ts`; create `src/cms/store/api/graphql/dispatchSlaQueries.test.ts`.

```ts
// dispatch.ts — endpoint names are GLOBAL to baseApi; grep before adding
postPauseCaseSlaMutation: builder.mutation<ApiResponse<null>, CaseSlaEventInput>({
  query: (params) => ({ url: "/case/sla/pause-event", method: "POST", body: params }),
  invalidatesTags: ["Dispatch"],
}),
postResumeCaseSlaMutation: builder.mutation<ApiResponse<null>, CaseSlaEventInput>({
  query: (params) => ({ url: "/case/sla/resume-event", method: "POST", body: params }),
  invalidatesTags: ["Dispatch"],
}),
// exports: usePostPauseCaseSlaMutationMutation, usePostResumeCaseSlaMutationMutation
```
`dispatchQueries.ts` adds two **full literal** entries to `GQL_DISPATCH` (the text-reading validator cannot see a spread): `"/case/sla/pause-event"` → `{ operationName: "PauseCaseSlaEvent", root: "CaseSlaEvent", inputType: "CaseSlaEventInput!", fields: "status msg data desc", mutation: true }`, and `"/case/sla/resume-event"` → `ResumeCaseSlaEvent`.

Tests: `buildGraphQLQuery` output for both URLs; `{ caseId }` body keeps only `caseId`; `{ caseId, unitId }` keeps `unitId`; neither URL matches another `GQL_MAP` key (in particular `"/case/:id"` is single-segment). Then `node scripts/validate-gql-map.mjs <host>/graphql` against a same-host baseline when reachable (record host, entries, failures; if 530 record not run).

- [ ] Steps: test → FAIL → implement → PASS.

---

### Task 4: `useCaseSlaPauseResume` hook

**Files:** create `src/cms/components/case/useCaseSlaPauseResume.ts`; test `src/cms/components/case/useCaseSlaPauseResume.test.tsx` (jsdom, `createRoot`/`act`, mock `@/cms/store/api/dispatch`).

```ts
export interface UseCaseSlaPauseResumeOptions {
  caseId: string;
  /** Runs after the request left the browser, whatever the outcome (finally). */
  onChanged?: () => void | Promise<void>;
}
export interface UseCaseSlaPauseResumeResult {
  pendingKey: string | null;   // "case" | unitId while in flight, null when idle
  toggle: (scope: SlaScope, next: SlaPauseResumeAction) => Promise<SlaToggleResult>;
}
export function useCaseSlaPauseResume(options: UseCaseSlaPauseResumeOptions): UseCaseSlaPauseResumeResult;
```

Behaviour: invalid payload → `{ ok:false, reason:"invalid-payload", message:"" }` and **no request**; same scope while pending → ignored without sending; unit scope uses the pause vs resume mutation by `next`; success only from `readSlaMutationOutcome(response) === "ok"`; `.unwrap()` throw → `reason:"request"`, message from `readSlaFailureMessage`; rejected envelope → `reason:"rejected"`, message from `readEnvelopeMessage`; `onChanged` awaited in `finally` with `pendingKey` reset guaranteed.

Tests: payload for both scopes; `onChanged` called on success, rejected envelope and thrown request; `{ status: "401" }` → `ok:false, reason:"rejected"` and still refreshed; `pendingKey` during/after; blank `caseId` sends nothing.

- [ ] Steps: failing tests → implement → PASS.

---

### Task 5: i18n keys + catalog coverage test

**Files:** `public/i18n/{en,th,cn}.json`; test `src/cms/components/case/slaPauseResumeI18n.test.ts` (model on `src/cms/components/message-history/messageHistoryI18n.test.ts`).

Keys (23): `case.sla.title`, `case.sla.status.paused`, `case.sla.paused_since` (`โดย {owner} · {time}`), `case.sla.action.pause`, `case.sla.action.resume`, `case.sla.confirm.pause_title`, `case.sla.confirm.pause_detail`, `case.sla.confirm.resume_title`, `case.sla.confirm.resume_detail`, `case.sla.paused_duration` (`หยุด {duration}`), `case.sla.breakdown.title`, `case.sla.breakdown.open_end`, `case.sla.source.customer_reply`, `case.sla.source.unit_event`, `case.sla.source.pause_event`, `case.sla.source.resume_event`, `case.sla.target.case`, `case.sla.toast.pause_success`, `case.sla.toast.resume_success`, `case.sla.toast.pause_fail`, `case.sla.toast.resume_fail`, `case.sla.pending`, `case.assign_officer_modal.sla`.

Suggested Thai: paused "หยุด SLA ชั่วคราว", pause "หยุด SLA", resume "เริ่ม SLA ต่อ", paused_duration "หยุด {duration}", breakdown.title "ช่วงที่หยุด SLA", open_end "ยังไม่เริ่มต่อ", pending "กำลังดำเนินการ…".

- [ ] Splice a `"sla": { … }` block under the `case` object and the picker key under `assign_officer_modal` in each file using the file's own line ending; `JSON.parse` before writing; re-read and print any unresolved key. `git diff --stat public/i18n` must show additions only (no re-serialised whole file).
- [ ] Test scans `slaPauseResume.ts`, the new SLA components and `singleAssignOfficer.tsx` for `case.sla.` / `case.assign_officer_modal.sla` literals (including `SLA_EVENT_SOURCE_KEYS`), asserts each resolves in all three catalogs and that the `case.sla` key sets match across languages.

---

### Task 6: Pause-aware SOP mapping (`mapSopToOrderedProgress`)

**Files:** modify `src/cms/components/case/sopStepTranForm.tsx`; test `src/cms/components/case/sopStepTranForm.pause.test.ts`; update callers `OfficerDataModal.tsx` (pass unit scope).

**Interfaces:**

```ts
// ProgressSteps (all new fields optional so every existing producer still type-checks)
export interface SlaPauseStepInfo { own: SlaPauseWindowSummary; elapsed: SlaPauseWindowSummary; effectiveDurationSeconds?: number }
export interface ProgressSteps { /* …existing… */ pause?: SlaPauseStepInfo; }

export function mapSopToOrderedProgress(
  sopData: CaseSop,
  language: string,
  options?: { unitId?: string | null; nowMs?: number }
): ProgressSteps[];
```

Behaviour:

- Build steps exactly as today. Then read `events = readPauseResumeEvents(sopData.pauseResume)`; scope = `options?.unitId ? readSopUnitSlaEvents(events, options.unitId) : readCaseSlaEvents(events)`; `intervals = toPauseIntervals(scopeEvents)`; `nowMs = options?.nowMs ?? Date.now()`.
- Windows from the mapped steps: `enterMs_i = toEpochMs(step_i.timeline?.completedAt)` (remember the mapping stores epoch ms there although the type says string); `leaveMs_i = enterMs_{i+1}` when the next step has one, else `nowMs` for the current/last step with an entry time, else `null`. Build `SlaStepWindow[]` and call `attributeStepPauses` with each step's server `timeline.duration` as `serverDurationSecondsById`.
- Attach `step.pause`. No `pauseResume` / no events → every step gets zero summaries and `effectiveDurationSeconds === timeline.duration` (assert equality so existing numbers are unchanged).
- `mapSopToSimpleProgress`, `mapHistoryToOrderedProgress`, `buildProgressLanes` keep working untouched (no `pause` field).
- Callers: `OfficerDataModal` passes `{ unitId: officer.unit.unitId }`; `sopCard.tsx` and `OverviewTab` keep the case-scope default and pass `language`.

Tests: case scope ignores unit-labelled events; unit scope splits; a pause before the last step change splits across two steps (Review Focus 1); server duration deducts `own.pausedMs`; raw-overdue becomes effective-under-SLA; invalid `timeline.completedAt` yields zero pause for that step; no events → identical output to today's mapping (snapshot-ish assertion on numbers).

- [ ] Steps: failing tests → implement → PASS; run the existing `sopStepTranForm` callers' tests.

---

### Task 7: Make every SOP SLA display pause-aware (Option D core)

**Files:** modify `src/cms/components/case/sopStepTranForm.tsx` (`isSlaViolated`, `getTimeDifference`), `src/cms/components/case/activityTimeline/caseActivityTimeline.tsx`, `.../officerActivityTimeline.tsx`, `.../sumaryUnitProgress.tsx`, `src/cms/components/Sla/Sla.tsx` (`StepCircle`, `TimeBadge`), `src/cms/components/countDownSla/countDownSla.tsx`; tests `src/cms/components/case/sopStepTranForm.pause.test.ts` extends from Task 6 and `src/cms/components/countDownSla/countDownSla.test.ts` (or a pure test of `remainingSlaMs` + a small jsdom render).

Rules (each a test):

- `isSlaViolated(step)`: uses `step.pause?.effectiveDurationSeconds ?? step.timeline?.duration` against `sla * 60`; step without pause unchanged.
- `getTimeDifference(from, to)`: `elapsed = (to.enter − from.enter) − (to.pause?.elapsed.pausedMs ?? 0)`, clamped ≥ 0; unchanged when no pause; still `""` when either timestamp is missing.
- `StepCircle` and `officerActivityTimeline.calculateSlaPerformance`: same deduction `(to.enter − prev.enter) − to.pause.elapsed.pausedMs`, clamped ≥ 0.
- `ProgressSummary`: `step.timeline.duration` → `step.pause?.effectiveDurationSeconds ?? step.timeline?.duration`; for its running-step branch subtract the current step's `pause.own.pausedMs`; leave the pre-existing `Date.now() + startTime` expression untouched (flagged, not our bug) — comment it.
- **Countdown / due date:** the measured window always starts at `currentStep`'s entry and ends at deadline: due = `start + sla*60000 + currentStep.pause.own.pausedMs` (both `formatDueDate` in `caseActivityTimeline` and the "due" line in `officerActivityTimeline`); the running countdown uses `currentStep.pause.own.closedMs` + `currentStep.pause.own.openStartedAtMs` via the new optional props:
  ```ts
  // CompactCountdownTimer — optional, absent = exact current behaviour
  pausedBeforeMs?: number;          // closed paused ms inside the window
  pauseStartedAtMs?: number | null; // open pause start inside the window
  ```
  Implementation: remaining computed each tick with `remainingSlaMs({ startMs: Date(createdAt).getTime(), slaMinutes: sla, closedMs: pausedBeforeMs, pauseStartedAtMs, nowMs: Date.now() })`; while paused the value is frozen (no visual change per tick); overdue when remaining ≤ 0. `targetTime` is unused today — do not start using it.
- `TimeBadge` unchanged (it just calls `getTimeDifference`).

Tests: paused step raw-overdue flips to not-violated once deducted; countdown remaining is constant while paused across simulated `nowMs` values and continues from the same remainder after resume; due date shifts by the paused ms; inventory-request callers (no new props) render identically to before (assert `remainingSlaMs` with `closedMs`/`pauseStartedAtMs` undefined equals the old formula).

- [ ] Steps: failing tests → implement → PASS; `npx tsc -b`; grep `inventoryViewRequest.tsx` compile.

---

### Task 8: Option D UI — pause badge, deducted-time label, breakdown popover, button on the current step

**Files:** create `src/cms/components/case/SlaPauseToggleButton.tsx` (button + `ConfirmationModal` from `./modal/ConfirmationModal`), `src/cms/components/case/SlaPauseBreakdown.tsx` (click-toggled popover body used by both steppers and the picker; no hover-only, keyboard/`Escape` closable); modify `caseActivityTimeline.tsx`, `officerActivityTimeline.tsx`, `sopCard.tsx`, `CaseDetailView.tsx`, `OfficerDataModal.tsx`, `OverviewTab.tsx`; tests: `SlaPauseToggleButton.test.tsx`, extend stepper/option tests as pure + jsdom where feasible.

**Interfaces:**

```ts
// SlaPauseToggleButton.tsx
export function SlaPauseToggleButton(props: {
  paused: boolean; pending: boolean; disabled?: boolean;
  targetLabel: string; size?: "xs" | "sm" | "xxs";
  onConfirm: (next: SlaPauseResumeAction) => void;
}): JSX.Element;

// SlaPauseBreakdown.tsx — renders clipped intervals (newest last or first, choose one and test it)
export function SlaPauseBreakdown(props: {
  label: string | number;                 // e.g. paused duration text "หยุด 2 นาที"
  intervals: readonly SlaPauseInterval[];
  scope: "case" | "unit";
}): JSX.Element | null;                   // null when intervals.length === 0
```
`SlaPauseBreakdown` shows a button (or inline label when not clickable? keep a button when intervals exist) with `aria-expanded`; panel lists each interval: pause start time, end time or `t("case.sla.breakdown.open_end")`, duration (`formatDuration`), `owner` raw, `resolveSlaEventSource(source, t)`. Uses `formatSlaEventTime` for times.

**Option D presentation in the two steppers (optional props, default off):**

```ts
// on ProgressStepPreviewProps / ProgressStepPreviewUnit props
slaControls?: {
  eventLabel?: { caseId?: string };          // not needed; label built by caller
  canManage: boolean;
  pending: boolean;                          // this scope's request in flight
  paused: boolean;                           // scope paused (newest event) — must match the mapping's view
  pausedOwner?: string | null;
  pausedSinceMs?: number | null;             // open pause start (from intervals), for the "หยุดโดย …" label
  onToggle: (next: SlaPauseResumeAction) => void;
};
```

- **Case stepper (`caseActivityTimeline.tsx`):** current step:
  - paused → its circle uses the paused style; under the title: `t("case.sla.status.paused")` badge + `t("case.sla.paused_since", { owner, time })`; countdown rendered via `CompactCountdownTimer` with pause props (frozen); `SlaPauseToggleButton` with "Resume SLA".
  - running → `SlaPauseToggleButton` ("Pause SLA") beside the countdown / next to the current step title; countdown pause props with `closedMs`/none.
  - completed steps with `step.pause.own.pausedMs > 0`: below the existing time line show `<SlaPauseBreakdown label={t("case.sla.paused_duration", { duration })} intervals={step.pause.own.intervals} scope="case" />` — the "paused 5 min" suffix of Option D, click → breakdown. No standalone list anywhere.
  - `canManage` false (no permission) or draft/terminal → no toggle button, but badges/breakdown still render.
  - `OverviewTab` passes the same props to `ProgressStepPreview` (derived from its own `sopData` + `permissions`), so both SOP surfaces behave identically; `OverviewTab` has no `addToast` — use its own `useToast` + `<ToastContainer>` conditional render like the picker, or pass `onToggle` handled by a small hook instance there.
- **Unit stepper (`officerActivityTimeline.tsx`):** same rules in its vertical layout: paused/running badge + button in the left column/right of the current step; completed steps with pause show the `paused_duration` breakdown under the existing `SLA / actual / overdue` lines (the latter already use the deducted elapsed from Task 7); paused state freezes its countdown.
- **`sopCard.tsx` (CaseCard):** renders `<ProgressStepPreview progressSteps={progressSteps} slaControls={…} />`; `CaseDetailView` already owns `sopData`, `permissions`, `addToast`, `useCaseSlaPauseResume`. Pass a stable `useCallback` `handleSlaToggle(scope, next, targetLabel)` that calls the hook and reports with `formatSlaToggleToast`; use `canToggleSlaOnCase(sopData?.data)` and `SLA_PAUSE_PERMISSION`. `sopCard.tsx` `mapSopToOrderedProgress` call stays case-scope.
- **`OfficerDataModal.tsx`:** maps `officer.Sop` with `{ unitId: officer.unit.unitId }`, derives paused/intervals from that unit's events, passes `slaControls` with unit scope; unit pending key is `officer.unit.unitId`. `CaseDetailView` passes the callbacks/permission/pending down.
- **`OverviewTab.tsx`:** maps as today (case scope); renders the same `slaControls` on both `ProgressStepPreview` and `ProgressStepPreviewUnit` (the unit block there uses the case steps it already had).

Tests: jsdom render of each stepper's default (no `slaControls`/no pause fields) equals existing output; paused current step shows frozen countdown + "Resume SLA" label; running shows "Pause SLA"; `canManage:false` hides buttons; confirming the toggle calls `onToggle("pause" | "resume")`; breakdown opens on click and shows each interval with open-end text; unknown source shows raw; `StepCircle`/`TimeBadge` untouched defaults.

- [ ] Steps: tests → FAIL → implement → PASS; `npx tsc -b`; ESLint.

---

### Task 9: Compact surfaces — officer chip + `OfficerDataModal` wiring + assignment picker

**Files:** modify `CaseDetailView.tsx` (`OfficerItem` / `AssignedOfficers`), `OfficerDataModal.tsx`, `singleAssignOfficer.tsx`, `singleAssignOfficer.test.tsx`.

- **Officer chip (`OfficerItem` in `CaseDetailView.tsx`):** compact per unit — paused badge when `readSlaPaused(readSopUnitSlaEvents(readPauseResumeEvents(officer.Sop?.pauseResume), officer.unit.unitId))`; `SlaPauseToggleButton` size `xxs` next to dispatch/cancel gated by `canManageSla = permissions.hasPermission(SLA_PAUSE_PERMISSION) && canToggleSlaOnCase(sopData?.data)`; pending = `sla.pendingKey === officer.unit.unitId`; new optional props `onSlaToggle?`, `slaPending?`, `canManageSla?` (all optional with defaults so other render paths compile). No history list on the chip (history lives in `OfficerDataModal`'s SOP).
- **`OfficerItem` click** still opens `OfficerDataModal` (existing permission `case.view_timeline`).
- **`OfficerDataModal`:** receives optional `canManageSla?`, `slaPending?`, `onSlaToggle?`; renders the Step 8 unit stepper with `slaControls` (unit scope). Its existing `ProgressStepPreviewUnit` is the same component — only add props.
- **`singleAssignOfficer.tsx` picker:** new optional props `canManageSla?: boolean` (host passes `permissions.hasPermission(SLA_PAUSE_PERMISSION)`) and `onSlaChanged?: () => void | Promise<void>` (host passes its SOP refetch). Inside: `const sla = useCaseSlaPauseResume({ caseId, onChanged: onSlaChanged })`, local `useToast()` + conditional `<ToastContainer>`. Trailing cell outside the existing grid (do not touch `officerColumns.ts` / `gridTemplateColumns`): header `t("case.assign_officer_modal.sla")` + per-row cell only when `canManageSla && isAssignedToCase`: paused badge + `SlaPauseToggleButton` + `SlaPauseBreakdown` (events = `readUnitSlaEvents(readPauseResumeEvents(caseData?.pauseResume), officer.unitId)`); controls `stopPropagation()` so the row's open-detail click still works. Unassigned rows: empty cell. Derives paused from those events.
- Hosts: `CaseDetailView` passes `canManageSla` and `onSlaChanged={async () => { await refetch(); await triggerRefetchUnit(); }}` to both `AssignOfficerModal` instances; `CasePanel` passes `canManageSla` and `onSlaChanged={refetchSop}`.

Tests (`singleAssignOfficer.test.tsx`): extend the existing `vi.mock("@/cms/store/api/dispatch", …)` with the two new mutation hooks; assigned row shows SLA control + paused badge when `pauseResume` has a newer case-scope? (unit) pause for that unit; unit-labelled event for another unit and case-level event do not mark it paused; confirm → pause mutation called with `{ caseId, unitId }` and `onSlaChanged` awaited; `canManageSla` false → no SLA header/cell; existing tests stay green.

- [ ] Steps: update mocks first → new tests → FAIL → implement → PASS.

---

### Task 10: Verification — suite, validator, browser smoke with numeric checks

- [ ] **Step 1:** `npx tsc -b`, ESLint on touched files, and the WHOLE `pnpm test` (new hooks/props touch shared components whose consumers' tests live elsewhere). Record counts.
- [ ] **Step 2:** `node scripts/validate-gql-map.mjs <staging graphql url>` when reachable; compare a same-host baseline captured in the same session; confirm neither new entry is among failures. If 530 → record not run.
- [ ] **Step 3: Browser smoke on staging.** Disposable case with one assigned unit + a second case sharing that unit.
  1. Open case → SOP shows "Pause SLA" on the current step (permission `case.assign`); no paused badge/label yet.
  2. Click Pause SLA → confirm → request body `{ input: { caseId } }` only; re-read `SOPCase.pauseResume`; the current step now shows "หยุด SLA ชั่วคราว · โดย … · time", its countdown is frozen (two samples 3 s apart show the same remaining), the due date includes the paused time; completed steps unchanged.
  3. Pause one unit via its chip (or picker row) → body `{ caseId, unitId }`; only that unit's state changes; re-read `SOPUnit`; unit SOP in `OfficerDataModal` shows the unit's paused label/deduction; the other case sharing the unit is untouched.
  4. Resume both → countdown continues from the remaining time (no jump back), a completed step that had a pause shows "หยุด N วินาที/นาที" and its breakdown popover lists the interval with owner/source; `isSlaViolated` state recomputed after deduction (verify a step raw-over-SLA but under-SLA-after-deduction is not red).
  5. Check both `CaseCard` and `OverviewTab` steppers agree; picker row for an unassigned officer shows nothing; user without `case.assign` sees labels/breakdown but no buttons.
  6. Language th/en: all labels translated (no dotted keys on screen). Screenshots: case stepper paused, breakdown open, unit modal, picker row. Verify narrow viewport does not break the step row.
  7. Record captured payloads and what could not be exercised (host 530 → state so).

---

## Contract verification record (Task 0 — 2026-12-23)

Host introspected: `https://cc-bff-stg.one-sky.ai/graphql` (HTTP 200; earlier in the day both one-sky hosts answered 530). QA (`cc-bff-qa.one-sky.ai`) answers but does NOT expose the CaseSlaEvent types yet.

| Fact | Verified? | Evidence |
|---|---|---|
| `CaseSlaEvent.PauseCaseSlaEvent` / `ResumeCaseSlaEvent` | **yes** | `mutationType.CaseSlaEvent -> CaseSlaEventMutation { PauseCaseSlaEvent(input: CaseSlaEventInput!): ApiResponse, ResumeCaseSlaEvent(input: CaseSlaEventInput!): ApiResponse }` |
| `CaseSlaEventInput` fields + nullability | **yes** | `{ caseId: String!, unitId: String }` (`unitId` nullable → omitted for the case action) |
| `Dispatch` roots the FE uses | **yes** | `Query.Dispatch -> DispatchQuery { SOPCase(input: GetIdInput!): ApiResponse, SOPUnit(input: GetSOPUnitInput!): ApiResponse }`; `GetSOPUnitInput { caseId: String!, unitId: String! }` |
| `ApiResponse` fields | **yes** | `{ status: String, msg: String, data: JSON, desc: String }` (so `pauseResume` lives inside the JSON scalar, not introspectable) |
| Anonymous response shape (401 envelope) | **yes** | both `SOPCase` and `PauseCaseSlaEvent` return HTTP 200 with `{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }` — why `readSlaMutationOutcome` promotes numeric ≥ 400 |
| `pauseResume` row keys incl. `unitId`; unit events from a case-level cascade | **not live-verified** | no authenticated staging session/token was available in this session; implemented from the confirmed requirement answers + sample, with a tolerant reader (`readPauseResumeEvents` / `readSopUnitSlaEvents`) |
| `timestamp` = seconds | **not live-verified** | sample `1797915847` ≈ 2026-12-22; conversion lives in one place (`formatSlaEventTime`, `toPauseIntervals`, `readSlaPauseState`) |
| `slaTimelines[].duration`: unit, window, pause inclusion | **confirmed by requester; not live-verified** | requester (2026-12-23): window = next `createdAt` − this `createdAt`; `createdAt` = status entry time; backend does NOT deduct pauses. `serverAlreadyExcludesPauses` is the one-line escape hatch if a live payload disagrees |
| `unitStatus` vocabulary = SOP node `config.action` | not needed for the chosen design (time-window clipping); labels fall back to the raw code | — |
| Validator (`scripts/validate-gql-map.mjs`) | **yes** | before: `353 entries / 34 failures`; after: `355 entries / 34 failures` on the same host; no `sla` entry among the failures (the 34 are pre-existing) |

**Assumptions confirmed by the requester on 2026-12-23** (no longer to re-confirm unless a live payload disagrees):

1. `slaTimelines[].duration` is seconds and INCLUDES paused time; the frontend deducts.
2. `slaTimelines[].createdAt` = status entry time; step window = next step's `createdAt` − this one.
3. Pause intervals are attributed to step windows by time clipping (split at a step boundary while paused).
4. A case-level cascade emits unit events with `unitId`.
5. OverviewTab's unit block keeps showing case-level pause state (it reuses the case steps it already had).

Still open (needs an authenticated staging call in Task 0's Step 2–3 when a session/token is available): the exact `pauseResume` row shape, timestamp unit, and whether the server duration really includes the pause. If any differs, only the one mapping/reader named above changes.

---

## Implementation & verification record (2026-12-23)

**Implemented (Tasks 0–9):**

- New: `src/cms/components/case/slaPauseResume.ts`, `slaPauseAccounting.ts`, `useCaseSlaPauseResume.ts`, `SlaPauseToggleButton.tsx`, `SlaPauseBreakdown.tsx`, `SlaPauseStepParts.tsx`
- Modified: `src/cms/types/dispatch.ts`, `src/cms/store/api/dispatch.ts`, `src/cms/store/api/graphql/dispatchQueries.ts`, `src/cms/components/case/sopStepTranForm.tsx`, `activityTimeline/caseActivityTimeline.tsx`, `activityTimeline/officerActivityTimeline.tsx`, `activityTimeline/sumaryUnitProgress.tsx`, `src/cms/components/Sla/Sla.tsx`, `src/cms/components/countDownSla/countDownSla.tsx`, `sopCard.tsx`, `CaseDetailView.tsx`, `OfficerDataModal.tsx`, `OverviewTab.tsx`, `CasePanel.tsx`, `src/cms/components/assignOfficer/singleAssignOfficer.tsx`
- i18n: 23 keys (`case.sla.*`, `case.assign_officer_modal.sla`) spliced into `public/i18n/{en,th,cn}.json` (additions only; `git diff --stat` = 39 lines per file)
- Tests added: `slaPauseResume.test.ts` (46), `slaPauseAccounting.test.ts` (22), `dispatchSlaQueries.test.ts` (6), `useCaseSlaPauseResume.test.tsx` (7), `slaPauseResumeI18n.test.ts` (3), `sopStepTranForm.pause.test.ts` (12), `countDownSla.test.tsx` (4), `SlaPauseUi.test.tsx` (10), `singleAssignOfficer.test.tsx` (+5 → 15)

**Deterministic gates:**

- `npx tsc -b` → exit 0
- `pnpm test` (whole suite) → 215 files, **2489 tests passed**
- ESLint on all touched/new files → no errors in the new modules/components; the remaining reported errors/warnings are pre-existing in touched files (`no-explicit-any` in `Sla.tsx`, `officerActivityTimeline.tsx`, `sopStepTranForm.tsx`; `rules-of-hooks` on the pre-existing `getTimeDifference` `useTranslation` call; missing `language` deps warnings in `sopCard.tsx` / `OfficerDataModal.tsx`)
- `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql` → `validated 355 GQL_MAP entries`, `FAIL - 34` (same 34 pre-existing failures as the 353-entry baseline; none of the new entries listed)

**Real-browser visual smoke (synthetic data, not staging):** a temporary Vite harness (deleted after the run) mounted `ProgressStepPreview` and `ProgressStepPreviewUnit` with synthetic paused steps and real CSS. Observed in Chromium: Thai labels render (`หยุด 2น.`, `หยุด SLA ชั่วคราว`, `หยุดโดย apiwat.rod · 23 ธ.ค. ...`, `เริ่ม SLA ต่อ`); breakdown opens by click with `⏸ 23 ธ.ค. 12:03 – 12:05 (2น.) · apiwat.jane · เหตุการณ์หยุด`, closes on Escape; the Resume button opens the confirmation dialog (`เริ่ม SLA ต่อสำหรับ เคส D261222-00007?`) and confirming calls the host `onToggle("resume")`. Screenshot: `docs/screen-capture/sla-pause-option-d-smoke-2026-12-23.png`.

**NOT verified (stated honestly):**

- The authenticated staging E2E (real `pauseResume` payload, pause → re-read → cascade to units, second case untouched): no authenticated session/token was available in this session and staging QA lacks the CaseSlaEvent types. Every such assertion in Task 0 Step 2–3 / Task 10 Step 3 remains unrun; the code paths are unit-tested with the agreed contract and synthetic data.
- `OverviewTab` / `CaseDetailView` / `OfficerDataModal` are compile-checked and covered through their pure rules + shared components, but no component test mounts those page-level components (none existed before).

### Follow-up fixes from review (2026-12-23, after the first commit)

1. **Duplicate paused state removed:** when a step (or officer chip) shows the "Paused {duration}" chip, the plain "SLA paused" badge is no longer rendered (`showPausedBadge={!hasVisiblePausedDuration(step)}`; `SlaPauseDeductedLabel` now exports `hasVisiblePausedDuration`). Picker row deduped the same way.
2. **Assigned Officer chip:** when paused, the chip shows the "Paused {duration}" breakdown chip (same component, `size="xxs"`) in place of "SLA paused"; `SlaPauseBreakdown` gained `size` whose `xxs|xs|sm` classes copy Button's padding/text (`ring-1`, not `border`) — measured equal height to the row's buttons (28px).
3. **Timeline connectors never break; Pause/Resume overlay the line:**
   - Unit vertical stepper: connector `flex-1 min-h-20` (+ `min-h-[170px]` when carrying the paused chip/controls) inside an `items-stretch` row; TimeBadge, countdown, paused chip, paused-by line and Pause/Resume button render as ONE centered overlay stack on the line (same place as Overdue). Measured: connectors [434,514] [546,716] [748,918] meet circles [402,434] [514,546] [716,748] [918,950].
   - Case mobile vertical stepper: connector `top-8 bottom-0` with row `pb-3` (was fixed `h-13` + `space-y-3`); measured continuous.
   - Case desktop horizontal stepper: overlays (TimeBadge, countdown, paused chip, controls) share one stack at the step's line junction; when any overlay band exists all step titles use one top margin (`mt-24`), measured equal title tops.
4. **OverviewTab is read-only:** all SLA controls wiring (hook, toasts, handlers, `slaControls` prop) removed from `OverviewTab.tsx`; the pause-aware step data (paused chips, deducted durations) still renders there because it comes from the mapping.

Verification after the fixes: `npx tsc -b` exit 0; whole `pnpm test` → 215 files / **2493 tests passed**; visual harness measured heights/rects and screenshots saved: `docs/screen-capture/sla-pause-fix-2026-12-23.png`, `...-chip-2026-12-23.png`, `...-mobile-2026-12-23.png`.

### Fix: confirmation dialog opened as a tiny illegible box (2026-12-23, reported after review)

- **Root cause (measured):** the stepper overlay stacks centred via Tailwind `-translate-x-1/2` / `-translate-y-1/2`. Tailwind v4 emits the CSS `translate` property, and a translated ancestor becomes the containing block for `position: fixed`; the confirmation `Modal` (`fixed inset-0`) therefore sized to the overlay stack's own box — `.modal` rect `[890,76,145,107]`, card `[890,-82,130,408]` (clipped text). Every ancestor reported `transform: none`; the white-box probe had missed `translate`.
- **Fix:** removed all translate/transform from the overlay stacks and centred with layout instead:
  - `[caseActivityTimeline.tsx](src/cms/components/case/activityTimeline/caseActivityTimeline.tsx)` desktop junction stack → `absolute top-1 left-0 w-0 z-20 flex flex-col items-center gap-1` (zero-width column, children overflow centred);
  - `[officerActivityTimeline.tsx](src/cms/components/case/activityTimeline/officerActivityTimeline.tsx)` connector stack → `absolute inset-0 z-20 flex flex-col items-center justify-center gap-1`;
  - `[SlaPauseToggleButton.tsx](src/cms/components/case/SlaPauseToggleButton.tsx)` keeps `ConfirmationModal` inline (a portal out of Radix dialogs would place it under `aria-hidden` / pointer-events lock and outside the focus trap) and documents why.
- **Verified in Chromium (temporary harness, measured):** Case page `.modal` `[0,0,1920,889]` (viewport), card `[736,357,448,176]` centred, confirm button is `elementFromPoint` hit; inside an `OfficerDataModal`-style Radix Dialog `.modal` equals the dialog content box `[513,130,894,630]`, card `[736,357,448,176]` centred, confirm clickable, title `เริ่ม SLA ต่อสำหรับ UNIT-IN-DIALOG?`. Screenshots: `docs/screen-capture/sla-modal-repro-2026-12-23.png` (before), `sla-modal-fixed-2026-12-23.png` (case page after), `sla-modal-fixed-in-dialog-2026-12-23.png` (in Radix dialog).
- **Regression tests:** `SlaPauseUi.test.tsx` opens the dialog from the toggle, the case stepper and the unit stepper, asserting the `.modal` has no `[class*="translate"]` / `[class*="transform"]` ancestor and renders inside the stepper tree.
- **Gates:** `npx tsc -b` exit 0; whole `pnpm test` → 215 files / **2497 tests passed**.

### Fix 2: dialog still covered by SuperTopbar and the Overdue pill — and real staging E2E (2026-12-23)

- **Cause (measured in the real app):** the dialog itself was viewport-sized after the translate fix, but it is a child of the stepper overlay stack (`absolute ... z-20`), which is a stacking context — so its own `z-99999` only competed inside level 20: the sticky SuperTopbar (`z-9999`) and the next step's overlay stack (`z-20`, containing the red Overdue pill, later in DOM) painted on top.
- **Fix in `[SlaPauseToggleButton.tsx](src/cms/components/case/SlaPauseToggleButton.tsx)`:** on click it checks `rootRef.current?.closest('[role="dialog"]')`.
  - Outside any dialog (case SOP stepper, officer chip): `createPortal(<div className="relative z-[200000] pointer-events-auto">` + ConfirmationModal `, document.body)` — above SuperTopbar (9999) and Radix dialogs (100000), viewport-sized.
  - Inside a Radix dialog (OfficerDataModal, assignment picker): stays inline — keeps the dialog's aria tree / focus trap / pointer-events; the dialog itself is already a high stacking context.
- **Tests (`SlaPauseUi.test.tsx`, now 15 tests):** toggle/stepper dialogs outside a dialog are portaled to body inside the `z-[200000]` wrapper; a `role="dialog"` wrapper keeps the modal inline; no translate/transform ancestor in any case.
- **Real staging E2E using the token the requester supplied (kept only in env; never written to a file or printed):**
  - Token claims: `empId, orgId, username, exp`; logged into the real app (localhost:5173 → staging BFF) with a synthetic profile built from those claims and the app's own permission strings.
  - Test case `D261218-00001` (status S003, unit UNIT-001, paused, Overdue pill visible, SuperTopbar visible):
    - case-level Resume dialog: `.modal` `[0,0,1920,889]`, card `[736,357,448,176]`, `elementFromPoint` at the SuperTopbar centre → modal backdrop, at the Overdue pill centre → inside the modal; parent `<div class="relative z-[200000] pointer-events-auto">`.
    - confirming Resume sent `ResumeCaseSlaEvent` with `variables.input = { caseId: "D261218-00001" }` (no `unitId` key), refetched `SOPCase`, toast `เริ่ม SLA ต่อของ เคส D261218-00001 แล้ว`, buttons switched to `หยุด SLA`.
    - confirming Pause sent `PauseCaseSlaEvent` `{ caseId: "D261218-00001" }`, toast `หยุด SLA ของ เคส D261218-00001 แล้ว`, state restored to paused (new events recorded by `watee.tha` with sources `resume-event` / `pause-event`, caseStatus S003) — verified via API afterwards.
    - chip Resume dialog: viewport `[0,0,1920,889]`, title `เริ่ม SLA ต่อสำหรับ Responder 1 (UNIT-001)?`.
    - OfficerDataModal (Radix dialog `[512,44,896,800]`): its stepper dialog stays inline `[513,45,888,798]`, card `[733,357,448,176]`, confirm button is the `elementFromPoint` hit (clickable), title `เริ่ม SLA ต่อสำหรับ Responder 1?`.
  - Screenshots: `docs/screen-capture/sla-real-before-confirm-2026-12-23.png`, `sla-real-confirm-over-topbar-2026-12-23.png`, `sla-real-after-resume-2026-12-23.png`, `sla-real-after-pause-2026-12-23.png`.
- **Real payload observations:** `pauseResume` rows can be sparse (`{type, timestamp}` only on older rows — no owner/source/caseStatus/unitStatus), and `source` includes `case-cancel`; the tolerant reader handles both (unknown source renders raw). `SOPUnit.pauseResume` for UNIT-001 returned the case's rows unlabelled (no `unitId`), handled by `readSopUnitSlaEvents`' unlabelled-list rule. `slaTimelines[].duration` on staging appeared to equal the PREVIOUS→current gap (e.g. D261222-00007: S003 row createdAt 05:06:24, duration 339, while S001→S003 gap ≈340 and S003→S004 gap =186 = duration on the S004 row) — this differs from the earlier stated "next.createdAt − this.createdAt" window; flagged for confirmation before changing the deduction window.
- **Gates:** `npx tsc -b` exit 0; whole `pnpm test` → 215 files / **2498 tests passed**.

### Backend process alignment check + fixes (2026-12-23, after backend process table supplied)

Backend rules supplied: A Pause Case → case flag pause + all units pause; B Pause Unit → case flag pause + ONLY acting unit pause; C Resume Case → case flag resume + all units resume; D Resume Unit → case flag resume + ONLY acting unit resume. Background: customer reply = A; unit runs a workflow = D; case closed = C; case cancelled = C.

**Checked against real staging payloads with the requester's token (before its expiry):**
- Real `pauseResume` rows carry **NO `unitId`** anywhere — checked 15 rows of `D261222-00007`, 4 rows of `D261222-00009`, 8 rows of `D261218-00001`, in both `SOPCase` and `SOPUnit`. Old rows can be `{ type, timestamp }` only; a unit-scoped row is marked only by `unitStatus != null` (`caseStatus`/`unitStatus` are status codes, not ids).
- `SOPUnit.pauseResume` is already backend-scoped: e.g. `D261222-00007` `UNIT-002` list excluded `UNIT-001`'s unit-event rows and older pre-assignment customer-reply row, while keeping case-wide rows.
- API `ResumeCaseSlaEvent` with `{ caseId: "D261218-00001", unitId: "UNIT-001" }` appended ONE row `{ type: "resume", source: "resume-event", caseStatus: "S003", unitStatus: "S003", owner: "watee.tha" }` to both `SOPCase` and `SOPUnit`; `PauseCaseSlaEvent` with `{ caseId }` appended `{ type: "pause", source: "pause-event", caseStatus: "S003", unitStatus: null }` to both. So the **case flag** follows the newest row of `SOPCase.pauseResume` even when the action was unit-scoped (B/D), and each `SOPUnit` list is that unit's own flag history.
- Background source `case-cancel` observed in real rows (`D261222-00009`, `type: "resume"` → matches rule 4 C); `customer-reply` (rule 1 A) and `unit-event` (rule 2 D) observed too.

**Consistency verdict before this change**
- Consistent: mutation payloads (`{caseId}` case / `{caseId, unitId}` unit); case state from newest event; unit state from SOPUnit; background rows appear in payloads; attribution follows newest-row flag.
- **Inconsistent (fixed):**
  1. Code filtered scopes by `unitId` (`readCaseSlaEvents` rows with no `unitId`; `readUnitSlaEvents`/`readSopUnitSlaEvents` strict match) based on the earlier clarification that "unit events carry `unitId`". Real rows have no `unitId` → picker's strict unit filter returned `[]` always: assigned rows never showed paused state/paused chip and always showed the "Pause SLA" label, so a paused unit could not be resumed from the picker. If a `unitId` were ever added, the case filter would drop unit-action rows even though backend B/D set the case flag.
  2. Picker derived unit state from `SOPCase.pauseResume` by `unitId`, which is impossible on real payloads (no unit id on rows; rows are case flag history). Fixed by loading each assigned unit's own `SOPUnit` (stable lazy trigger; refetch after toggle; control renders only once that unit's SOP is loaded) and using its whole `pauseResume` list.
  3. `SOPUnit` scoping helper would have dropped case-wide rows (`unitId` absent) from a unit's flag history once any row had an id; removed.
- **Changes:** deleted `readCaseSlaEvents` / `readUnitSlaEvents` / `readSopUnitSlaEvents`; `mapSopToOrderedProgress` / `attachStepPauses` no longer take `unitId` and apply the whole list of the payload given (`SOPCase` = case flag history incl. unit-action rows; `SOPUnit` = unit history); `CaseDetailView`, `OfficerDataModal` use the whole list; picker lazy-loads `SOPUnit` per assigned unit. Added `case.sla.source.case_cancel` (en/th/cn). Tests rewritten: case unit-action row moves case state/pause time; SOPUnit list applied whole; picker displays/Resumes from unit SOPUnit not case history.
- **UI/verification:** `npx tsc -b` exit 0; whole `pnpm test` → 215 files / **2497 tests passed**.
- **Open confirmation (not changed):** case-level pause accounting now counts unit-only pauses as case-flag pauses because `SOPCase.pauseResume` includes them and backend B/D set the case flag. If the case SLA clock is only meant to stop on case-wide flags (A/C), case deduction should use only `unitStatus == null` rows — confirm with backend. Also `slaTimelines[].duration` still looks like previous→current gap (earlier observation).

### Decisions 1B / 2B / 3B implemented (2026-12-24)

Requester chose **1B / 2B / 3B** from the options table:
- **1B — `slaTimelines[].duration` of row i = time BEFORE entering step i** (window `[prev.createdAt, this.createdAt]` = `elapsed`): the pause deduction for a step's server duration now subtracts `elapsed.pausedMs` instead of `own.pausedMs` (`slaPauseAccounting.ts`: `effectiveDurationSeconds = max(0, serverSeconds − elapsed.pausedMs/1000)`, still skipped when `serverAlreadyExcludesPauses`). `isSlaViolated` / summaries follow `effectiveDurationSeconds`. `own` (`[enter, next enter]`) remains ONLY the live window: countdown (`pausedBeforeMs/pauseStartedAtMs = own`), due-date shift, and the "Paused X" chip shown where the pause occurred (it is not subtracted from this row's duration anymore).
- **2B — case STATE vs case TIME separated:** case state (badge / Pause↔Resume button) still follows the newest row of the whole `SOPCase.pauseResume` list (B/D unit actions set the case flag). Case TIME deducts only case-wide rows with `unitStatus == null` (A/C/BG1/BG3/BG4) — new `readCaseWideSlaEvents`; `mapSopToOrderedProgress` default `scope: "case"` filters through it. Unit SOP (`scope: "unit"` in `OfficerDataModal`) applies every row of its backend-scoped `SOPUnit` list (case-wide + its own unit rows). Unit chip/picker summaries already used whole SOPUnit lists.
- **3B — BG3/BG4 append per-unit rows + the case row:** no frontend merge/fallback needed; `SOPUnit.pauseResume` is read whole (existing code + picker's lazy SOPUnit fetch), so per-unit resume rows and the case row both apply. Covered by tests for unit lists containing both `unitStatus == null` and per-unit (`unitStatus != null`) rows.

**Files:** `slaPauseAccounting.ts` (+test: elapsed-deduction expectations, own not deducted from row duration), `slaPauseResume.ts` (+`readCaseWideSlaEvents`, header contract notes; test keeps 2B state rows and drops unit rows from case-wide), `sopStepTranForm.tsx` (`options.scope?: "case" | "unit"`, `readCaseWideSlaEvents` for case time; test rewritten: 1B deducts next row's elapsed window, unit-scoped row moves case STATE but not case TIME, unit scope applies per-unit + case rows, split/open/clamp updated), `OfficerDataModal.tsx` (`scope: "unit"`), `OverviewTab.tsx` (comment only), `sopCard.tsx` unchanged (default case scope).

**Gates:** `npx tsc -b` exit 0; whole `pnpm test` → **215 files / 2500 tests passed**. Staging E2E not re-run (test token expired 2026-12-23 17:37 +07); covered by unit tests + earlier real payload verification.

### Real staging verification of 1B / 2B / 3B (2026-12-24, requester's new test token)

Ran a temporary Vitest (deleted afterwards) that imported the real `mapSopToOrderedProgress` / `readPauseResumeEvents` / `readSlaPaused` and called staging GraphQL with the supplied token (token kept only in env; never written to disk or output):

- **1B (real closed case `D261222-00007`):** actual mapping returned `effectiveDurationSeconds = max(0, server − elapsed.pausedMs/1000)` for every row: id2 server 339, elapsed 137159ms, own 186482ms → **201.841** (old own-deduction would be 152.518); id3 server 186, elapsed 186482ms → **0**; id4 server 10869, elapsed 10780359ms → **88.641**; id5 5254 → **187.409**. 3 steps differ from the old formula (all assertions passed).
- **3B (closed/cancelled cases):** `SOPUnit` lists for **both** units end resumed — `D261222-00007` UNIT-001 last `{type:resume, source:resume-event, unitStatus:"S003", caseStatus:"S015"}`, UNIT-002 last `{type:resume, source:unit-event, unitStatus:"S007", caseStatus:"S007"}`; `D261222-00009` UNIT-001 & UNIT-002 last `{type:resume, source:"case-cancel", caseStatus:"S014"}` → `readSlaPaused(events) === false` for all 4 lists; no FE merge needed.
- **2B (live test case `D261218-00001`, single unit, initially paused):**
  - after Resume Case (C): case running; baseline current case step `{ own: 497625000ms, elapsed: 0, effectiveDurationSeconds: 15801, server: 15801 }`.
  - Pause Unit (B) `{caseId, unitId:"UNIT-001"}` → new row `{type:pause, source:pause-event, unitStatus:"S003"}`; case STATE `readSlaPaused(all rows) === true`, but case TIME unchanged `{ own: 497625000, elapsed: 0, eff: 15801 }` (unit row excluded by `readCaseWideSlaEvents`); unit SOPUnit state paused and unit time moved — current unit step `own.pausedMs = 497745282` (includes the still-open unit pause).
  - Resume Unit (D) → case + unit state resumed (`readSlaPaused === false`); final Pause Case (A) restored the original paused state.
  - Timing note: first run showed a 167ms difference on the case `own` because the newly appended resume row's server timestamp (whole seconds) was marginally ahead of the browser `nowMs` clipping the current-step window; waiting past the second boundary made the values identical. Also confirms row timestamps are SECONDS.
- Temp test file removed; production code unchanged since commit `4f0e02e` (tsc 0, 215 files / 2500 tests passing).
