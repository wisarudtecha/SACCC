# Service Center Store Live Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a Service Center (`Area`) is selected in the Case form, show a read-only live preview of the active Store(s) mapped to that Service Center, displaying Phone Number (`storeTel`, `tel2`), all SFC fields and all AGM fields, under the Service Center + Phone Number row.

**Architecture:** Keep `CaseAreaSelect` presentational and shared. Add a pure store-preview model module, a small RTK Query hook that calls the existing `useReadStoreQuery` (`GetListStore`) with `countryId + provId + distId + active` filters only when an area is present, a presentational preview component, and a container mounted only from `CaseFormFields` (Create Case + Edit Case). The preview is read-only and never enters the case payload.

**Tech Stack:** React 19 + TypeScript (strict), RTK Query (`useReadStoreQuery` / `GetListStore`), Tailwind v4, Vitest (`node` default; jsdom + `createRoot`/`act` for components, no Testing Library).

**Spec:** User decisions received 2026-12-24:

| # | Decision |
|---|---|
| 1 | Scope: **Create Case + Edit Case**, through `CaseFormFields` (not `createCaseSchedule`). |
| 2 | Phone Number = `storeTel` + `tel2`; SFC = all SFC fields (`sfc`, `sfcAssignment`, `sfcTel`, `sfcMail`); AGM = all AGM fields (`agmName`, `agmNo`, `agmZone`, `agmMail`). Show **all active stores** for the Service Center. No permission guard for store/SFC/AGM data. |
| 3 | Query `GetListStore` with `countryId + provId + distId` filter, `active: true`, and a bounded `length`. Backend confirmed the filter works and returns the required fields. |
| 4 | Layout: preview **full width below the Service Center + Phone Number row**. Mobile order: Service Center → Phone Number → Preview. |
| 5 | Auto-show preview whenever `caseState.area` exists, including map auto-match/locked area and edit-case loaded area. |
| 6 | If a Service Center has no Store / mapping finds none: **render nothing** — no “no store” message and no empty preview block. |

## Global Constraints

- `GetStoreById` is not available on the staging GraphQL schema (`StoreQuery` exposes only `GetListStore`); do not use it.
- Do not add the read-only preview fields to `StoreAttributeFields` / `StoreWriteData` — that would fail the `STORE_ATTRIBUTE_KEYS` contract join and could leak into write payloads. Add them as optional fields on `Store` only.
- Do not change `StoreView`'s filter UI or `STORE_WRITE_MODE`. Extend `StoreQueryParams` only with optional `countryId`, `provId`, `distId`.
- `CaseAreaSelect` remains presentational; preview container is only rendered by `CaseFormFields`. Do not add the preview to `createCaseSchedule.tsx`.
- Preview must not modify `caseState`, `onCaseChange`, or the submitted payload.
- No query while no Service Center is selected. Use `skip: !query`, memoised query args, no polling, and RTK Query cache; `currentData` (never `data`) keeps stale store data from a previous Service Center off screen.
- Hidden conditions (render `null`, no wrapper, no placeholder): no area, incomplete area ids, loading, empty response, no row matching the area triad + active, not-found/not-stored, or any real error/transport failure. User decision 2026-12-24: on a real error show nothing at all — no error message, no retry button, no empty preview card.
- Layout: preview is a direct grid child of the existing `xl:grid grid-cols-2` in `CaseFormFields`, placed after `CaseCustomerSection` and before `CaseLocationSection`, with `col-span-2`; when hidden it returns `null` and creates no grid row.
- i18n: add keys to all three `public/i18n/{en,th,cn}.json` by text splice at unique anchors (never re-serialise a whole catalog), validate with `JSON.parse` under Node, and never write `t(key) || "fallback"`.
- No component declared inside another component's render body. No new `any`. Use semantic HTML and visible focus; error status uses `role="alert"`, retry is a real `<button>`.
- Verification: `npx tsc -b`, `pnpm lint`, and the **whole** `pnpm test` suite must be green. Layout/responsive assertions require a real browser because jsdom has no layout.

## Review Focus

