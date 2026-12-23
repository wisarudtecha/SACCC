# SLA Pause / Resume — SOP Display Options (for Business to choose)

**Date:** 2026-12-23
**Status:** Decided — **Option D** (see Decision below). The implementation plan `2026-12-23-case-unit-sla-pause-resume.md` was rewritten around it (Tasks 2, 6, 7 carry the frontend pause deduction; Tasks 8–9 carry the display). The four options are kept here as the record of what was considered; the original hold was because Business rejected a standalone timeline section below the SOP card and asked for the pause/resume display to be **shared with the SOP**.

**Visual mock:** [`2026-12-23-sla-pause-resume-display-options.html`](./2026-12-23-sla-pause-resume-display-options.html) · screenshot [`2026-12-23-sla-pause-resume-display-options.png`](./2026-12-23-sla-pause-resume-display-options.png)

**Decision (2026-12-23): Option D**, with three conditions recorded from the answer:

1. **Backend does NOT deduct paused time — the frontend must deduct it.** `slaTimelines[].duration` includes pauses, so every SOP time shown or compared (violated flag, elapsed, countdown, due date, progress summary, per-step duration) has to subtract paused time computed from `pauseResume`. This applies to case scope (case-level events) and unit scope (that unit's events). The plan now carries a dedicated accounting module, a mapping task and a stepper task for this (Tasks 2, 6, 7 of the plan).
2. **Officer chips and the assignment picker stay compact** — status badge + Pause/Resume button only; the picker badge opens the same breakdown popover; full history is on the unit SOP in `OfficerDataModal`.
3. **OverviewTab shows the same design** — both SOP steppers there get the pause-aware display and the button (same permission gate), since they are the same components.

Deduction rules agreed by design (to be verified in Task 0 against a real payload):
- Pair events into intervals per scope (ignore duplicate pause / stray resume; an unclosed pause is clipped at the step's end or at now).
- Attribute each interval to the step window it falls in, **splitting at a step boundary** when a pause spans a step change.
- Current step's countdown/remaining freezes while paused and continues with the remaining time after resume; due date shifts by the paused time.
- A step whose raw server duration exceeds its SLA but whose deducted duration does not must no longer be flagged violated.
- Never deduct twice: if Task 0 reveals any server-reported duration already excludes pauses, that subtraction is removed for that field.

**What is NOT in question (common to every option; plan Tasks 0, 1, 3, 4, 5 stand unchanged):**

- Backend owns SLA; FE only displays and sends one request per click: `{ caseId }` for a case action (server cascades to every unit on that case) or `{ caseId, unitId }` for one unit-on-this-case.
- Events come from `SOPCase.pauseResume` (all events, unit ones carry `unitId`) and `SOPUnit.pauseResume`. Paused state = newest event's `type` (`"pause"`). `timestamp` is Unix seconds. Permission `case.assign`. Unknown `source`/status renders raw.
- Officer strip chips and the `singleAssignOfficer` picker row have no SOP to attach to, so every option treats them the same way: **compact status badge + Pause/Resume button only**, with the history reached from the SOP (officer modal) or a small popover on the badge (picker). If Business wants history there too, say so and it will be designed separately.
- Which SOP components are affected: `ProgressStepPreview` (case stepper, `caseActivityTimeline.tsx`, rendered in `CaseCard` and `OverviewTab`) and `ProgressStepPreviewUnit` (unit stepper, `officerActivityTimeline.tsx`, rendered in `OfficerDataModal` and `OverviewTab`). Each renders the same design for case and unit scope through an optional prop, so `OverviewTab` gets the same display without new layout.

## At a glance

| Option | Where pause/resume lives on the SOP | Pause/Resume button | History | Effort | Main risk |
|---|---|---|---|---|---|
| **A** | Event badges anchored to the SOP step where they occurred | On the current step (replaces countdown when paused) | Click a step's `⏸/▶` badge → popover for that step | Medium | Events whose status maps to no visible step need a "hidden step" bucket |
| **B** | One status bar above the SOP line + collapsible history inside the same SOP module | Right side of the status bar | Expand "ประวัติ (n)" inside the SOP module (collapsed by default) | Small | Still a list inside the SOP — may still read as "a timeline" to Business |
| **C** | Nothing by default; only the current step changes state (paused badge + button) plus a single `⏸ n` count chip | On the current step | Click the `⏸ n` chip → popover, newest first | Small–medium | History is one click away; no per-step detail |
| **D** | Pause-aware step durations added to the existing time/SLA lines, "paused 5 min" per step | On the current step | Click a duration badge → breakdown popover | Large | **Backend does not deduct paused time — FE must**, so pairing/clipping/deduction must be right everywhere a SOP time is shown; wrong numbers if events are incomplete |

---

## Option A — Step-anchored markers (ป้ายเหตุการณ์ติดที่ขั้นของ SOP)

- **Case SOP:** every step whose status id matches events shows a small `⏸n ▶m` badge under the step title; clicking it opens a popover with that step's events (time, owner, source, case status at that time), newest first. The current step, when paused, shows "หยุดโดย {owner} · {time}" and the **Resume SLA** button in place of the countdown; when running it shows the **Pause SLA** button beside the countdown. Events whose `caseStatus` matches no visible node (delay nodes are filtered out by `isDelayNode`; the unit stepper slices the first/last step when it has 6) go into one "ขั้นอื่น" badge so nothing is lost.
- **Unit SOP:** identical treatment using `unitStatus` to anchor (`SOPUnit.pauseResume`; the unit stepper's nodes carry the same `config.action` ids).
- **Officer chip / picker:** compact badge + button (no badge-per-step possible there).
- **Pros:** directly answers "which SOP step was paused"; nothing sits outside the SOP; chronological order within a step is still visible.
- **Cons / data requirements:**
  - `mapSopToOrderedProgress` must start returning `statusId` (it already looks up `node.data.data.config.action` for the title but does not return it; `mapHistoryToOrderedProgress` already does).
  - Verify in Task 0 that an event's `caseStatus`/`unitStatus` is that same `config.action` code and that `unitStatus` on unit events is the unit SOP's status code. If `unitStatus` turns out to be a different vocabulary, unit markers cannot anchor and only the "ขั้นอื่น" bucket would remain — then A degrades to C.
  - Horizontal stepper is tight on small screens; badges must fit under each step and wrap cleanly.

## Option B — Status bar on the SOP + collapsible history in the same module

- **Case SOP:** one bar above the stepper in the same card: state pill ("SLA กำลังเดิน" / "หยุด SLA ชั่วคราว"), "โดย {owner} · {time}", a "ประวัติ (n) ▾" toggle and the Pause/Resume button at the right. Toggling expands the chronological event list directly under the stepper, visually inside the SOP block (no separate card/section).
- **Unit SOP:** the same bar at the top of the unit SOP block in `OfficerDataModal`.
- **Officer chip / picker:** compact badge + button; picker badge opens the same event list as a popover.
- **Pros:** least code; one chronological list; works for any events regardless of status vocabulary; unit and case share the exact same component.
- **Cons:** it is still a list attached to the SOP — if Business objected to a timeline as such, B may not satisfy them even though it is inside the module. No per-step anchoring.

## Option C — SOP-only: paused current step + count chip → popover

- **Case SOP:** the stepper keeps today's look. When paused, the current step's countdown area is replaced by an amber "⏸ หยุด SLA ชั่วคราว · โดย {owner} · {time}" + **Resume SLA** button; when running, the current step carries the **Pause SLA** button next to its countdown. A single chip "⏸ n ▾" sits at the SOP header (top-right) and opens a popover with the full history (newest first). Nothing is rendered inline.
- **Unit SOP:** same: current step shows the paused badge + button (in the left SLA column/next to the title), a small `⏸ n ▾` chip next to the unit heading opens the popover.
- **Officer chip / picker:** compact badge + button; picker badge opens the popover.
- **Pros:** the smallest visual change to the SOP; fits mobile / narrow width; no new block; paused state is unmistakable at the point where it matters (the running timer).
- **Cons:** history needs one click; no per-step history; the `⏸ n` chip counts all events of that scope (not grouped by step).

## Option D — Pause-aware step time (เวลาของแต่ละขั้นรวมข้อมูล pause)

- **Case SOP:** the existing step time/performance labels gain pause information, e.g. a completed step's time line reads "14:05 · ใช้ 3 นาที (หยุด 2 นาที)" with a small pause icon; clicking the time badge opens the popover listing the pause intervals attributed to that step (`⏸ 14:10–14:12 (2 นาที) · owner · source`, `▶ 14:12 · owner`). Current step: "หยุด SLA ชั่วคราว · โดย {owner} · {time}" + Pause/Resume button.
- **Unit SOP:** the existing left column (`SLA / ใช้จริง / เกินกำหนด/เร็วกว่า`) gains a "หยุด x นาที" line and the same per-step breakdown.
- **Officer chip / picker:** compact badge + button.
- **Pros:** answers "how much of this step's time was paused" in the place dispatchers already read performance.
- **Cons / prerequisites:** must pair pause/resume events into intervals and split them per step (events can straddle a step change; an open pause has no end). **Chosen** with the frontend doing the deduction (the backend's durations include paused time), so the accounting is ours: a pure module pairs/clips intervals per step window, the mapping attaches them to the SOP steps, and every time-based display (`isSlaViolated`, elapsed/time badges, countdown, due date, progress summary) subtracts them. Heaviest change to the SOP mapping and visual layout — this is the plan's Tasks 2, 6 and 7.

---

## Impact on the implementation plan

| Plan task | Effect of the decision |
|---|---|
| Task 0 (contract gate) | **Extended:** must measure whether `slaTimelines[].duration` includes paused time (requirement says it does), what window it measures, its unit, and whether a case-level cascade emits unit events. |
| Tasks 1, 3, 4, 5 (event rules, API + mapping, hook, i18n) | **Unchanged in substance**; i18n key list adjusted for Option D (`paused_duration`, `breakdown.*`, no standalone timeline title/empty keys). |
| Task 2 (pause accounting) — **new** | Pure module: pair events into intervals, clip to step windows, split at boundaries, dedupe stray pause/resume, open-pause clipping, effective duration, frozen remaining. |
| Task 6 (SOP mapping) | `mapSopToOrderedProgress` gains optional `{ unitId?, nowMs? }`, attaches `ProgressSteps.pause` (own/elapsed windows, effective server duration). `OfficerDataModal` passes the unit id; `CaseCard`/`OverviewTab` stay case scope. |
| Task 7 (steppers pause-aware) | `isSlaViolated`, `getTimeDifference`, `StepCircle`, `officerActivityTimeline.calculateSlaPerformance`, `ProgressSummary`, `CompactCountdownTimer` and the due-date lines subtract paused time; new props optional so `inventoryViewRequest.tsx` and pause-less steps behave exactly as today. |
| Task 8 (Option D UI) | Current step: paused badge + "โดย owner · time" + Pause/Resume button (`SlaPauseToggleButton` + `ConfirmationModal`); completed steps with pause: `SlaPauseBreakdown` label under the time line opening the interval popover. Passed as optional `slaControls` prop to both steppers, wired from `CaseDetailView`/`sopCard.tsx`/`OfficerDataModal`/`OverviewTab`. No standalone section under the card. |
| Task 9 (compact surfaces) | Officer chip: badge + button only. Picker row (assigned rows only): badge + button + `SlaPauseBreakdown` popover; no column-layout change (`officerColumns.ts` untouched). |
| Task 10 (verification) | Same gates; browser smoke adds numeric checks: split across steps, frozen countdown, due-date shift, violated-flag flip after deduction, inventory requests unaffected. |

**Verification this decision depends on (still inside Task 0):** event vocabulary vs. SOP node status ids (only A/D grouping would depend on it; Option D uses time windows instead), whether `slaTimelines.duration` includes paused time and what window it measures, and whether unit events exist for a case-level cascade.

**Open questions if Business refines further:**

1. When a pause spans a step change, is time-splitting at the boundary accepted, or should the whole pause count against the step where it started?
2. Should the current paused step show the remaining time as frozen, or a plain "หยุด SLA ชั่วคราว" text without a number?
3. In `OverviewTab` the unit section reuses the case's mapped steps today — should it keep showing case-scope pauses or be fed the unit's own SOP?
