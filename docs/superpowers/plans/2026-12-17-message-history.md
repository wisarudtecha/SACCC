# Message History (Inbox / Sent) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only Email Workspace — Inbox (inbound) and Sent (outbound) — over the existing `CaseMessageHistory` GraphQL root, reachable globally and scoped to one case, rendering both HTML and plain-text bodies safely.

**Architecture:** Four RTK Query endpoints on the existing `baseApi` (injected, GraphQL-mapped through `GQL_MAP`). One shared data model; Inbound/Outbound differ only in which operation is called and in whether a status badge is shown. All response parsing, body detection and status mapping live in pure functions under `src/cms/utils` and are unit-tested; the UI is one workspace component rendered by a page (global) and by a modal (case context).

**Tech Stack:** React 19 + TypeScript (strict), RTK Query via `baseQueryHybrid`, Tailwind v4, the repo's JSON i18n catalogs, Vitest (`jsdom` per file) — no Testing Library in this repo.

**Spec:** the implementation prompt supplied with this task (sections 1–17), plus `src/core/mocks/messageHistoryCURL.sh`.

## Global Constraints

- **Read-only.** No compose, reply, reply-all, forward, delete, resend, mark read/unread, archive, move, attachment preview/download, status mutation.
- **Global context sends `caseId: ""`** — the field must be present in the request, not omitted.
- **Never send a username.** The backend derives it from the bearer token; the frontend does not decode the token.
- **Inbound status is never displayed and never interpreted.** Outbound: `0` → New, `1` → Sent successfully, anything else → Unknown status. Consistent in list and detail.
- **The folder comes from which API was called, never from a row's `direction`** — the captured outbound list answers `"direction": "inbound"` on every row.
- **No `dangerouslySetInnerHTML` anywhere** (repo invariant; `RichTextPreview` is the precedent). No new npm dependency for sanitising.
- **i18n:** every label lands in `public/i18n/{en,th,cn}.json` in the same change. Splice text at anchors — never re-serialise the catalog (`en.json` mixes CRLF and LF; a `JSON.stringify` rewrite changes ~13k lines).
- **No `any`**, `noUnusedLocals`/`noUnusedParameters` are on: `npx tsc -b` must pass, not just lint.
- Dates through `formatDate` (`@/core/utils/crud`), which already converts UTC and follows the stored language.
- Pagination through the existing `Pagination` (`@/core/components/crud/Pagination`), server-side only.

## Contract, verified 2026-12-17 against `https://cc-bff-stg.one-sky.ai/graphql`

Introspected, not copied from the document:

```
Query.CaseMessageHistory : CaseMessageHistoryQuery
  GetCaseMessageInboundList(input: CaseMessageListInput)  : ListResult
  GetCaseMessageOutboundList(input: CaseMessageListInput) : ListResult
  GetCaseMessageInboundById(input: GetIdInput!)           : ApiResponse
  GetCaseMessageOutboundById(input: GetIdInput!)          : ApiResponse

ListResult : status msg currentPage pageSize totalFiltered totalRecords totalPage data desc (+4 workflow counters)
ApiResponse: status msg data desc
CaseMessageListInput { caseId: String  start: Int  length: Int }
GetIdInput { id: String!  ... }
```

Three consequences this plan encodes:

1. `inputType` for the two ById operations is `GetIdInput!` (required argument); for the two List operations it is `CaseMessageListInput` (optional argument).
2. `data` is the generic `JSON` scalar → select it with no sub-selection (`data`), and the record shape is a measured claim, normalised in Task 3.
3. **`buildGraphQLQuery`’s empty-value strip removes `""`**, so `caseId: ""` would silently vanish and become "not supplied". The List entries therefore set `preserveInputFields: ["caseId"]` — that mechanism exists for exactly this (see its comment in `src/core/types/gql.ts`).

## Review Focus

The five input classes most likely to bite a user, each with a test in the task that owns the code:

1. **An HTML email with `<table width="600">`, inline `style` and a long unbroken URL** — a reasonable person expects it to stay inside the reading pane and not widen the app. (Task 5, Task 7)
2. **A plain-text body that merely contains `<`** — e.g. `ราคา < 100 บาท` or `Use <b> to bold` — must render as text, never as HTML. (Task 5)
3. **Outbound rows that report `direction: "inbound"`** (measured) — the Sent tab must still show outbound messages and only outbound. (Task 9)
4. **A global request whose `caseId` is stripped by the mapper, or whose `/case/message-inbound` URL is matched by the existing `/case/:id` GET mapping** — either turns the feature into a wrong-request bug that looks like a backend bug. (Task 1)
5. **A failed read (BFF answers HTTP 200 with `status: "401"`, `data: null`)** — must show an error, not "No messages yet". (Task 3, Task 9)

---

### Task 1: GraphQL mappings + registration order

**Files:**
- Create: `src/cms/store/api/graphql/caseMessageHistoryQueries.ts`
- Create: `src/cms/store/api/graphql/caseMessageHistoryQueries.test.ts`
- Modify: `src/core/utils/gqlMapper.ts` (import at the top; spread inside `GQL_MAP`)
- Modify: `src/core/store/api/baseApi.ts` — **only if** a cache tag is added (it is not; see Task 6)

**Interfaces:**
- Produces: `export const GQL_CASE_MESSAGE_HISTORY`, an object literal keyed by REST-shaped URL, each entry a `GqlMapConfig` (`src/core/types/gql.ts`).

- [ ] **Step 1: Write the failing test**

`caseMessageHistoryQueries.test.ts` — the mapper is the only thing between a URL and a GraphQL document, and `/case/:id` already claims `GET /case/<anything>`:

