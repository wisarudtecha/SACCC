# Message History — Email Preview & Individual Manual Send: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add "review the backend's escalation preview, edit one email, send it" and "compose one email manually (optional template prefill)" to the existing Message History feature and to the Case Detail screen, sending through the single existing `SendCaseEscalationManual` operation.

**Architecture:** One shared send surface (`SharedSendEmail`) inside one overlay shell (`SendEmailDrawer`), mounted by two entry points (case-scoped Message History, Case Detail). Two sending modes share one form, one validation module, one payload builder and one RTK mutation. Preview state is split into an immutable `original` (exactly the API response, never mutated) and a per-item `drafts` map keyed by a client-only id, so editing one item cannot reach another and switching selection cannot lose edits. Everything that already exists is reused: `RichTextEditor`, `PlaceholderSelector`/`useEmailPlaceholders`, `PlaceholderChipInput`, `EscalationTemplateSelect`, `useGetMessageTemplatesQuery`/`useGetMessageTemplateByIdQuery`, `MessageBodyRenderer` (the allowlist re-emitter — the project's only HTML sanitiser), `hasHttpStyleEnvelopeFailure`, `readMutationError`, `Modal`.

**Tech Stack:** React 19 + TypeScript (strict, `noUnusedLocals`/`noUnusedParameters`), Redux Toolkit / RTK Query via `baseApi` + `hybridBaseQuery` (REST-shaped endpoints auto-mapped to GraphQL by `GQL_MAP`), Tiptap 3 through `@/core/components/rich-text`, Tailwind v4, Vitest (`pnpm test`) with jsdom only in files that opt in via `// @vitest-environment jsdom`, i18n catalogs in `public/i18n/{en,th,cn}.json`.

**Spec:** the implementation prompt delivered in this conversation (§1–§18), plus two verified contract sources:
- `src/cms/mocks/caseEscalationCURL.sh` — captured `GetCaseEscalationPreview` and `SendCaseEscalationManual` request/response samples.
- Live introspection of `https://cc-bff-stg.one-sky.ai/graphql` (2026-12-18, anonymous, read-only):

```
Query.CaseEscalation.GetCaseEscalationPreview(input: CaseEscalationPreviewInput!): ApiResponse
Mutation.CaseEscalation.SendCaseEscalationManual(input: CaseEscalationManualInput!): ApiResponse
CaseEscalationPreviewInput { caseId: String! }
CaseEscalationManualInput { channel: String!, caseId: String!, email: EscalationEmailInput }
EscalationEmailInput { to: [String!]!, cc: [String!], bcc: [String!], subject: String!, body: String! }
ApiResponse { status: String, msg: String, data: JSON, desc: String }
```

## Global Constraints

- One email per request. No Send All, no batch, no bulk retry, no automatic retry on failure.
- `channel` is always the literal `"email"`.
- Never send `from`, `contentType`, `msgId`, template id, or the client-side preview id.
- `to` is required and must be non-empty; `subject` and `body` are required and must be non-empty. `cc`/`bcc` may be empty arrays (they are `[String!]`, nullable — omitting them is allowed, sending `[]` is allowed and simpler).
- Every outgoing `body` is HTML. HTML arrives as-is from the preview API *when it is HTML*; plain text is converted by the frontend before it can be sent.
- The backend replaces `{{token}}` placeholders in subject and body. The frontend never substitutes them and never rewrites the token syntax.
- The preview response carries no level number, no rule type, no message id. Labels are `Email 1`, `Email 2`, … and the client id (`preview-1`) is never sent.
- Preview items are shown in backend response order, once — one request returns the whole collection.
- Global Message History (`caseId === ""`) stays read-only: no send entry point renders there.
- No new sanitisation library, no `dangerouslySetInnerHTML`, no second HTML renderer: reading surfaces use `MessageBodyRenderer`.
- Every new user-visible string is a catalog key present in **`en`, `th` and `cn`**; keys built from a template literal must be registered in `DYNAMIC_KEY_FAMILIES` in `src/cms/components/message-history/messageHistoryI18n.test.ts`.
- `git add` explicit paths only — the working tree carries unrelated uncommitted work. Every commit message ends with:
  `Co-authored-by: Monarch <sky-ai@skyai.co.th>` and `AI-Assisted: Monarch (org-default)`.
- Verification is per task: `npx tsc -b`, `pnpm lint`, `pnpm test <paths>`. `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql` must stay at **350 entries / 34 failures** (measured baseline 2026-12-18; the 34 are pre-existing).

## Review Focus

Input classes and failure modes the spec implies but no task's happy-path test exercises. Each line below is pinned by a test in the named task.

1. **A preview body that is plain text, not HTML** — the captured staging payload is `"body": "Case Number : D261215-00008\nCase Type : …"`. A reasonable person expects the editor to show paragraphs and the recipient to receive paragraphs, not one run-on line. (Task 4)
2. **Editing preview item 2, then item 3, then back to 2** — a reasonable person expects their item-2 edit to still be there and item 3 untouched. (Task 5)
3. **Selecting a template after typing a subject and a body** — subject must survive; body replacement must be acknowledged, not silent. (Task 8)
4. **Plain-text mode with `{{case.id}}`, `<`, `&` and a blank line** — placeholders intact, angle brackets escaped, paragraphs preserved, body submitted as HTML. (Task 4/Task 9)
5. **A rejected send (401 envelope with HTTP 200)** — a reasonable person expects "not sent" plus their draft still on screen, never a success message over an unsent email. (Task 7)
6. **Sending the same preview item twice** — the second attempt must be refused in the UI once the first is confirmed sent. (Task 6)
7. **Global Message History (`caseId: ""`)** — no send entry point at all. (Task 10)

---

## Task 1: Reusable HTML ↔ plain-text utilities

**Files:**
- Create: `src/core/utils/plainTextToHtml.ts` (plain → HTML and HTML → plain, pure)
- Test: `src/core/utils/plainTextToHtml.test.ts` (`// @vitest-environment jsdom` — `htmlToPlainText` parses)

**Interfaces:**
- Produces:
  - `plainTextToHtml(text: string): string`
  - `htmlToPlainText(html: string): string`
  - `escapeHtmlText(text: string): string`

Behaviour contract:
- `escapeHtmlText` escapes `&`, `<`, `>`, `"`, `'` (`&amp; &lt; &gt; &quot; &#39;`), in that order (`&` first).
- `plainTextToHtml` splits on `/\r\n|\r|\n/`, emits one `<p>escaped</p>` per non-empty line, one `<p><br></p>` per blank line, drops trailing blank lines, returns `""` for empty/whitespace-only input. `{{token}}` survives verbatim (braces are not escaped).
- `htmlToPlainText` parses with an inert `DOMParser` document, walks block elements and `<br>` to line breaks, joins with `\n`, decodes entities via `textContent`, never returns `<p>`/`<br>` text, and returns `""` for empty input.

- [ ] **Step 1: Write the failing test**

```ts
// src/core/utils/plainTextToHtml.test.ts  (// @vitest-environment jsdom)
import { describe, expect, it } from "vitest";
import { htmlToPlainText, plainTextToHtml } from "./plainTextToHtml";

describe("plainTextToHtml", () => {
  it("wraps each line in its own paragraph and keeps tokens verbatim", () => {
    expect(plainTextToHtml("Hello {{customerName}}\n\nYour case {{case.id}} has been updated.")).toBe(
      "<p>Hello {{customerName}}</p><p><br></p><p>Your case {{case.id}} has been updated.</p>"
    );
  });

  it("escapes markup characters instead of interpreting them", () => {
    expect(plainTextToHtml("Use <b> & </p>")).toBe("<p>Use &lt;b&gt; &amp; &lt;/p&gt;</p>");
  });

  it("returns an empty string for blank input and drops trailing blank lines", () => {
    expect(plainTextToHtml("")).toBe("");
    expect(plainTextToHtml("one\n\n")).toBe("<p>one</p>");
  });

  it("round-trips through htmlToPlainText with line breaks intact", () => {
    const source = "Line one\nLine <two> & three\n\nAfter a blank line {{case.id}}";
    expect(htmlToPlainText(plainTextToHtml(source))).toBe(source);
  });
});
```

- [ ] **Step 2: Run it, expect failure**

Run: `npx vitest run src/core/utils/plainTextToHtml.test.ts`
Expected: FAIL — cannot resolve `./plainTextToHtml`.

- [ ] **Step 3: Implement the module** at `src/core/utils/plainTextToHtml.ts` (file name `plainTextToHtml.ts`; export all three functions). `htmlToPlainText` uses `DOMParser`, treats `p div h1..h6 li blockquote pre tr br` as line boundaries, and never emits raw tag text.

- [ ] **Step 4: Run it, expect pass** — `npx vitest run src/core/utils/plainTextToHtml.test.ts` → 4 passed.
- [ ] **Step 5: Commit** — `git add src/core/utils/plainTextToHtml.ts src/core/utils/plainTextToHtml.test.ts`

---

## Task 2: Preview response model

**Files:**
- Create: `src/cms/types/caseEscalationSend.ts`
- Create: `src/cms/utils/caseEscalationPreview.ts`
- Test: `src/cms/utils/caseEscalationPreview.test.ts`

**Interfaces:**
- Produces:
  - `interface EscalationPreviewEmail { to: string[]; cc: string[]; bcc: string[]; subject: string; body: string }`
  - `interface EscalationPreviewItem { clientId: string; index: number; email: EscalationPreviewEmail }`
  - `interface SendCaseEscalationInput { channel: "email"; caseId: string; email: EscalationPreviewEmail }`
  - `readCaseEscalationPreview(response: unknown): EscalationPreviewItem[] | null` — `null` on a failed read, `[]` on a genuinely empty collection.
  - `readCaseEscalationPreviewFailureMessage(response: unknown): string`
- Consumes: `hasHttpStyleEnvelopeFailure`, `readHttpStyleFailureMessage` (`@/core/utils/httpEnvelopeFailure`), `detectMessageBodyKind` (`@/cms/utils/messageBodyKind`), `plainTextToHtml` (Task 1).

Rules:
- Envelope checked **before** the payload (`hasHttpStyleEnvelopeFailure`) — a `status: "401"` read is `null`, never an empty list.
- Accept `data` as an array; a non-array (including `null`, which `normalizeToApiResponse` turns into `[]`… but also `{}`) that is not an array → `null` **only when** the envelope is also suspicious; a missing `data` key with a success envelope → `[]`.
- Each item: `clientId` = `preview-1`, `preview-2`, … in response order; `index` = 1-based position (drives the `Email N` label); no level/type/msgId is read, derived or invented.
- Recipients normalised through the same rules as `readRecipients` in `caseMessageResponse.ts` (strings, trimmed, blanks dropped) — arrays only, missing → `[]` (the send input needs arrays, not `null`).
- Body: `detectMessageBodyKind(raw) === "html" ? raw : plainTextToHtml(raw)` — measured: the captured payload is plain text with `\n`.

- [ ] **Step 1: Write the failing test** with a fixture copied from the captured payload (3 items, mixed `cc`/`bcc` presence):

```ts
it("keeps backend order and labels items by position, inventing no level", () => {
  const items = readCaseEscalationPreview(envelopeWithThreeEmails());
  expect(items).toHaveLength(3);
  expect(items?.map(i => i.clientId)).toEqual(["preview-1", "preview-2", "preview-3"]);
  expect(items?.map(i => i.index)).toEqual([1, 2, 3]);
  expect(JSON.stringify(items)).not.toMatch(/level|msgId|ruleType/i);
});

it("normalises a plain-text loop body into html paragraphs and keeps tokens", () => {
  const [first] = readCaseEscalationPreview(envelopeWithPlainTextBody())!;
  expect(first.email.body).toBe("<p>Case Number : D261215-00008</p><p>Case Type : Accident</p>");
});

it("leaves an html body byte-identical", () => { /* expect(body).toBe(source) */ });

it("returns null for a rejected read and [] for an empty collection", () => {
  expect(readCaseEscalationPreview({ status: "401", msg: "Unauthorized", data: null })).toBeNull();
  expect(readCaseEscalationPreview({ status: "0", msg: "OK", data: [] })).toEqual([]);
});

it("never returns null recipients", () => { /* cc: null -> [] */ });
```

- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement** the types and the reader.
- [ ] **Step 4: Run → pass** (`npx vitest run src/cms/utils/caseEscalationPreview.test.ts`).
- [ ] **Step 5: Commit** — the three paths, explicitly.

---

## Task 3: GraphQL mapping + RTK endpoints + cache tag

**Files:**
- Create: `src/cms/store/api/graphql/caseEscalationSendQueries.ts`
- Create: `src/cms/store/api/caseEscalationSendApi.ts`
- Modify: `src/core/utils/gqlMapper.ts` (import + spread **above** `...GQL_CASE`)
- Modify: `src/core/store/api/baseApi.ts` (`commonTagTypes` += `"CaseMessage"`)
- Modify: `src/cms/store/api/caseMessageApi.ts` (outbound list gains `providesTags: ["CaseMessage"]`, header comment updated — the "NO CACHE TAGS" note must now say why this one exists)
- Test: `src/cms/store/api/graphql/caseEscalationSendQueries.test.ts`

**Interfaces:**
- Endpoints (names free as of 2026-12-18 — verified by grep, no collision on `baseApi`):
  - `getCaseEscalationPreview: query<ApiResponse<unknown>, string>` → url `/case/caseId/${caseId}/escalation-preview`
  - `sendCaseEscalationManual: mutation<ApiResponse<unknown>, SendCaseEscalationInput>` → `POST /case/escalation-manual`, `invalidatesTags: ["CaseMessage"]`
  - both exported as hooks; `overrideExisting: import.meta.env.DEV`.

Decisions that are load-bearing:
- The preview URL keeps the REST shape `/case/caseId/{caseId}/escalation-preview`; the mapper derives `input.caseId` from the path parameter, so REST and GraphQL agree (`CaseEscalationPreviewInput.caseId: String!`).
- Every GQL entry is a **full object literal** — `scripts/validate-gql-map.mjs` reads the file as text and cannot see a spread (already paid for once in `caseMessageHistoryQueries.ts`).
- Registration order: the new group is spread **above** `...GQL_CASE`, because `/case/:id` compiles to `^/case/([^/]+)$` and `/case/escalation-manual` would match its shape if a `POST` were ever added there.
- `preserveInputFields: ["cc", "bcc"]` is **not** needed at the top level (they are nested inside `email`, and `buildGraphQLQuery` only strips top-level empties) — but the test asserts `email.cc: []` survives the mapper, because that is exactly the kind of assumption that silently drops a field.
- The tag name must be registered in `commonTagTypes`; an unregistered tag is inert, and `"CaseMessage"` is the tag the outbound list will provide. Reuse it rather than minting a second name.

- [ ] **Step 1: Write the failing test** — three assertions:
  1. `/case/caseId/D261215-00008/escalation-preview` + GET resolves to `CaseEscalation.GetCaseEscalationPreview` and is **not** captured by `GQL_CASE`'s `/case/caseId/:id`.
  2. `/case/escalation-manual` + POST builds a document with `variables.input.email.cc === []` and `channel === "email"`, and contains none of `from`, `contentType`, `msgId`.
  3. Both entries carry `root`, `operationName`, `inputType` and `fields` as literals (the validator's own requirement) — assert on the exported object.
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Verify the mapping against the real schema**

Run: `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql`
Expected: `validated 352 GQL_MAP entries … FAIL - 34 entries` and **neither new path** in the failure list (baseline 350/34 recorded 2026-12-18; the 34 are pre-existing).

- [ ] **Step 5: Run tsc + the mapping test**, then **commit** the five paths explicitly.

---

## Task 4: Preview draft state (the heart of the feature)

**Files:**
- Create: `src/cms/components/message-history/send/previewDraftState.ts` (pure, no React)
- Test: `src/cms/components/message-history/send/previewDraftState.test.ts`

**Interfaces:**
- Produces:
  - `type PreviewSendStatus = "ready" | "sending" | "sent" | "failed"`
  - `interface SendEmailDraft { to: string[]; cc: string[]; bcc: string[]; subject: string; body: string }`
  - `type PreviewDraftMap = Readonly<Record<string, SendEmailDraft>>`
  - `createPreviewDrafts(items: readonly EscalationPreviewItem[]): PreviewDraftMap`
  - `updatePreviewDraft(drafts: PreviewDraftMap, clientId: string, patch: Partial<SendEmailDraft>): PreviewDraftMap`
  - `resetPreviewDraft(drafts: PreviewDraftMap, item: EscalationPreviewItem): PreviewDraftMap`
  - `isDraftDirty(draft: SendEmailDraft, item: EscalationPreviewItem): boolean`
  - `createPreviewStatuses(items: readonly EscalationPreviewItem[]): Record<string, PreviewSendStatus>`
  - `setPreviewStatus(statuses, clientId, status): Record<string, PreviewSendStatus>`
- Consumes: `EscalationPreviewItem` (Task 2).

Rules: every function returns a **new** object, copies the untouched entries by reference, and never mutates its arguments. `updatePreviewDraft` ignores an unknown `clientId` (returns `drafts` unchanged — no phantom item appears). Cloning on write is per-item (`{ ...drafts, [id]: { ...draft, ...patch } }`), which is what makes "editing one item cannot touch another" true by construction rather than by discipline.

- [ ] **Step 1: Write the failing test — this is acceptance criterion B ("editing one item does not change another") in executable form**

```ts
it("edits only the addressed draft and leaves every other draft byte-identical", () => {
  const items = threePreviewItems();
  const drafts = createPreviewDrafts(items);
  const next = updatePreviewDraft(drafts, "preview-2", { subject: "Edited two", body: "<p>Edited</p>" });

  expect(next["preview-2"].subject).toBe("Edited two");
  expect(next["preview-1"]).toEqual(drafts["preview-1"]);
  expect(next["preview-3"]).toEqual(drafts["preview-3"]);
  expect(next["preview-1"]).not.toBe(next["preview-3"]);
});

it("never mutates the original preview items", () => {
  const items = threePreviewItems();
  const snapshot = JSON.parse(JSON.stringify(items));
  const edited = updatePreviewDraft(createPreviewDrafts(items), "preview-1", { subject: "x" });
  expect(items).toEqual(snapshot);
  expect(items[0].email.subject).not.toBe(edited["preview-1"].subject);
});

it("keeps an edited draft when the selection moves away and back", () => {
  // selection is the component's state; this asserts the STORE keeps the edit
  const drafts = updatePreviewDraft(createPreviewDrafts(threePreviewItems()), "preview-1", { body: "<p>kept</p>" });
  expect(drafts["preview-1"].body).toBe("<p>kept</p>");
});

it("ignores an unknown client id instead of adding an item", () => {
  const drafts = createPreviewDrafts(threePreviewItems());
  expect(updatePreviewDraft(drafts, "preview-9", { subject: "ghost" })).toBe(drafts);
});

it("drops the edit when the reader asks to discard it", () => {
  const [first] = threePreviewItems();
  const drafts = updatePreviewDraft(createPreviewDrafts(threePreviewItems()), "preview-1", { subject: "discard me" });
  const reset = resetPreviewDraft(drafts, first);
  expect(reset["preview-1"].subject).toBe(first.email.subject);
  expect(isDraftDirty(reset["preview-1"], first)).toBe(false);
  expect(isDraftDirty(drafts["preview-1"], first)).toBe(true);
});
```

- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Run → pass.**
- [ ] **Step 5: Commit.**

---

## Task 5: Send model — validation, payload mapping, send outcome

**Files:**
- Create: `src/cms/components/message-history/send/sendEmailModel.ts`
- Test: `src/cms/components/message-history/send/sendEmailModel.test.ts`

**Interfaces:**
- Produces:
  - `const EMAIL_PATTERN` / `isValidEmailAddress(value: string): boolean`
  - `interface SendEmailDraftErrors { to?: "required" | "invalid"; cc?: "invalid"; bcc?: "invalid"; subject?: "required"; body?: "required" }`
  - `validateSendEmailDraft(draft: SendEmailDraft, options: { bodyIsHtml: boolean }): SendEmailDraftErrors`
  - `buildSendCaseEscalationInput(caseId: string, draft: SendEmailDraft): SendCaseEscalationInput`
  - `readSendOutcome(response: unknown): { ok: boolean; message: string }`
  - `isBodyEmpty(html: string): boolean` — delegates to `isRichTextHtmlEmpty` from `@/core/utils/richTextSchema` so `<p></p>` and `<p><br></p>` are empty while `{{token}}` is content.
- Consumes: `hasHttpStyleEnvelopeFailure`, `readHttpStyleFailureMessage`, `isRichTextHtmlEmpty`.

Rules: `buildSendCaseEscalationInput` emits exactly `{ channel, caseId, email: { to, cc, bcc, subject, body } }`, trims addresses, de-duplicates within each field case-insensitively, and drops blank entries. `readSendOutcome` reads the envelope, not the payload; `ok` is false for a conclusive failure **and** for an HTTP-style code ≥ 400, and carries the server's own sentence.

- [ ] **Step 1: Write the failing test** — the payload assertions are acceptance criterion D, and one test is Review Focus 5:

```ts
it("maps a draft to exactly the documented input, with no from/contentType/msgId", () => {
  const input = buildSendCaseEscalationInput("D261215-00008", {
    to: [" a@x.com ", "A@X.com", ""], cc: [], bcc: ["b@y.com"], subject: "Hi {{case.id}}", body: "<p>x</p>"
  });
  expect(input).toEqual({
    channel: "email",
    caseId: "D261215-00008",
    email: { to: ["a@x.com"], cc: [], bcc: ["b@y.com"], subject: "Hi {{case.id}}", body: "<p>x</p>" }
  });
  expect(Object.keys(input)).toEqual(["channel", "caseId", "email"]);
  expect(Object.keys(input.email).sort()).toEqual(["bcc", "body", "cc", "subject", "to"]);
});

it("requires a recipient, a subject and a non-empty body", () => {
  expect(validateSendEmailDraft(emptyDraft(), { bodyIsHtml: true })).toEqual(
    { to: "required", subject: "required", body: "required" }
  );
  expect(validateSendEmailDraft({ ...emptyDraft(), to: ["not-an-email"] }, { bodyIsHtml: true }).to).toBe("invalid");
  expect(validateSendEmailDraft({ ...emptyDraft(), body: "<p></p>" }, { bodyIsHtml: true }).body).toBe("required");
  expect(validateSendEmailDraft({ ...emptyDraft(), body: "{{case.id}}" }, { bodyIsHtml: true }).body).toBeUndefined();
});

it("reads a 401-over-HTTP-200 answer as NOT sent", () => {
  expect(readSendOutcome({ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }))
    .toEqual({ ok: false, message: "Unauthorized" });
  expect(readSendOutcome({ status: "0", msg: "Success", data: null, desc: "" })).toEqual({ ok: true, message: "Success" });
});
```

- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run → pass.**
- [ ] **Step 5: Commit.**

---

## Task 6: Recipient tag input + shared form fields

**Files:**
- Create: `src/cms/components/message-history/send/EmailRecipientInput.tsx`
- Create: `src/cms/components/message-history/send/SendEmailFields.tsx` (To / CC / BCC / Subject / body slot)
- Test: `src/cms/components/message-history/send/EmailRecipientInput.test.tsx` (`// @vitest-environment jsdom`)

**Interfaces:**
- `EmailRecipientInputProps { id: string; label: string; value: string[]; onChange: (next: string[]) => void; error?: "required" | "invalid"; disabled?: boolean; hint?: string }`
- `SendEmailFieldsProps { draft; onPatch: (patch: Partial<SendEmailDraft>) => void; errors; disabled; placeholderSource; bodySlot: ReactNode }`

Rules (accessibility skill, applied): the field is a labelled `<input type="text">` inside a group with `role="group"` + `aria-label`; Enter **and** the Add control both commit; Backspace on an empty input removes the last chip; each chip's remove control is a real `<button type="button" aria-label="Remove <address>">`; the error text is referenced via `aria-describedby` and the input gets `aria-invalid`; chips are ≥ 24 × 24 px; the group never loses focus when a chip is removed. Duplicates are refused case-insensitively *in the component* and again in `buildSendCaseEscalationInput`.

Subject uses the existing `PlaceholderChipInput` (labels from `toPlaceholderLabels`) plus a `PlaceholderSelector` whose `onSelect` calls the input handle's `insert`, then restores focus. This is the same wiring the escalation subjects already use — copy it from `CaseEscalationForm`, do not re-invent it.

- [ ] **Step 1: Write the failing test** — add by Enter, reject an invalid address with a visible `role="alert"`, refuse a duplicate, remove a chip with its own button, and keep the caret in the input after adding.
- [ ] **Step 2:** run, expect FAIL → **Step 3** implement → **Step 4** run, expect pass → **Step 5** commit.

---

## Task 7: Body editor with the two input modes

**Files:**
- Create: `src/cms/components/message-history/send/SendEmailBodyEditor.tsx`
- Test: `src/cms/components/message-history/send/SendEmailBodyEditor.test.tsx` (`// @vitest-environment jsdom`)

**Interfaces:**
- `interface SendEmailBodyDraft { mode: "html" | "text"; html: string; text: string }`
- `SendEmailBodyEditorProps { value: SendEmailBodyDraft; onChange: (next: SendEmailBodyDraft) => void; disabled; error?: "required"; placeholderSource; labels: Record<string,string>; removeLabel: (label: string) => string }`
- Produces the sender's HTML through one pure helper: `resolveBodyHtml(value: SendEmailBodyDraft): string` → `mode === "html" ? value.html : plainTextToHtml(value.text)`.

Rules:
- HTML mode renders `RichTextEditor` with `renderToolbarActions`/`renderFooterActions` carrying a `PlaceholderSelector` (`align="end"` inside the drawer) and `tokenChips` built from the placeholder source.
- Text mode renders a `<textarea>` with the same placeholder insert at the caret via `insertPlaceholderToken` + a `ref` to restore focus and selection.
- Switching **html → text** converts with `htmlToPlainText` (content preserved, formatting lost — the mode switch says so in its hint); switching **text → html** converts with `plainTextToHtml`. Neither direction clears the other field, so switching back and forth cannot lose text.
- The mode control is a two-button `role="group"` with `aria-pressed`, not a `<select>` (no native constraint surprises).
- Empty-state validation uses `isBodyEmpty` on the resolved HTML in both modes.

- [ ] **Step 1: Write the failing test** — plain mode with `{{case.id}}`, `<` and `&`, a blank line; assert `resolveBodyHtml` escapes, keeps the token, produces paragraphs; assert the same draft in html mode returns its HTML untouched; assert switching to text and back preserves the text.
- [ ] **Step 2–5:** as above.

---

## Task 8: SharedSendEmail — mode selector, preview mode, compose mode

**Files:**
- Create: `src/cms/components/message-history/send/useEscalationPreview.ts`
- Create: `src/cms/components/message-history/send/SendEmailModeSelector.tsx`
- Create: `src/cms/components/message-history/send/SendEmailPreviewList.tsx`
- Create: `src/cms/components/message-history/send/SendEmailPreviewPanel.tsx`
- Create: `src/cms/components/message-history/send/SendEmailComposePanel.tsx`
- Create: `src/cms/components/message-history/send/SharedSendEmail.tsx`
- Test: `src/cms/components/message-history/send/SharedSendEmail.test.tsx`

**Interfaces:**
- `useEscalationPreview(caseId: string)` → `{ state: "loading" | "ready" | "empty" | "error"; items; drafts; statuses; selectedId; select; patchDraft; resetDraft; retry; errorMessage }`. One `useGetCaseEscalationPreviewQuery(caseId, { skip: !caseId })`; items/drafts seeded **once** per successful response (keyed on the response reference), so a refetch after a send cannot wipe an in-progress edit.
- `SharedSendEmailProps { caseId: string; onClose: () => void; onSent: () => void; initialMode?: "preview" | "compose" }`.
- Compose panel consumes `useGetMessageTemplatesQuery({ type: "email", start: 0, length: 20 })` and `EscalationTemplateSelect` (presentational, memoised options already), and `useGetMessageTemplateByIdQuery(selectedTemplateId, { skip: !selectedTemplateId })` for the body.

Rules:
- Mode selector switches between `Preview` and `Compose`; **Compose never calls the preview operation** (`useEscalationPreview` is only mounted by the preview panel — or gated with `skip` until the preview tab is first opened).
- Preview list: neutral labels from `t("message_history.send.preview.item_label", { index })` → `Email 1`…, subject, To/CC counts, a body excerpt rendered through `MessageBodyRenderer` (allowlist re-emitter), and a per-item status badge (`ready`/`sending`/`sent`/`failed`). One row selected at a time; selecting another row keeps every draft.
- Per-item Send button only on the selected item (there is no bulk control anywhere in this tree).
- An item whose status is `sent` shows no Send button and its fields are read-only, so the same email cannot be sent twice in the session.
- Selecting a different template while the body is dirty asks first, **inline** (`role="alertdialog"` inside the panel: "Replace the body with <name>?" / Replace / Keep), because a third dialog layer inside the drawer inside the history dialog would be a focus trap inside a focus trap.
- Template prefill sets **body only** and switches the body mode to `html`; it never touches subject, recipients or the case id.

- [ ] **Step 1: Write the failing test — Review Focus 3 (template prefills body only) and the draft-retention behaviour at component level**

```ts
it("prefills the body from a template and leaves the typed subject alone", async () => {
  // render compose, type subject "Typed subject", pick template A (body "<p>From A</p>")
  expect(subjectFieldValue()).toBe("Typed subject");
  expect(editorHtml()).toBe("<p>From A</p>");
});

it("asks before replacing an edited body, and keeps it when the answer is Keep", async () => { /* alertdialog visible; body unchanged */ });

it("keeps item 2's edit after selecting item 3 and coming back", async () => {
  await editSelectedPreviewBody("<p>two</p>");     // item 2 selected
  await selectPreviewItem(3);
  await selectPreviewItem(2);
  expect(editorHtml()).toBe("<p>two</p>");
  expect(editorHtmlForItem(3)).toBe("<p>three-original</p>");
});
```

- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement** the panels and the hook.
- [ ] **Step 4: Run → pass.**
- [ ] **Step 5: Commit.**

---

## Task 9: Confirmation, send action, result states

**Files:**
- Create: `src/cms/components/message-history/send/SendEmailConfirmation.tsx`
- Create: `src/cms/components/message-history/send/SendEmailDrawer.tsx`
- Modify: `SharedSendEmail.tsx` (owns the two-step flow)
- Test: `src/cms/components/message-history/send/SendEmailDrawer.test.tsx`

**Interfaces:**
- `SendEmailDrawerProps { isOpen: boolean; onClose: () => void; caseId: string; onSent?: (clientId?: string) => void }` — overlay shell: `position: fixed inset-0`, backdrop, panel `role="dialog" aria-modal="true" aria-labelledby`, `fixed inset-y-0 end-0 w-full sm:max-w-2xl` (full screen below `sm`), Escape closes, focus moves in on open and returns to the trigger on close, `aria-live="polite"` region for the send result.
- `SendEmailConfirmationProps { caseId; draft; mode; onCancel; onConfirm; isSending }` — shows case id, subject, primary recipients, recipient count, mode; Send is disabled while `isSending`.

Flow (one place, in `SharedSendEmail`):
1. `Send` → validate → on errors render them, focus the first invalid field, send nothing.
2. Valid → confirmation step (never a native `confirm`).
3. Confirm → `status = sending`, button disabled, `sendCaseEscalationManual(input)` **once**.
4. Success → item status `sent` (preview mode) / form cleared only in compose mode, `onSent()` called, `aria-live` announces success; the outbound list refreshes through the invalidated `CaseMessage` tag.
5. Failure (`unwrap` rejects **or** `readSendOutcome().ok === false`) → status `failed`, **draft preserved**, error text is the server's own sentence, no retry is triggered automatically.
6. Duplicate guard: `isSending || status === "sent"` disables the control; the submit handler also returns early.

- [ ] **Step 1: Write the failing test — Review Focus 5 and 6**

```ts
it("does not send before confirmation and sends exactly once after it", async () => {
  await clickRowSend(1);
  expect(sendMutationCalls()).toBe(0);          // confirmation shown
  await clickConfirm();
  expect(sendMutationCalls()).toBe(1);
  expect(payloadOf(sendMutationCalls())).toMatchObject({ channel: "email", caseId: "D261215-00008" });
});

it("keeps the draft on screen and reports the server's sentence when the send is rejected", async () => {
  rejectWith({ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" });
  await confirmSend();
  expect(toastText()).toContain("Unauthorized");
  expect(editorHtml()).toBe("<p>edited body</p>");
  expect(rowStatus(1)).toBe("failed");
});

it("refuses a second send of an item already marked sent", async () => { /* status sent -> Send control absent */ });
```

- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit.**

---

## Task 10: Entry point — case-specific Message History

**Files:**
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.tsx` (header action, case-scoped only)
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx` (extend)
- Create: `src/cms/components/message-history/SendEmailButton.tsx` (icon + label, mirrors `CaseMessageHistoryButton`'s `startIcon` convention — a child *element* makes `Button` treat it as icon-only)

**Interfaces:**
- The workspace renders `<SendEmailButton onClick={() => setSendOpen(true)} />` in its `<header>` **only when** `caseId.trim() !== ""`, and mounts `<SendEmailDrawer isOpen={sendOpen} onClose={…} caseId={caseId} />` beside it. No prop is added to the page: the global page passes `caseId: ""`, so nothing renders.

- [ ] **Step 1: Extend the test — Review Focus 7**

```ts
it("offers Send Email in a case-scoped history and nowhere else", async () => {
  caseId = "D261215-00008"; render(); expect(sendButton()).not.toBeNull();
  caseId = "";             render(); expect(sendButton()).toBeNull();
});

it("labels three preview items Email 1..3 and never claims a level", async () => {
  // preview mocked with three emails
  expect(previewRows().map(label)).toEqual(["Email 1", "Email 2", "Email 3"]);
  expect(workspaceText()).not.toMatch(/level/i);
  expect(previewQueryCalls()).toBe(1);      // one request for the whole collection
});
```

- [ ] **Step 2–5:** FAIL → implement → PASS → commit.

---

## Task 11: Entry point — Case Detail

**Files:**
- Create: `src/cms/components/case/CaseSendEmailButton.tsx`
- Modify: `src/cms/components/case/sopCard.tsx` (new optional prop `onSendEmailClick`, rendered beside `CaseMessageHistoryButton`, same `case.view_history` gate and same "no status guard" reasoning)
- Modify: `src/cms/components/case/CaseDetailView.tsx` (`useState(false)`, pass the handler, mount `<SendEmailDrawer … caseId={initialCaseData?.caseId || ""} />` next to `CaseMessageHistoryModal`)
- Test: extend `src/cms/components/case/CaseMessageHistoryButton.test.tsx` sibling test for the new button.

**Interfaces:** `CaseSendEmailButtonProps { onClick: () => void }`; `sopCard` prop `onSendEmailClick?: () => void`.

Permission note: gate on `case.view_history`, the permission that already governs this surface in `sopCard`, because no confirmed `case.send_email` permission id exists in this codebase and inventing one would hide the feature from every user. Recorded in the final report as a question for the backend permission set.

- [ ] **Step 1:** failing test (button renders only when the callback and permission are present; clicking calls it).
- [ ] **Step 2–5:** FAIL → implement → PASS → commit.

---

## Task 12: i18n

**Files:**
- Modify: `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json` — new `message_history.send.*` block, spliced as **text at a unique anchor** with each file's own line ending (`JSON.stringify` re-serialisation rewrote thousands of unrelated lines last time)
- Modify: `src/cms/components/message-history/messageHistoryI18n.test.ts` — register the `message_history.send.preview.item_label` family if the key is built from a template literal
- Test: `src/cms/components/message-history/send/sendEmailI18n.test.ts` — resolves every key the new folder asks for, in all three languages, plus catalog parity for `message_history.send`

Keys (minimum set): `send.title`, `send.action.open`, `send.mode.preview`, `send.mode.compose`, `send.preview.loading`, `send.preview.empty`, `send.preview.error`, `send.preview.retry`, `send.preview.item_label` ("Email _INDEX_"), `send.preview.unsaved_hint`, `send.preview.discard`, `send.field.to/cc/bcc/subject/body`, `send.field.required`, `send.field.invalid_email`, `send.field.placeholder_hint`, `send.body.mode.html`, `send.body.mode.text`, `send.body.mode.switch_hint`, `send.template.label`, `send.template.placeholder`, `send.template.replace_title/body/confirm/keep`, `send.confirmation.title/body/case/subject/recipients/cancel/send`, `send.state.sending`, `send.state.sent`, `send.state.failed`, `send.result.success`, `send.result.failure`, `send.recipient.add`, `send.recipient.remove`, `send.action.close`.

- [ ] **Step 1:** write `sendEmailI18n.test.ts` (fails: keys absent).
- [ ] **Step 2:** splice the three catalogs **by script**, assert new keys resolve, assert a sample of ~20 pre-existing `message_history.*` keys still resolve, and check `git diff --stat`: additions only.
- [ ] **Step 3:** `pnpm test src/cms/components/message-history` → green.
- [ ] **Step 4:** commit the three catalogs + the two tests.

---

## Task 13: Full verification, including the five emphasised scenarios

- [ ] `npx tsc -b`
- [ ] `pnpm lint`
- [ ] `pnpm test src/cms/components/message-history src/cms/utils src/core/utils/plainTextToHtml.test.ts src/cms/store/api`
- [ ] `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql` → 352 entries, 34 failures, neither new path listed
- [ ] Read the five scenarios back against the tests that pin them:
  1. three previews shown as `Email 1..3`, one request, no invented level → Task 10
  2. editing one item leaves the others and the original intact; switching keeps edits → Task 4 + Task 8
  3. template fills body only, subject untouched → Task 8
  4. plain text becomes escaped HTML paragraphs with `{{token}}` intact → Task 1 + Task 7
  5. success marks the item sent and the outbound list refetches through the `CaseMessage` tag → Task 9 + Task 3
- [ ] Browser pass over both entry points (global page shows no Send control; case modal and case detail both open the same drawer). Note in the report exactly what was and was not exercised against a live backend.

## Task 14: Final implementation report

Produce the report the prompt's §17 asks for, stating honestly which items were verified by machine, which by browser, and which could not be verified at all (e.g. real delivery, `data` payload shape of the send response, confirmed `send` permission id).

---

## Self-Review

- **Spec coverage:** §3.1 preview → Tasks 2, 3, 10. §3.2 Message History reuse → Task 3 (tag) + Task 10 (no second list). §3.3 send → Tasks 3, 5. §4 HTML standard → Tasks 1, 7. §4.4 sanitisation → Task 9 (via `MessageBodyRenderer`; no new sanitiser). §5 preview workflow → Tasks 4, 8, 9. §6 compose → Tasks 7, 8. §7 shared component → Tasks 8, 9, 10, 11. §8 placeholders → Tasks 6, 7. §9 payload mapping → Task 5. §10 confirmation/result → Task 9. §11 errors → Tasks 2, 5, 9. §12 security → Tasks 4, 9. §13 reuse → Global Constraints. §14 out of scope → Global Constraints (one email per request, no batch). No task adds reply/forward/delete/attachments/tracking, and none modifies Email Template CRUD or the Sent/Inbox read path beyond one cache tag.
- **Type consistency:** `SendEmailDraft` is defined once (Task 4) and reused by Tasks 5–9; `SendCaseEscalationInput` once (Task 2) and used by Tasks 3 and 5; `EscalationPreviewItem` once (Task 2), used by 4, 8, 10; `PreviewSendStatus` once (Task 4), used by 8 and 9.
- **Proportion:** the plan names interfaces and test assertions; it contains no implementation bodies beyond the pure functions whose shape is genuinely undecided (`plainTextToHtml` paragraph rules, envelope rules).

## Decisions taken by the reviewer (settled before implementation)

1. **Preview body is treated as HTML** — the reader's answer to open question 1 was "HTML". `readCaseEscalationPreview` therefore copies `body` verbatim and never calls `plainTextToHtml`. `plainTextToHtml` remains, used by manual compose's plain-text mode only. Consequence recorded: the captured staging payload's body is plain text with `\n`, so a deployment that really sends text renders it as one paragraph; the value submitted is still HTML, because it passes through the editor's `getHTML()`.
2. **Permission = the one that guards Case Escalation** (`settings.view`, the gate both `AppSidebar` and `SuperTopbar` apply to `/case-escalation`). It lives in `sendEmailPermission.ts` as `SEND_EMAIL_PERMISSION`, so a future dedicated permission id is a one-line change.
3. Execution mode: Native (inline, this session).

## Remaining open questions for the reviewer

- None blocking. Watch items are listed in the final report's "Backend contract limitations".