1. **No-store/no-mapping must render no preview node at all** (`section` and wrapper absent from the DOM), not a card with “-” or “No store found”.
2. **Switching Service Centers must never show the previous area’s store** while the new request is in flight; current-arg `currentData` drives the result.
3. **401/transport failure must not be mistaken for success/empty**; not-found/empty hides, real failure shows compact error with Retry.
4. **Full-width row and mobile order**: at `xl` preview spans both columns below Service Center + Phone Number; below `xl` DOM order is Service Center → Phone Number → Preview, with no overlap or horizontal overflow.
5. **Auto-match and edit-loaded areas** show the preview without a manual selection; clearing the area removes it.
6. **No extra request on form mount or unrelated re-renders**; one filtered `GetListStore` request per area (cache hit on returning to a cached area).

---

### Task 1: Store read fields, query params, and pure preview model

**Files:**
- Modify: `src/cms/types/store.ts`
- Create: `src/cms/components/case/formFields/serviceCenterStorePreview.ts`
- Test: `src/cms/components/case/formFields/serviceCenterStorePreview.test.ts`

**Interfaces:**
- `Store` gains optional read fields: `agmZone?: string; agmNo?: string; agmName?: string; agmMail?: string; sfcAssignment?: string; sfc?: string; sfcMail?: string; sfcTel?: string;` — on `Store` directly, **not** on `StoreAttributeFields`.
- `StoreQueryParams` gains optional `countryId?: string; provId?: string; distId?: string;`.
- `serviceCenterStorePreview.ts` produces:
  ```ts
  export const SERVICE_CENTER_STORE_QUERY_LENGTH = 50;
  export const STORE_PREVIEW_SFC_FIELDS = ["sfc", "sfcAssignment", "sfcTel", "sfcMail"] as const;
  export const STORE_PREVIEW_AGM_FIELDS = ["agmName", "agmNo", "agmZone", "agmMail"] as const;

  export type StorePreviewFieldKey =
    | "storeTel"
    | "tel2"
    | (typeof STORE_PREVIEW_SFC_FIELDS)[number]
    | (typeof STORE_PREVIEW_AGM_FIELDS)[number];

  export const STORE_PREVIEW_FIELD_LABEL_KEYS: Record<StorePreviewFieldKey, string>;

  export interface StorePreviewField { key: StorePreviewFieldKey; value: string; }
  export interface StorePreviewCard {
    id: string;
    name: string;
    phoneNumbers: StorePreviewField[];
    sfc: StorePreviewField[];
    agm: StorePreviewField[];
  }
  export interface ServiceCenterStoreQuery {
    start: 0;
    length: number;
    countryId: string;
    provId: string;
    distId: string;
    active: true;
  }
  export type StorePreviewResult =
    | { status: "hidden" }
    | { status: "ready"; cards: StorePreviewCard[] };

  export function buildServiceCenterStoreQuery(
    area: Pick<Area, "countryId" | "provId" | "distId"> | null | undefined
  ): ServiceCenterStoreQuery | null;

  export function resolveServiceCenterStorePreview(input: {
    area: Pick<Area, "countryId" | "provId" | "distId"> | null | undefined;
    payload: unknown; // currentData from RTK Query
    isError: boolean;
    error: unknown;
    language: string;
  }): StorePreviewResult;
  ```
- Rules:
  - `buildServiceCenterStoreQuery` returns `null` if any of the three ids is trimmed-empty, otherwise `{ start: 0, length: SERVICE_CENTER_STORE_QUERY_LENGTH, countryId, provId, distId, active: true }`.
  - `resolveServiceCenterStorePreview` accepts both REST payload arrays and GraphQL envelope `{ status, msg, desc, data }`, plus a failure envelope or `isError`:
    - no/incomplete area → `hidden`;
    - success + no rows after filtering → `hidden`;
    - no payload while not an error → `hidden` (loading/skipped);
    - not-found/not-stored wording or empty/absent data → `hidden`;
    - genuine failure (e.g. HTTP-style ≥400 status, failure envelope, or `isError`/transport error) → `hidden` (no error UI).
  - Row filter: `store.active === true` and exact match of `countryId`, `provId`, `distId`.
  - Card fields: phone from `storeTel` then `tel2` (trim, ignore blank, drop exact duplicates); SFC from all `STORE_PREVIEW_SFC_FIELDS`; AGM from all `STORE_PREVIEW_AGM_FIELDS`; preserve field order; values trimmed and blank values omitted; display the stored value as-is (do not treat “Not in scope” as blank).
  - Card name: `language === "th" ? store.th || store.en : store.en || store.th`, then `store.storeCode`, then `store.distId`, then id. `id` = `store.id || store.storeId`.