```ts
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";

const build = (url: string) => buildGraphQLQuery({ url, method: "GET" });

describe("message history GraphQL mappings", () => {
  it("maps GET /case/message-inbound to GetCaseMessageInboundList, not GetCaseById", () => {
    const body = build("/case/message-inbound");
    expect(body?.query).toContain("CaseMessageHistory");
    expect(body?.query).toContain("GetCaseMessageInboundList");
  });

  it("maps GET /case/message-outbound to GetCaseMessageOutboundList", () => {
    expect(build("/case/message-outbound")?.query).toContain("GetCaseMessageOutboundList");
  });

  it("maps the ById URLs with the required input type", () => {
    expect(build("/case/message-inbound/5a94eaf9-b796-46c8-b66b-d1fbfa26a54c")?.query)
      .toContain("GetCaseMessageInboundById(input: $input)");
    expect(build("/case/message-outbound/5a94eaf9-b796-46c8-b66b-d1fbfa26a54c")?.query);
  });

  it("keeps caseId when it is the empty string (global context)", () => {
    const body = buildGraphQLQuery({
      url: "/case/message-inbound",
      method: "GET",
      params: { caseId: "", start: 0, length: 10 }
    });
    expect(body?.variables).toEqual({ input: { caseId: "", start: 0, length: 10 } });
  });

  it("requests the pagination fields the ListResult type actually has", () => {
    const query = build("/case/message-inbound")?.query ?? "";
    for (const field of ["currentPage", "pageSize", "totalFiltered", "totalPage", "data"]) {
      expect(query).toContain(field);
    }
  });
});
```

- [ ] **Step 2: Run it to see it fail for the right reason**

Run: `npx vitest run src/cms/store/api/graphql/caseMessageHistoryQueries.test.ts`
Expected: FAIL — `body` is `null` for the two List URLs (no mapping), and the ById URLs currently resolve to nothing.

- [ ] **Step 3: Create the mapping file**

Header comment must record: the introspection result above, the date, the endpoint, and **why `preserveInputFields` and the registration order are load-bearing** (they are the two silent-failure traps). Then:

```ts
const GET_INBOUND_LIST_QUERY = {
  operationName: "GetCaseMessageInboundList",
  root: "CaseMessageHistory",
  inputType: "CaseMessageListInput",
  fields: `status msg data currentPage pageSize totalFiltered totalPage`,
  preserveInputFields: ["caseId"]
};

const GET_OUTBOUND_LIST_QUERY = { ...GET_INBOUND_LIST_QUERY, operationName: "GetCaseMessageOutboundList" };

const GET_INBOUND_BY_ID_QUERY = {
  operationName: "GetCaseMessageInboundById",
  root: "CaseMessageHistory",
  inputType: "GetIdInput!",
  fields: `status msg data desc`
};

const GET_OUTBOUND_BY_ID_QUERY = { ...GET_INBOUND_BY_ID_QUERY, operationName: "GetCaseMessageOutboundById" };

export const GQL_CASE_MESSAGE_HISTORY = {
  "/case/message-inbound": { GET: GET_INBOUND_LIST_QUERY },
  "/case/message-outbound": { GET: GET_OUTBOUND_LIST_QUERY },
  "/case/message-inbound/:id": { GET: GET_INBOUND_BY_ID_QUERY },
  "/case/message-outbound/:id": { GET: GET_OUTBOUND_BY_ID_QUERY }
};
```

`omitInputFields` and `inputFieldAliases` stay absent: the call sites send exactly the three input fields, and a guess here would hide a real mismatch.

- [ ] **Step 4: Register it BEFORE `GQL_CASE`**

In `src/core/utils/gqlMapper.ts`, add the import next to `GQL_CASE` and spread it **above** `...GQL_CASE` in the `GQL_MAP` literal, with a comment stating the reason: `matchUrl` returns the FIRST key whose regex matches, `"/case/:id"` compiles to `^/case/([^/]+)$` and therefore also matches `/case/message-inbound`, and object property order is insertion order. Property order, not spread order, is what decides — a later spread of the same key would not move it.

- [ ] **Step 5: Run the tests again**

Run: `npx vitest run src/cms/store/api/graphql/caseMessageHistoryQueries.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 6: Check the mappings against the live schema**

Run: `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql`
Expected: `validated 350` entries (346 + 4), failures still **31**, and no line mentioning `caseMessageHistoryQueries.ts`. Pass the endpoint explicitly — the bare script reads `.env.dev`, which points at a different BFF with a different schema.

- [ ] **Step 7: Commit**

```bash
git add src/cms/store/api/graphql/caseMessageHistoryQueries.ts src/cms/store/api/graphql/caseMessageHistoryQueries.test.ts src/core/utils/gqlMapper.ts
git commit -m "feat(message-history): map the four CaseMessageHistory operations"
```

---

### Task 2: Shared data model

**Files:**
- Create: `src/cms/types/caseMessage.ts`

**Interfaces:**
- Produces: `MessageFolder`, `MessageDirection`, `CaseMessageContent`, `CaseMessageHistoryItem`, `CaseMessageListPage`, `CaseMessageListParams` — consumed by every later task.

- [ ] **Step 1: Write the types**

```ts
export type MessageFolder = "inbox" | "sent";
export type MessageDirection = "inbound" | "outbound";

export interface CaseMessageContent {
  from: string | null;
  to: string[] | null;
  cc: string[] | null;
  bcc: string[] | null;
  subject: string;
  body: string;
}

export interface CaseMessageHistoryItem {
  id: string;
  caseId: string;
  channel: string;
  /** NOT used to decide the folder: the captured outbound list answers "inbound". */
  direction: string;
  source: string;
  /** Preserved raw. Only the OUTBOUND mapping has a confirmed meaning. */
  status: number | null;
  parentMessageId: string | null;
  createdAt: string;
  data: CaseMessageContent;
}

export interface CaseMessageListPage {
  items: CaseMessageHistoryItem[];
  currentPage: number;
  pageSize: number;
  totalFiltered: number;
  totalPage: number;
}

export interface CaseMessageListParams {
  /** `""` = global. The field is always sent. */
  caseId: string;
  start: number;
  length: number;
}
```

Every nullable field is `| null` because the captured payload contains `to: null`, `cc: null`, `bcc: null` and `body: ""`.

- [ ] **Step 2: Type-check**

Run: `npx tsc -b`
Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/cms/types/caseMessage.ts
git commit -m "feat(message-history): add the shared message data model"
```

---

### Task 3: Response normalisation (envelope, list, record)

**Files:**
- Create: `src/cms/utils/caseMessageResponse.ts`
- Test: `src/cms/utils/caseMessageResponse.test.ts`

**Interfaces:**
- Consumes: `CaseMessageHistoryItem`, `CaseMessageListPage` (Task 2); `hasHttpStyleEnvelopeFailure`, `readHttpStyleFailureMessage` (`@/core/utils/httpEnvelopeFailure`).
- Produces:
  - `isCaseMessageHistoryItem(value: unknown): value is CaseMessageHistoryItem`
  - `readCaseMessageListPage(response: unknown): CaseMessageListPage | null` — **`null` means the response is a failure, not "empty"**
  - `readCaseMessageRecord(response: unknown): CaseMessageHistoryItem | null`
  - `readCaseMessageFailureMessage(response: unknown): string`

- [ ] **Step 1: Write the failing test**

Cover, using the captured payload verbatim (envelope `status: "0"`, `msg: "OK"`, three rows including one with `to: null` / `body: ""`):

```ts
it("maps a successful list envelope to a page", ...)                       // 3 items, totalFiltered 3
it("returns an empty page (not null) for an empty data array", ...)        // data: [] -> items: [], totalFiltered 0
it("returns null for a 401 envelope, not an empty page", ...)              // { status: "401", msg: "Unauthorized", data: null }
it("returns null for a conclusive failure envelope", ...)                  // { status: "-1", msg: "Failure", data: null }
it("treats a non-array data payload as a failure, not as an empty list", ...)  // data: {} / data: "" / data: null with status "0"
it("normalises missing or non-string recipient arrays to null", ...)       // to: "a@b.c" -> null; to: [1, null, "x"] -> ["x"]
it("keeps an item whose body is the empty string", ...)
it("drops rows without a string id, keeping the rest", ...)
it("reads a single record for the ById response", ...)                     // data: { id, ... } -> item
it("reads the envelope message for the error state", ...)                  // "Unauthorized"
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx vitest run src/cms/utils/caseMessageResponse.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

Rules to encode, in this order:
1. `hasHttpStyleEnvelopeFailure(response)` → `null` (this is what catches the 401-as-HTTP-200 answer that `readEnvelopeStatus` calls `"unknown"`).
2. `data` must be an array for a list and a non-array object for a record; anything else → `null`. Do **not** test truthiness: `normalizeToApiResponse` replaces a null payload with `[]`, and `Boolean([])` is `true`.
3. Numbers: `currentPage`/`pageSize`/`totalFiltered`/`totalPage` arrive as `number | string | undefined` (`ApiResponse`) — coerce with a `Number.isFinite` guard, defaulting to `1 / 10 / 0 / 1`. Treat `totalFiltered === 0` as "0 records", never as "unknown".
4. Rows: keep only entries passing `isCaseMessageHistoryItem` (a string `id` is the gate); `data` defaults to a fully-null content object so rendering never has to null-check the container.
5. Recipients: accept only arrays of non-empty strings, trimmed; anything else → `null`. A `null` recipient list is a legitimate value, not damage.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/cms/utils/caseMessageResponse.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cms/utils/caseMessageResponse.ts src/cms/utils/caseMessageResponse.test.ts
git commit -m "feat(message-history): normalise list and detail responses"
```

---

### Task 4: Formatting helpers (recipients, subject, date)

**Files:**
- Create: `src/cms/utils/caseMessageFormat.ts`
- Test: `src/cms/utils/caseMessageFormat.test.ts`

**Interfaces:**
- Produces:
  - `readRecipientList(value: unknown): string[]` (never `null`; for display only)
  - `primaryRecipient(item: CaseMessageHistoryItem): string` — first `to`, `"-"` when there is none
  - `additionalRecipientCount(item: CaseMessageHistoryItem): number` — `to.length - 1`, floored at 0
  - `displaySubject(item: CaseMessageHistoryItem, placeholder: string): string`
  - `formatMessageTimestamp(value: string): string` — `formatDate(value)`, `"-"` for empty/invalid
  - `displayOrDash(value: string | null | undefined): string`

- [ ] **Step 1: Write the failing test**

```ts
it("uses the first recipient as the Sent list's primary recipient");
it("counts the remaining recipients for the +N indicator");        // 1 -> 0, 3 -> 2
it("returns '-' when the recipient list is null");                  // the captured row with to: null
it("falls back to the placeholder for an empty subject");
it("renders '-' for an empty, missing or invalid timestamp");      // "", null, "not-a-date"
it("formats a valid UTC timestamp without shifting the clock twice"); // 2026-12-17T05:04:05Z -> contains 2026
```