- [ ] **Step 1:** Add failing tests covering: query builder null/valid cases; REST array and GraphQL envelope success; empty data → `hidden`; inactive and mismatched-area rows filtered; multiple active stores preserved in order; phone dedupe/blanks; all SFC/AGM fields mapped; missing fields omitted; `401` / transport error / failure envelope → `hidden`; not-found message → `hidden`.
- [ ] **Step 2:** Run `npx vitest run src/cms/components/case/formFields/serviceCenterStorePreview.test.ts` — expect FAIL (module missing).
- [ ] **Step 3:** Extend `Store` / `StoreQueryParams` types with optional fields and comments explaining read-only origin; implement `serviceCenterStorePreview.ts`.
- [ ] **Step 4:** Run the test file → PASS; run `npx tsc -b` → PASS.
- [ ] **Step 5:** Commit only the touched files.

---

### Task 2: RTK Query hook + container

**Files:**
- Create: `src/cms/components/case/formFields/useServiceCenterStorePreview.ts`
- Create: `src/cms/components/case/formFields/StorePreviewPanel.tsx` (container + presentational view; named `StorePreviewPanel.tsx` to avoid a Windows/TypeScript case-only filename collision with `serviceCenterStorePreview.ts`)
- Modify: `src/cms/components/case/formFields/index.ts`
- Test: `src/cms/components/case/formFields/ServiceCenterStorePreview.test.tsx`

**Interfaces:**
- `useServiceCenterStorePreview(area: Area | null | undefined)` consumes `useReadStoreQuery` from `@/cms/store/api/storeApi`, `useTranslation` for `language`, and returns:
  ```ts
  { result: StorePreviewResult; retry: () => void }
  ```
- `ServiceCenterStorePreview` (exported from `formFields/index.ts`) props:
  ```ts
  interface ServiceCenterStorePreviewProps {
    area: Area | null | undefined;
    className?: string;
  }
  ```
- Query calls:
  - Build args with `buildServiceCenterStoreQuery(area)`; use a stable memo keyed on the three id primitives.
  - `useReadStoreQuery(query ?? EMPTY_STORE_QUERY, { skip: !query })`; use `currentData`, `isError`, `error`, and `refetch`.
  - Result computed via `resolveServiceCenterStorePreview`; `retry` calls `refetch()`.
- View rules:
  - `hidden` → return `null` (no wrapper element); this includes no-store, loading, and any error state (user decision 2026-12-24: errors show nothing at all).
  - `ready` → `<section className="... col-span-2 mx-3 mb-4 ...">` with heading, one `<article>` per store, and a semantic `<dl>`; three columns at `sm+` (Phone Number / SFC / AGM), stacked on narrow screens; every field has its translated label from `STORE_PREVIEW_FIELD_LABEL_KEYS`; groups with no values show `-`; long values use `break-words`.
  - No component declared inside render (field-group helper at module scope).
- i18n keys required in `en`, `th`, `cn`:
  - `case.display.service_center_store_preview.title`
  - `case.display.service_center_store_preview.phone_number`
  - `case.display.service_center_store_preview.sfc`
  - `case.display.service_center_store_preview.agm`
  - `case.display.service_center_store_preview.field.store_tel`
  - `case.display.service_center_store_preview.field.tel2`
  - `case.display.service_center_store_preview.field.sfc`
  - `case.display.service_center_store_preview.field.sfc_assignment`
  - `case.display.service_center_store_preview.field.sfc_tel`
  - `case.display.service_center_store_preview.field.sfc_mail`
  - `case.display.service_center_store_preview.field.agm_name`
  - `case.display.service_center_store_preview.field.agm_no`
  - `case.display.service_center_store_preview.field.agm_zone`
  - `case.display.service_center_store_preview.field.agm_mail`