- [ ] **Step 2: Run it, confirm failure**

Run: `npx vitest run src/cms/utils/caseMessageFormat.test.ts` → FAIL.

- [ ] **Step 3: Implement**

`formatMessageTimestamp` calls the existing `formatDate`. Do **not** add a timezone offset: `formatDate` builds a `Date` from the ISO/UTC string, which is already correct.

- [ ] **Step 4: Run the tests** → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cms/utils/caseMessageFormat.ts src/cms/utils/caseMessageFormat.test.ts
git commit -m "feat(message-history): add recipient, subject and date formatting"
```

---

### Task 5: Body kind detection and the HTML re-emitter

This is the security boundary. Two pure modules, both fully tested without React.

**Files:**
- Create: `src/cms/utils/messageBodyKind.ts`
- Test: `src/cms/utils/messageBodyKind.test.ts` (`// @vitest-environment jsdom` — the default environment is `node`, where `DOMParser` does not exist)
- Create: `src/cms/components/message-history/messageBodyNodes.ts`
- Test: `src/cms/components/message-history/messageBodyNodes.test.tsx` (`// @vitest-environment jsdom` — needs `DOMParser`)

**Interfaces:**
- Produces:
  - `type MessageBodyKind = "html" | "text"`
  - `detectMessageBodyKind(body: string | null | undefined): MessageBodyKind`
  - `buildMessageBodyNodes(html: string): { nodes: React.ReactNode[]; droppedImages: number }`
  - `readSafeHref(value: string | null | undefined): string | null`

- [ ] **Step 1: Write the failing detector test**

```ts
it("treats an empty body as text");
it("treats a plain-text body with quoted lines as text");       // the captured body: "Reply ...\r\n\r\n> Case Number : ..."
it("treats 'ราคา < 100 บาท' as text");                          // '<' is not evidence
it("treats 'Use <b> to bold' as text");                          // inline-only markup is not evidence
it("treats a real email document as html");                      // "<div><p>Hello</p><table><tr><td>1</td></tr></table></div>"
it("treats a body whose only markup is a <br> as html");         // structural, but inline-only rules would miss it
it("treats '<script>alert(1)</script>' as html");                // it will be sanitised, not escaped
it("does not throw on malformed markup");                        // "<div><p>unclosed"
```

**Rule:** text unless `DOMParser` produces at least one element from a STRUCTURAL set — `div p br table thead tbody tr td th ul ol li dl dt dd blockquote pre h1..h6 hr center font section article header footer` — plus `a` only when it carries a non-empty `href`. Inline-only markup (`b i u em strong span s`) alone stays text. That is what keeps `Use <b> to bold` on the plain-text path.

- [ ] **Step 2: Run it** → FAIL. Then implement and re-run → PASS.

- [ ] **Step 3: Write the failing sanitiser test**

```ts
it("renders paragraphs, lists and a table as React elements");
it("drops <script> together with its contents");                 // <script>alert(1)</script> -> no node mentioning alert
it("drops <style>, <iframe>, <object>, <embed>, <link>, <meta>");
it("drops inline event handlers");                               // <p onclick="alert(1)"> -> no on* prop
it("drops class, id and data-* attributes");
it("keeps a safe inline style and drops the rest");              // color kept; position/z-index/url() dropped
it("renders an http(s)/mailto/tel link as an anchor with rel and target"); 
it("refuses javascript: and data: hrefs");                       // -> span, no href
it("refuses obfuscated schemes");                                // "java\nscript:alert(1)", "JaVaScRiPt:"
it("drops remote images and reports the count");                 // <img src="https://tracker/p.gif"> -> droppedImages 1
it("unwraps an unknown wrapper but keeps its text");             // <custom>hello</custom> -> "hello"
it("preserves text exactly, including '>' quoted lines");
it("never returns a string element that React would inject as HTML");
```

- [ ] **Step 4: Run it** → FAIL, then implement.

Implementation rules (each one is a test above):
- Parse with `new DOMParser().parseFromString(html, "text/html")` — an inert document; nothing loads or runs.
- **Dropped with contents:** `script style iframe object embed link meta base form input button textarea select option svg video audio canvas noscript template`.
- **Allowed tags:** the structural set from Step 1 plus `a strong b em i u s strike small sub sup span code`.
- **Attributes** are never copied wholesale. Per tag: `a` → `href` (scheme-checked), `title`; `td`/`th` → `colspan`, `rowspan`, `align`; `table` → `border`, `cellpadding`, `cellspacing`. Everything else dropped.
- **Inline `style`:** split on `;`, keep only `color, background-color, font-weight, font-style, text-decoration, text-align, font-size, line-height, white-space, border, border-collapse, vertical-align, padding, margin, width, max-width, height`. Drop any declaration whose value matches `/url\s*\(|expression|javascript:|behavior/i`. Cap `font-size` at `1.25rem` so an email cannot shout.
- **Links:** `readSafeHref` accepts `http:`, `https:`, `mailto:`, `tel:` only, after stripping all whitespace and control characters (that is what defeats `java\nscript:`). A refused href renders as a `<span>` with the address in `title`.
- **Images:** never rendered (remote loading and tracking pixels). Count them so the UI can say so once.
- **Text nodes:** emitted verbatim; `\r\n` is left alone for the HTML path (whitespace collapses as in a mail client) and matters only for the text path.

- [ ] **Step 5: Run both files** → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/cms/utils/messageBodyKind.ts src/cms/utils/messageBodyKind.test.ts \
        src/cms/components/message-history/messageBodyNodes.ts \
        src/cms/components/message-history/messageBodyNodes.test.tsx
git commit -m "feat(message-history): detect and safely re-emit email HTML bodies"
```

---

### Task 6: API endpoints

**Files:**
- Create: `src/cms/store/api/caseMessageApi.ts`

**Interfaces:**
- Consumes: the four URLs (Task 1), `CaseMessageListParams` (Task 2).
- Produces: `useGetCaseMessageInboundListQuery`, `useGetCaseMessageOutboundListQuery`, `useGetCaseMessageInboundByIdQuery`, `useGetCaseMessageOutboundByIdQuery` — each `ApiResponse<unknown>` typed, because the payload is the generic `JSON` scalar and its shape is normalised in Task 3.

- [ ] **Step 1: Write the endpoints**

```ts
export const caseMessageApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getCaseMessageInboundList: builder.query<ApiResponse<unknown>, CaseMessageListParams>({
      query: params => ({ url: "/case/message-inbound", params })
    }),
    getCaseMessageOutboundList: builder.query<ApiResponse<unknown>, CaseMessageListParams>({
      query: params => ({ url: "/case/message-outbound", params })
    }),
    getCaseMessageInboundById: builder.query<ApiResponse<unknown>, string>({
      query: id => `/case/message-inbound/${id}`
    }),
    getCaseMessageOutboundById: builder.query<ApiResponse<unknown>, string>({
      query: id => `/case/message-outbound/${id}`
    })
  }),
  overrideExisting: import.meta.env.DEV
});
```

Header comment must state: the four REST keys are the `GQL_CASE_MESSAGE_HISTORY` keys; `caseId: ""` is a real value (Task 1's `preserveInputFields`) and must not be dropped by a caller; **there are deliberately no cache tags** — the feature is read-only, nothing in this app invalidates a message, and `providesTags` on a tag no mutation invalidates changes nothing but invites the impression that a refresh is wired. Do not add a tag to `commonTagTypes` for this feature.

- [ ] **Step 2: Type-check**

Run: `npx tsc -b` → exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/cms/store/api/caseMessageApi.ts
git commit -m "feat(message-history): add the four RTK Query endpoints"
```

---

### Task 7: `MessageBodyRenderer`

**Files:**
- Create: `src/cms/components/message-history/MessageBodyRenderer.tsx`
- Test: `src/cms/components/message-history/MessageBodyRenderer.test.tsx` (`// @vitest-environment jsdom`, `createRoot` + `act`)

**Interfaces:**
- Consumes: `detectMessageBodyKind` (Task 5), `buildMessageBodyNodes` (Task 5).
- Produces: `MessageBodyRenderer` with props `{ body: string; ariaLabel: string }`.

- [ ] **Step 1: Write the failing test**

```ts
it("renders a plain-text body with its line breaks preserved");   // style white-space: pre-wrap on the text container
it("renders an HTML body as elements, not as a text node");
it("keeps a wide table inside an overflow-x container");          // the table's ancestor has overflow-x: auto
it("adds break-words so a long unbroken URL cannot widen the layout");
it("tells the reader once when images were dropped");             // droppedImages > 0 -> one notice node
it("renders nothing (no crash) for an empty body");
```

- [ ] **Step 2: Run it** → FAIL, then implement.

Layout requirements (the Review Focus items):
- One outer `div` with `min-w-0 break-words overflow-hidden text-sm`.
- HTML path: `buildMessageBodyNodes` inside `<div className="space-y-2 [&_table]:max-w-full [&_table]:border-collapse">`; wrap tables in a `div` with `overflow-x-auto` in the re-emitter so a 600px table scrolls instead of stretching.
- Text path: `<div className="whitespace-pre-wrap break-words font-normal">` — this is what preserves `\r\n`, blank lines and `>` quoting from the captured body.
- The notice uses `t("message_history.body.images_blocked")` (added in Task 11). Until then a literal key string is acceptable in the test-only path — the coverage test in Task 11 is what proves the key exists.

- [ ] **Step 3: Run the test** → PASS.

- [ ] **Step 4: Commit**

```bash
git add src/cms/components/message-history/MessageBodyRenderer.tsx src/cms/components/message-history/MessageBodyRenderer.test.tsx
git commit -m "feat(message-history): render HTML and plain-text bodies"
```

---

### Task 8: Outbound status mapping

**Files:**
- Create: `src/cms/utils/caseMessageStatus.ts`
- Test: `src/cms/utils/caseMessageStatus.test.ts`

**Interfaces:**
- Produces:
  - `type OutboundStatusTone = "new" | "sent" | "unknown"`
  - `readOutboundStatus(status: unknown): { tone: OutboundStatusTone; labelKey: string }`
  - `shouldShowStatus(folder: MessageFolder): boolean` → `folder === "sent"`

- [ ] **Step 1: Write the failing test**

```ts
it("maps 0 to New");                                   // labelKey "message_history.status.new"
it("maps 1 to Sent successfully");                      // labelKey "message_history.status.sent"
it("maps 2, -1, null, '1' and 'oops' to Unknown");      // never invented meanings; '1' string is not 1
it("never claims Delivered, Opened or Read");           // no labelKey in the module contains those words
it("shows a status for the Sent folder only");          // shouldShowStatus("sent") true, ("inbox") false
```

Note the string/number split deliberately: the list payload uses a JSON number, and a string `"1"` is not evidence of Sent.