- Tests:
  - `vi.mock("@/cms/store/api/storeApi")` exposes `useReadStoreQuery`; assert `skip: true` and no request when `area` is null.
  - With area: assert query args `countryId/provId/distId/start/length/active`.
  - Mock `currentData` with GraphQL envelope and REST array; assert cards render name/phones/SFC/AGM labels and values.
  - Mock `currentData` undefined while `data` carries previous area's stores: assert no cards render (proves `currentData` is used).
  - Empty data / only inactive / mismatched area → container renders no section or text.
  - `isError` with 401-style error or `currentData` failure envelope → container renders `null` (no alert/retry/empty block).
  - `useTranslation` mock must resolve keys (or wrap real catalogs); add a catalog coverage test asserting all keys in `STORE_PREVIEW_FIELD_LABEL_KEYS` and constants resolve to strings in all three catalogs.

- [ ] **Step 1:** Write failing pure model/catalog tests and container tests (jsdom docblock, `createRoot` + `act`).
- [ ] **Step 2:** Run tests → FAIL.
- [ ] **Step 3:** Implement hook + component + index export; add i18n keys via splice to all three catalogs and validate with Node `JSON.parse`.
- [ ] **Step 4:** Run `npx tsc -b`, ESLint on touched files, and the test files → PASS.
- [ ] **Step 5:** Commit only the touched files.

---

### Task 3: Integrate into `CaseFormFields` (Create + Edit) with full-width responsive layout

**Files:**
- Modify: `src/cms/components/case/caseFormFields.tsx`
- Test: `src/cms/components/case/caseFormFields.test.tsx` (new if no existing direct test; mock `ServiceCenterStorePreview` and inspect placement/props)

- [ ] **Step 1:** Import `ServiceCenterStorePreview` from `./formFields`; render it as a direct child of the existing `<div className="xl:grid grid-cols-2">` **after** `<CaseCustomerSection ... />` and **before** `<CaseLocationSection ... />`, passing `area={caseState?.area}` and `className="col-span-2"`.
- [ ] **Step 2:** Confirm `createCaseSchedule.tsx` remains unchanged and does not render the preview (scope = Create + Edit only).
- [ ] **Step 3:** Add/verify tests: Create (`isCreate=true`) and Edit (`isCreate=false`) both pass `caseState.area`; preview appears when area is loaded/auto-matched and disappears when area is cleared; no payload mutation (`onCaseChange` not called by preview).
- [ ] **Step 4:** Run `npx tsc -b` and the case component test file → PASS.
- [ ] **Step 5:** Commit only the touched files.

---

### Task 4: Real-browser verification and final checks

**Files:** none modified except any fixes discovered.

- [ ] **Step 1:** Run full `pnpm test`, `npx tsc -b`, `pnpm lint`; fix any failures and re-run the affected checks.
- [ ] **Step 2:** Start the dev app (or a test harness) and verify with a real browser:
  - Create Case with no Service Center: no `GetListStore` request and no preview DOM.
  - Select Service Center: one filtered `GetListStore` request; preview appears; measure preview rect full-width below both Service Center and Phone Number at `xl`, and DOM/visual order Service Center → Phone Number → Preview below `xl`; no overlap/overflow at 390px, 768px, 1280px, 1440px; long SFC/AGM values wrap.
  - Select a Service Center with zero active stores / mismatched mapping: preview DOM absent (no empty card, no “none” text).
  - Select a Service Center with multiple active stores: all active cards shown; inactive excluded.
  - Auto-match locked area and Edit Case with loaded area: preview appears without manual selection.
  - Switch areas rapidly: no previous store flashes; switch back to a cached area triggers no duplicate request; typing other fields triggers no store request.
  - Simulate 401/error: preview DOM absent completely (no alert, no retry, no card).
- [ ] **Step 3:** Re-run `pnpm test` and `npx tsc -b` after any fixes; record results in the work log.