- [ ] **Step 2: Run it** → FAIL, implement, re-run → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/cms/utils/caseMessageStatus.ts src/cms/utils/caseMessageStatus.test.ts
git commit -m "feat(message-history): map outbound status only"
```

---

### Task 9: `useMessageHistory` — folder, paging, selection

**Files:**
- Create: `src/cms/components/message-history/useMessageHistory.ts`
- Test: `src/cms/components/message-history/useMessageHistory.test.tsx` (`jsdom`; mock `@/cms/store/api/caseMessageApi`)

**Interfaces:**
- Consumes: the four query hooks (Task 6), `readCaseMessageListPage` / `readCaseMessageRecord` (Task 3).
- Produces:
  - `useMessageHistory(args: { caseId: string }): UseMessageHistoryResult`
  - `UseMessageHistoryResult` fields: `folder, setFolder, page, pageSize, setPage, setPageSize, items, totalFiltered, totalPage, listState, listError, selectedId, select, detail, detailState, detailError, retry`
  - `listState`/`detailState`: `"loading" | "ready" | "empty" | "error"` / `"idle" | "loading" | "ready" | "error"`

- [ ] **Step 1: Write the failing test**

```ts
const DEFAULT_PAGE_SIZE = 10;

it("requests the inbound operation with caseId '' for the global context");   // params { caseId: "", start: 0, length: 10 }
it("requests the outbound operation when the folder switches to sent");
it("never asks both operations at once");                                      // the inactive hook is skipped
it("sends start = (page - 1) * pageSize");                                     // page 3 -> start 20
it("resets to page 1 when the folder changes");
it("resets to page 1 and clears the selection when caseId changes");
it("renders the error state, not the empty state, for a 401 envelope");
it("shows the empty state only for a genuinely empty array");
it("selects a detail from the folder's own operation");                        // inbox selection never calls the outbound ById
it("never calls a ById operation with an empty id");
it("reads the detail through currentData so a previous selection cannot linger");
it("does not select a message while the list is loading");
```

- [ ] **Step 2: Run it** → FAIL, then implement.

Implementation constraints:
1. `DEFAULT_PAGE_SIZE = 10`, exported for the test.
2. Two list hooks, each with `skip: folder !== "inbox"` / `folder !== "sent"` — that is what makes "reset pagination on switch" unnecessary *and* stops stale Inbox rows being rendered as Sent rows.
3. Read `currentData`, never `data`: RTK Query keeps the previous arg's payload until the new arg succeeds, and a failed new arg never succeeds (the anti-regression lesson).
4. Never put an object literal in a dependency array. Derive `caseId`, `start`, `length` as primitives and key the reset effect on `[caseId, folder]`.
5. `listState` precedence: `isError || page === null` → `"error"`; `isLoading && page === null` → `"loading"`; `items.length === 0` → `"empty"`; else `"ready"`.
6. Selection: keep `selectedId` across paging (the row may disappear; then `detail` falls back to `"error"` with the not-found message), clear it on folder/case change.
7. Two detail hooks, `skip` on `!selectedId || folder !== "inbox"` and `!selectedId || folder !== "sent"` respectively — the ById operation must match the folder.

- [ ] **Step 3: Run the tests** → PASS.

- [ ] **Step 4: Commit**

```bash
git add src/cms/components/message-history/useMessageHistory.ts src/cms/components/message-history/useMessageHistory.test.tsx
git commit -m "feat(message-history): add the folder, paging and selection hook"
```

---

### Task 10: The workspace UI

**Files:**
- Create: `src/cms/components/message-history/MessageFolderTabs.tsx`
- Create: `src/cms/components/message-history/MessageListItem.tsx`
- Create: `src/cms/components/message-history/MessageList.tsx`
- Create: `src/cms/components/message-history/MessageStatusBadge.tsx`
- Create: `src/cms/components/message-history/MessageRecipients.tsx`
- Create: `src/cms/components/message-history/MessageDetail.tsx`
- Create: `src/cms/components/message-history/MessageHistoryWorkspace.tsx`
- Test: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx` (`jsdom`)

**Interfaces:**
- Consumes: everything from Tasks 2–9.
- Produces: `MessageHistoryWorkspace` with props `{ caseId: string; layout?: "page" | "modal" }` — the only component the page and the modal mount.

- [ ] **Step 1: Write the failing workspace test**

```ts
it("opens on the Inbox and marks it as the selected tab");            // aria-selected
it("switches to Sent and requests the outbound operation");
it("renders sender, subject, case id and date for each inbox row");
it("renders NO status badge in the Inbox");                            // the undefined-meaning rule
it("renders 'New' and 'Sent successfully' badges in Sent");
it("renders a Sent row whose payload says direction: 'inbound'");     // folder comes from the request, not the row
it("renders the first recipient plus a +N indicator for several recipients");
it("renders '-' when the recipient list is null");
it("requests the detail from the folder's own operation on click");
it("shows the plain-text body of the captured body verbatim");         // includes the '>' quoted lines
it("shows an error state with a retry action for a failed list read");
it("shows the empty state copy for a genuinely empty list");
it("pages server-side: the second page sends start 10");               // via the shared Pagination
it("renders the case-scoped header only when caseId is set");
```

- [ ] **Step 2: Run it** → FAIL, then build the components.

Layout and accessibility requirements:
- Two-pane master/detail on `md+`; the detail panel replaces the list on small screens (the existing responsive pattern in this repo).
- Folder switch: `role="tablist"` + `role="tab"` buttons with `aria-selected`/`aria-controls`, panel `role="tabpanel"`.
- Each list row is a full-width `<button>` (min 24px target) inside `<li>`; `aria-current` marks the open message; the accessible name is `from / subject / date`, not just the sender.
- Status badge carries its label as TEXT (never colour alone) and only renders when `shouldShowStatus(folder)`.
- Detail: `From / To / CC / BCC / Case / Date`, each rendered as `-` when empty; Inbox emphasises From, Sent emphasises To; body through `MessageBodyRenderer` with its own labelled region.
- Detail paging state: a spinner region with `aria-busy`; on change of selected id, the previous message must not remain visible (Task 9's `currentData` guarantees it).
- `Pagination` is rendered below the list with `pageSizeOptions` default and `disablePageSizeOptions={false}`; wire `startEntry`/`endEntry` as `(page - 1) * pageSize + 1` and `min(page * pageSize, totalFiltered)`.

- [ ] **Step 3: Run the test** → PASS.

- [ ] **Step 4: Commit**

```bash
git add src/cms/components/message-history/*.tsx
git commit -m "feat(message-history): add the Inbox/Sent workspace UI"
```

---

### Task 11: Case modal, trigger button and the global page

**Files:**
- Create: `src/cms/components/message-history/CaseMessageHistoryModal.tsx`
- Create: `src/cms/pages/Case/MessageHistory.tsx`
- Test: `src/cms/components/message-history/MessageHistoryEntryPoints.test.tsx` (`jsdom`; mocks the workspace)
- Modify: `src/cms/components/case/sopCard.tsx` (props + button)
- Modify: `src/cms/components/case/CaseDetailView.tsx` (modal state + render)
- Modify: `src/cms/App.tsx` (route)
- Modify: `src/cms/layout/AppSidebar.tsx` (menu entry)
- Modify: `src/core/layout/SuperTopbar.tsx` (mirrored menu entry)

**Interfaces:**
- Consumes: `MessageHistoryWorkspace` (Task 10).
- Produces: `CaseMessageHistoryModal` with props `{ isOpen: boolean; onClose: () => void; caseId: string }`.

- [ ] **Step 1: Build the modal**

`Modal` from `@/core/components/ui/modal` takes **`isOpen`**, not `open`. It renders `<div className={contentClasses}><div>{children}</div></div>`, so a `flex flex-col` class on `Modal`'s `className` styles that extra wrapper and nothing else — put the column layout on the component's own root element instead:

```tsx
<Modal isOpen={isOpen} onClose={onClose} className="max-w-6xl">
  <div className="flex h-[85vh] flex-col overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="message-history-title">
    {/* header row carries the title with that id, and the close affordance stays Modal's own */}
    <div className="min-h-0 flex-1 overflow-hidden">
      <MessageHistoryWorkspace caseId={caseId} layout="modal" />
    </div>
  </div>
</Modal>
```

Focus: the shared `Modal` closes on `Escape` but does not trap or restore focus. Focus the dialog root on open (`tabIndex={-1}` + `ref.focus()` in an `isOpen` effect) and restore the previously focused element on close. Do **not** modify the shared `Modal` in this task.

- [ ] **Step 2: Add the trigger, next to `Assign Officer`**

In `sopCard.tsx` the button row is lines 248–262. Add `onMessageHistoryClick?: () => void` to `CaseCardProps` and a sibling `<Button>` in that row. `Mail` is **not** yet imported there — add it to the existing `lucide-react` import list (`Clock, User as User_Icon, MessageSquare, Paperclip, ChevronDown, ChevronUp, Maximize2`), or `tsc`/`noUnusedLocals` will fail:

```tsx
{permissions.hasPermission("case.view_history") && caseData.caseId && onMessageHistoryClick &&
  <Button onClick={onMessageHistoryClick} size="sm" variant="outline" className="...">
    <Mail className="w-4 h-4" />
    <span>{t("message_history.action.open")}</span>
  </Button>}
```

Deliberately gated on fewer conditions than the Assign button: a message history is readable on a draft, a closed case and a cancelled case alike, so the `caseVersion`, `cancelAndCloseStatus` and `isHeadingToClose` guards the Assign button needs must not be copied here.

In `CaseDetailView.tsx`, add `const [showMessageHistory, setShowMessageHistory] = useState(false)`, pass `onMessageHistoryClick={() => setShowMessageHistory(true)}` where `onAssignClick` is passed (line ~1537), and render `<CaseMessageHistoryModal isOpen={showMessageHistory} onClose={() => setShowMessageHistory(false)} caseId={initialCaseData?.caseId || ""} />` next to `AssignOfficerModal` (line ~1720).

- [ ] **Step 3: Build the global page and route**

`src/cms/pages/Case/MessageHistory.tsx` reads `useSearchParams()`, passes `caseId={searchParams.get("caseId") ?? ""}` to `MessageHistoryWorkspace layout="page"`, and renders the page title plus a "scoped to case" chip when `caseId` is set.

In `src/cms/App.tsx`, beside `/case/history`:

```tsx
<Route
  path="/message-history"
  element={
    <ProtectedRoute requiredPermissions={["case.view_history"]}>
      <MessageHistoryPage />
    </ProtectedRoute>
  }
/>
```

- [ ] **Step 4: Add both menu entries**

- `src/cms/layout/AppSidebar.tsx` → the `case_management` group, after the `case_history` item: `name: t("navigation.sidebar.main.case_management.nested.message_history")`, `path: "/message-history"`, `permission: permissions.hasPermission("case.view_history")`.
- `src/core/layout/SuperTopbar.tsx` → the `case` group (`navigation.super_app.topbar.more.menu.case.sub_menu.*`), after `history`: `path: "/cms/message-history"` (the topbar renders outside the cms router, so the prefix is required), same permission, plus an icon from the already-imported lucide set (`Mail`).

Both files are hand-maintained; a sidebar-only entry is the documented recurring mistake.

- [ ] **Step 5: Write the entry-point tests**

The page and the modal are thin, but they own the two contracts the workspace cannot see: the query-string → `caseId` mapping and the dialog's open/focus behaviour. Mock `MessageHistoryWorkspace` and assert the prop it receives.

```ts
it("reads caseId from the query string and passes it to the workspace");   // /message-history?caseId=D261217-00002
it("passes an empty caseId when the query string carries none");           // global context
it("renders no dialog content while isOpen is false");                     // Modal returns null
it("moves focus into the dialog on open and restores it on close");        // document.activeElement
```

Run: `npx vitest run src/cms/components/message-history/MessageHistoryEntryPoints.test.tsx` → PASS.

- [ ] **Step 6: Type-check and lint**

Run: `npx tsc -b` then `pnpm lint`
Expected: both clean. `noUnusedLocals` will catch a forgotten icon import.

- [ ] **Step 7: Commit**

```bash
git add src/cms/components/message-history/CaseMessageHistoryModal.tsx src/cms/pages/Case/MessageHistory.tsx \
        src/cms/components/message-history/MessageHistoryEntryPoints.test.tsx \
        src/cms/components/case/sopCard.tsx src/cms/components/case/CaseDetailView.tsx \
        src/cms/App.tsx src/cms/layout/AppSidebar.tsx src/core/layout/SuperTopbar.tsx
git commit -m "feat(message-history): add the case modal, trigger button and global page"
```

---

### Task 12: i18n catalogs + coverage test

**Files:**
- Modify: `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json`
- Create: `src/cms/components/message-history/messageHistoryI18n.test.ts`

Keys (all three catalogs, same block `message_history`):

```
title, subtitle_global, scope_case
folder.inbox, folder.sent
list.sender, list.recipient, list.more_recipients, list.no_subject,
list.loading, list.empty.inbox, list.empty.sent,
list.empty.global_inbox, list.empty.global_sent, list.error, list.retry
detail.from, detail.to, detail.cc, detail.bcc, detail.case, detail.date,
detail.body, detail.loading, detail.error, detail.select_prompt
status.new, status.sent, status.unknown, status.label
body.images_blocked
action.open
navigation.sidebar.main.case_management.nested.message_history
navigation.super_app.topbar.more.menu.case.sub_menu.message_history
```

Interpolation follows the repo's `.replace("_X_", value)` convention (`Pagination` does the same): `list.more_recipients` = `"_COUNT_"`-style with a `+` prefix, `scope_case` carries `_CASE_`.

- [ ] **Step 1: Insert the block by splicing text, not by re-serialising**

Write a throwaway `.mjs` script that: reads the file as text; detects its own line ending (`text.includes("\r\n") ? "\r\n" : "\n"`); asserts a unique anchor occurs exactly once; splices the new block in with that line ending and the file's 2-space indentation; runs `JSON.parse` on the result **before** writing; then writes. Anchor on the top-level `  "knowledge": {` line (top-level keys are indented two spaces; nested ones are not).

Then check the diff is additive:

Run: `git diff --stat public/i18n`
Expected: a few dozen inserted lines per file and nothing else. A rewritten file (thousands of changed lines) means the script re-serialised — revert and splice instead.

- [ ] **Step 2: Write the coverage test**

Mirror `src/core/components/custom-dashboard/widgets/i18nCoverage.test.ts`: scan `src/cms/components/message-history` and `src/cms/pages/Case/MessageHistory.tsx` for `message_history.` and `navigation.*message_history` literals (comments excluded when they quote a key), resolve each against the three real catalogs, and assert the missing list is empty. Also assert both `navigation` keys resolve, and that the number of scanned keys is greater than 30 so a broken scan cannot pass silently.

- [ ] **Step 3: Run it**

Run: `npx vitest run src/cms/components/message-history/messageHistoryI18n.test.ts`
Expected: PASS. If it fails, the message names the missing `language: key` pair — fix the catalog, not the test.

- [ ] **Step 4: Commit**

```bash
git add public/i18n/en.json public/i18n/th.json public/i18n/cn.json \
        src/cms/components/message-history/messageHistoryI18n.test.ts
git commit -m "feat(message-history): add en/th/cn labels with a coverage guard"
```

---

### Task 13: Full verification

- [ ] **Step 1: Types, lint, tests**

```bash
npx tsc -b
pnpm lint
pnpm test
```

Expected: `tsc` exit 0; lint clean; every test green, including the new files. Paste the actual counts into the report — do not write "tests pass" without the run.

- [ ] **Step 2: Mapping validation, same endpoint as the baseline**

```bash
node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql
```

Expected: `validated 350`, failures **31** (the measured pre-change baseline; none of the 31 may be in `caseMessageHistoryQueries.ts`).

- [ ] **Step 3: Browser smoke, if credentials are available**

Open `/cms/message-history`, then `/cms/message-history?caseId=<a real case>`, then the case screen's new button. Confirm in the network tab: `GET /case/message-inbound` sent with `caseId: ""` in `variables.input`, the response rendered, no request carrying a username, and no console error. If no session is available, say so plainly in the report rather than implying it was checked.

- [ ] **Step 4: Update the anti-regression skill**

Add one lesson if any of these traps was hit during implementation (they are the likely ones): a mapping losing `""`; `/case/:id` shadowing a new `/case/...` key; a `direction` field contradicting the endpoint it came from.

- [ ] **Step 5: Report**

Answer the 14 points in the spec's §16 with measured values: files created/modified, the introspection output, the baseline-vs-after validator counts, the test counts, and the known gaps (`direction` unreliable; inbound `status` undefined; inbound operations unverified against live data because the captured document has no response for them; no focus trap in the shared `Modal`).
