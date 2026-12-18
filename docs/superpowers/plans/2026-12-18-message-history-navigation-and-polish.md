# Message History — Navigation & Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Message History navigable (channel label, case link, URL-carried position, honest Back behaviour), and fix the four things the browser showed in the case modal (independent panes, case scope clear of the close button, and a properly placed/sized trigger button).

**Architecture:** The screen's position (folder, page, page size, open message) moves into the URL query string, so Back restores it without any storage and a menu click to the bare path resets it. `useMessageHistory` gains mount-only initial values plus a first-run guard on its reset effect; the page owns the URL sync. Everything else is presentational and lives in the components that already own it.

**Tech Stack:** React 19 + TypeScript (strict), React Router v7 (`useSearchParams`, `Link`, `useNavigate`), RTK Query (unchanged), Tailwind v4, Vitest with `jsdom` per file (`createRoot` + `act`; this repo has no Testing Library).

**Spec:** the eleven items supplied with this request, plus the behaviour of the existing feature (`docs/superpowers/plans/2026-12-17-message-history.md`).

## Global Constraints

- **Read-only feature.** No new writes, no cache tags, no new API operations. `VITE_USE_GRAPHQL="true"` means there is no REST fallback.
- **One shared model.** Channel is a display label over `item.channel`; nothing may branch on `direction` (the captured outbound payload reports `"direction": "inbound"`).
- **i18n:** every new label lands in `public/i18n/{en,th,cn}.json` **and** in the coverage scan of `messageHistoryI18n.test.ts`. Splice text at a unique anchor; never re-serialise a catalog.
- **The URL is the state.** Query keys are exactly `folder`, `page`, `pageSize`, `message`. Writes use `{ replace: true }` so paging does not fill the history stack; only the case link pushes an entry.
- **A link may not live inside a `<button>`.** The list row stays a single button with the case id as text; the link lives in the detail. (Chosen by the user.)
- **`CaseDetailView` is shared.** Its Back change must be additive: the default stays `/cms/case/assignment` for every entry point that is not Message History.
- `npx tsc -b`, `pnpm lint` on touched files, and `pnpm test` must be green before each commit.

## Review Focus

The five behaviours the browser will exercise but a class-name test cannot, each pinned to the task that owns it:

1. **Page 2, message open → click the case id → browser Back.** Must return to page 2 with that message open. The hook's own "reset on caseId/folder change" effect is the thing that breaks this on mount. (Task 2)
2. **Anything open → click the SuperTopbar entry.** Must arrive at a clean Inbox, page 1, nothing selected. (Task 2)
3. **A channel the catalog has never seen** (today only `email` exists; `sms`/`phone` are plausible next). Must render the raw value, never a blank chip. (Task 1)
4. **The case modal, a long message against a short list.** Two scrollbars, independent; the case id under the title and clear of the close button. (Tasks 4, 5)
5. **Case detail's Back when the case was opened from Message History.** Must return to the history, not to case assignment. (Task 3)

---

### Task 1: Channel label on the list and in the detail

**Files:**
- Create: `src/cms/utils/caseMessageChannel.ts`
- Test: `src/cms/utils/caseMessageChannel.test.ts`
- Modify: `src/cms/components/message-history/MessageListItem.tsx`
- Modify: `src/cms/components/message-history/MessageDetail.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx`
- Modify: `src/cms/components/message-history/messageHistoryI18n.test.ts` (scan root)
- Modify: `public/i18n/{en,th,cn}.json`

**Interfaces:**
- Produces: `readChannelLabel(channel: string, translate: (key: string) => string): string` — the catalog label for a known channel, otherwise the trimmed raw value, otherwise `""`.
- Produces: `KNOWN_CHANNEL_KEYS: Record<string, string>` — `{ email: "message_history.channel.email" }`.

- [ ] **Step 1: Write the failing unit test**

`caseMessageChannel.test.ts`:

```ts
it("maps the known email channel to its catalog key");
it("returns the raw value for an unknown channel, trimmed");   // " sms " -> "sms"
it("returns an empty string when the channel is blank");       // never renders an empty chip
```

- [ ] **Step 2: Run it**

Run: `npx vitest run src/cms/utils/caseMessageChannel.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `caseMessageChannel.ts`**

Header comment states why the map exists (channel is free text from the backend; a missing key must degrade to the raw value, not to a blank).

- [ ] **Step 4: Run it** → PASS.

- [ ] **Step 5: Add the failing component assertions**

In `MessageHistoryWorkspace.test.tsx`:

```ts
it("shows the channel on every list row");                       // text contains "message_history.channel.email"
it("shows the raw channel when the catalog has no key");         // channel: "sms" -> text contains "sms"
it("shows the channel in the detail header");
```

- [ ] **Step 6: Run them** → FAIL (nothing renders a channel yet).

- [ ] **Step 7: Render it**

- `MessageListItem`: add the channel to the meta line, before the case id (`<span>{readChannelLabel(item.channel, t)}</span>`), skipped when the label is empty.
- `MessageDetail`: add a `MessageRecipients`-style row? No — a small chip next to the status badge in the header: `<span className="text-xs …">{readChannelLabel(item.channel, t)}</span>`, skipped when empty.

- [ ] **Step 8: Run the component tests** → PASS.

- [ ] **Step 9: Add the catalog key by splicing**

`message_history.channel.email` = `Email` / `อีเมล` / `电子邮件`. `channel` is a sibling of `list`, so anchor on the unique `"status": {` line **inside the `message_history` block** and insert before it; assert the anchor occurs exactly once, run `JSON.parse` before writing, and never re-serialise the file. Then add `src/cms/utils/caseMessageChannel.ts` to `SCAN_TARGETS` in `messageHistoryI18n.test.ts`.

- [ ] **Step 10: Run the coverage test** → PASS, and `git diff --stat public/i18n` shows insertions only.

- [ ] **Step 11: Commit**

```bash
git add src/cms/utils/caseMessageChannel.ts src/cms/utils/caseMessageChannel.test.ts \
        src/cms/components/message-history/MessageListItem.tsx src/cms/components/message-history/MessageDetail.tsx \
        src/cms/components/message-history/MessageHistoryWorkspace.test.tsx \
        src/cms/components/message-history/messageHistoryI18n.test.ts public/i18n
git commit -m "feat(message-history): show the message channel on the list and in the detail"
```

---

### Task 2: Carry the screen's position in the URL

**Files:**
- Modify: `src/cms/components/message-history/useMessageHistory.ts`
- Modify: `src/cms/components/message-history/useMessageHistory.test.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx`
- Modify: `src/cms/pages/Case/MessageHistory.tsx`
- Create: `src/cms/components/message-history/messageHistoryUrl.ts`
- Test: `src/cms/components/message-history/messageHistoryUrl.test.ts`
- Create: `src/cms/pages/Case/MessageHistory.test.tsx`

**Interfaces:**
- Produces: `readMessageHistoryParams(search: URLSearchParams): MessageHistoryUrlState` where
  `MessageHistoryUrlState = { folder: MessageFolder; page: number; pageSize: number; messageId: string | null }`
- Produces: `writeMessageHistoryParams(state: MessageHistoryUrlState): URLSearchParams` — returns the params to set, **omitting defaults** (`inbox`, `1`, `10`, no id) so a pristine screen has a clean URL.
- Modifies: `useMessageHistory(args)` gains optional `initialFolder`, `initialPage`, `initialPageSize`, `initialMessageId`.
- Modifies: `MessageHistoryWorkspace` props gain `initialState?: MessageHistoryUrlState` and `onStateChange?: (state: MessageHistoryUrlState) => void`. The hook stays inside the workspace (the modal passes neither, so it keeps today's defaults and writes no URL); the page passes both.

- [ ] **Step 1: Write the failing `messageHistoryUrl` test**

```ts
it("reads a full parameter set");                                  // folder=sent&page=3&pageSize=20&message=abc
it("falls back to Inbox, page 1, size 10 when a parameter is absent");
it("rejects a nonsense page or size");                             // page=0, page=-2, pageSize=abc -> defaults
it("rejects an unknown folder");                                   // folder=archive -> inbox
it("omits defaults when writing");                                 // write(defaults).toString() === ""
it("round-trips a non-default state");
```

- [ ] **Step 2: Run it** → FAIL (module not found).

- [ ] **Step 3: Implement `messageHistoryUrl.ts`** (pure; no React, no router).

- [ ] **Step 4: Run it** → PASS.

- [ ] **Step 5: Write the failing hook tests**

Add to `useMessageHistory.test.tsx`:

```ts
it("starts from the given initial folder, page, size and selection");
it("does NOT reset the restored page and selection on mount");      // the first-run guard
it("still resets page and selection when caseId changes");
it("still resets page and selection when the folder changes");
```

- [ ] **Step 6: Run them** → the first two FAIL (the hook ignores initials and its reset effect fires on mount).

- [ ] **Step 7: Implement the initials + first-run guard**

`useMessageHistory({ caseId, initialFolder, initialPage, initialPageSize, initialMessageId })`:
- `useState(() => initialFolder ?? "inbox")` etc. — lazy initialisers, read once.
- Replace the reset effect's body with: skip when the tracked `[caseId, folder]` pair equals the pair the component mounted with **and** nothing has changed since; otherwise reset page to 1 and clear the selection. The ref holds the pair it last acted on (the "a reset guarded by an already-done marker" lesson, inverted: the marker starts at the mounted pair).

- [ ] **Step 8: Run the hook tests** → PASS, including the four already there.

- [ ] **Step 9: Write the failing workspace plumbing test**

In `MessageHistoryWorkspace.test.tsx` (it already mocks `useMessageHistory`, which is now called with the initials):

```ts
it("starts from the initial state it is given");            // the mocked hook receives folder/page/pageSize/messageId
it("reports a state change upward");                         // changing folder or selecting a row calls onStateChange
it("reports its state once on mount");                       // so the page can write a clean URL
```

- [ ] **Step 10: Run them** → FAIL (the workspace neither passes initials nor reports).

- [ ] **Step 11: Implement the workspace plumbing**

Props `initialState?: MessageHistoryUrlState`, `onStateChange?: (state) => void`; forward the four initials into `useMessageHistory`; one effect keyed on `[folder, page, pageSize, selectedId]` calls `onStateChange?.({ folder, page, pageSize, messageId: selectedId })`.

- [ ] **Step 12: Run them** → PASS, and the existing workspace tests stay green (the modal path passes neither prop).

- [ ] **Step 13: Write the failing page test**

`src/cms/pages/Case/MessageHistory.test.tsx` (jsdom, `MemoryRouter`, mock `useMessageHistory` and the workspace):

```ts
it("passes the URL's folder, page, size and message to the workspace");
it("writes the state back to the URL, replacing rather than pushing");   // history.length unchanged
it("leaves the URL clean for a default state");                          // "/message-history"
it("keeps caseId out of the query string");                              // it is a prop, not a param
it("resets to the defaults when the URL is reduced to the bare path");    // requirement 6: menu click
```

The last one is the menu behaviour: `MemoryRouter` starts at `/message-history?folder=sent&page=3&message=abc`, then navigates to `/message-history`; the workspace must be handed default initials and the URL must stay bare.

- [ ] **Step 14: Run it** → FAIL.

- [ ] **Step 15: Implement the page**

`MessageHistoryPage` reads `useSearchParams()`, keeps deriving `caseId` as it does today, passes `readMessageHistoryParams(search)` as `initialState` and `setSearchParams(writeMessageHistoryParams(state), { replace: true })` as `onStateChange`.

- [ ] **Step 16: Run the page test** → PASS.

- [ ] **Step 17: Commit**

```bash
git add src/cms/components/message-history/useMessageHistory.ts src/cms/components/message-history/useMessageHistory.test.tsx \
        src/cms/components/message-history/MessageHistoryWorkspace.tsx src/cms/components/message-history/MessageHistoryWorkspace.test.tsx \
        src/cms/components/message-history/messageHistoryUrl.ts src/cms/components/message-history/messageHistoryUrl.test.ts \
        src/cms/pages/Case/MessageHistory.tsx src/cms/pages/Case/MessageHistory.test.tsx
git commit -m "feat(message-history): carry the folder, page and open message in the URL"
```

---

### Task 3: caseId links to the case, and the case's Back knows where it came from

**Files:**
- Create: `src/cms/utils/caseBackTarget.ts`
- Test: `src/cms/utils/caseBackTarget.test.ts`
- Modify: `src/cms/components/message-history/MessageDetail.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx`
- Modify: `src/cms/components/case/CaseDetailView.tsx`

**Interfaces:**
- Produces: `CASE_FROM_MESSAGE_HISTORY = "message-history"`, `buildCaseDetailPath(caseId: string): string` → `/cms/case/<encoded>?from=message-history`
- Produces: `readCaseBackTarget(search: string): "history" | "assignment"` — `"history"` only when `from=message-history`.

- [ ] **Step 1: Write the failing helper test**

```ts
it("builds the case detail path with the origin marker");       // /cms/case/D261217-00002?from=message-history
it("encodes a case id that needs it");
it("reads 'history' when the marker is present");
it("reads 'assignment' for an empty or unrelated query string");
it("ignores a marker with the wrong value");                    // from=elsewhere -> assignment
```

- [ ] **Step 2: Run it** → FAIL.

- [ ] **Step 3: Implement `caseBackTarget.ts`** → run → PASS.

- [ ] **Step 4: Write the failing detail assertion**

In `MessageHistoryWorkspace.test.tsx`:

```ts
it("links the case id in the detail to the case screen");   // role=link, href contains /cms/case/D261217-00002 and from=message-history
it("keeps the case id on the list row as text, not a link");  // the row button contains the id, and has no <a> inside
```

The second one is the constraint that decided the design: a link inside a `<button>` is invalid.

- [ ] **Step 5: Run them** → the first FAILS (no link yet); the second passes and stays as a guard.

- [ ] **Step 6: Implement the link**

`MessageDetail`: the case row becomes `<div>` with the label plus `<Link to={buildCaseDetailPath(item.caseId)}>`. Render `-` (no link) when `caseId` is blank. The `MessageHistoryWorkspace.test.tsx` render needs a router — wrap the existing `Probe` in `MemoryRouter`.

- [ ] **Step 7: Run the workspace tests** → PASS (all of them; the router wrapper must not disturb the other assertions).

- [ ] **Step 8: Change the case screen's Back**

`CaseDetailView.handleBack`: when `onBack` is absent, `readCaseBackTarget(search)` decides — `"history"` → `navigate(-1)`, otherwise the existing `navigate('/cms/case/assignment')`. `search` comes from the `useSearchParams()` the component already imports.

- [ ] **Step 9: Type-check and run the case tests**

Run: `npx tsc -b` then `npx vitest run src/cms/components/case src/cms/utils/caseBackTarget.test.ts`
Expected: 0 errors; the helper tests pass and no existing case test changes behaviour.

- [ ] **Step 10: Commit**

```bash
git add src/cms/utils/caseBackTarget.ts src/cms/utils/caseBackTarget.test.ts \
        src/cms/components/message-history/MessageDetail.tsx \
        src/cms/components/message-history/MessageHistoryWorkspace.test.tsx \
        src/cms/components/case/CaseDetailView.tsx
git commit -m "feat(message-history): link the case id and send Back to where the reader came from"
```

---

### Task 4: Move the case scope clear of the modal's close button

**Files:**
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx`

**Interfaces:**
- No new exports. The header becomes one column: title, then the scope line beneath it.

- [ ] **Step 1: Write the failing test**

```ts
it("puts the case scope under the title, not across from it");   // header is a column; the scope is not a sibling of the title
it("still shows All cases for the global history");
```

Assert structurally: the `<header>`'s class list contains `flex-col`, and the scope element's parent is that header while the title's parent is also the header (they are stacked, not spaced apart).

- [ ] **Step 2: Run it** → FAIL (today the header is `flex-wrap items-center justify-between`, which is what put the scope under the `x`).

- [ ] **Step 3: Implement**

`<header className="flex flex-col gap-1">` with the `<h2>` and, beneath it, the scope chip (`message_history.scope_case`) or `message_history.subtitle_global`. The modal's own padding already keeps the left column clear of the absolutely-positioned close button; no padding hack is added.

- [ ] **Step 4: Run the tests** → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cms/components/message-history/MessageHistoryWorkspace.tsx src/cms/components/message-history/MessageHistoryWorkspace.test.tsx
git commit -m "fix(message-history): stack the case scope under the title so the close button cannot cover it"
```

---

### Task 5: Make the modal's two panes genuinely independent

**Files:**
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.tsx`
- Modify: `src/cms/components/message-history/MessageHistoryWorkspace.test.tsx`

**Interfaces:**
- No new exports.

- [ ] **Step 1: Write the failing test**

```ts
it("gives the workspace a bounded height inside the dialog");
```

Assert the root `<section>` carries `h-full` and `min-h-0` **in modal layout only**, and that the page layout does not (a page must grow with its content). The existing "fills the dialog with two panes…" test stays as the second half of the guard.

- [ ] **Step 2: Run it** → FAIL.

- [ ] **Step 3: Implement**

Root section: `layout === "modal" ? "flex h-full min-h-0 flex-col gap-3" : "flex min-h-0 flex-col gap-3"`. The grid keeps `flex-1 min-h-0` in modal mode, so the panes now get a real height to divide — without this, `flex-1` resolved against a content-sized section and the dialog clipped instead of scrolling.

- [ ] **Step 4: Run the tests** → PASS, including the four independent-pane tests already there.

- [ ] **Step 5: Commit**

```bash
git add src/cms/components/message-history/MessageHistoryWorkspace.tsx src/cms/components/message-history/MessageHistoryWorkspace.test.tsx
git commit -m "fix(message-history): bound the workspace height in the dialog so both panes really scroll"
```

---

### Task 6: The trigger button — wording, spacing, position

**Files:**
- Create: `src/cms/components/case/CaseMessageHistoryButton.tsx`
- Test: `src/cms/components/case/CaseMessageHistoryButton.test.tsx`
- Modify: `src/cms/components/case/sopCard.tsx`
- Modify: `public/i18n/{en,th,cn}.json`

**Interfaces:**
- Produces: `CaseMessageHistoryButton` with props `{ onClick: () => void }` — a presentational button so its wording and icon spacing are testable without rendering `CaseCard` (which drags in permissions, IndexedDB seeds and the upload API).

- [ ] **Step 1: Write the failing test**

`CaseMessageHistoryButton.test.tsx` (jsdom, `LanguageContext` with an echoing `t`):

```ts
it("labels the button with message_history.action.open");
it("renders its icon through startIcon, so the button's own gap spaces it");  // an svg inside a span, then the text
it("calls onClick when pressed");
```

- [ ] **Step 2: Run it** → FAIL (module not found).

- [ ] **Step 3: Implement**

```tsx
<Button size="sm" variant="outline" onClick={onClick} startIcon={<Mail className="w-4 h-4" />}>
  {t("message_history.action.open")}
</Button>
```

`startIcon` plus a **string** child is what makes `Button` apply its `gap-2`: with an icon element as the child, `isIconOnlyChild` is true and the two are wrapped in a gapless span — that is the current defect.

- [ ] **Step 4: Run it** → PASS.

- [ ] **Step 5: Move it and re-label it**

- `sopCard.tsx`: replace the inline Message button with `<CaseMessageHistoryButton onClick={onMessageHistoryClick} />`, rendered **immediately after the Attach File block** and before the `sm:ml-auto` group (so it sits left, next to Attach File). Keep the guards (`case.view_history`, `caseData.caseId`, `onMessageHistoryClick`).
- `public/i18n`: `message_history.action.open` becomes `Message` / `ข้อความ` / `消息` (the modal's own heading keeps `message_history.title`).

- [ ] **Step 6: Verify the guards still hold and nothing else broke**

Run: `npx tsc -b` then `npx vitest run src/cms/components/message-history src/cms/utils/caseMessageChannel.test.ts`
Expected: 0 errors, all green; `messageHistoryI18n.test.ts` still passes (the key exists, its wording changed).

- [ ] **Step 7: Commit**

```bash
git add src/cms/components/case/CaseMessageHistoryButton.tsx src/cms/components/case/CaseMessageHistoryButton.test.tsx \
        src/cms/components/case/sopCard.tsx public/i18n
git commit -m "fix(message-history): shorten, space and reposition the trigger button"
```

---

### Task 7: Whole-branch verification

- [ ] **Step 1**

```bash
npx tsc -b
npx eslint src/cms/components/message-history src/cms/utils/caseMessageChannel.ts src/cms/utils/caseBackTarget.ts src/cms/pages/Case/MessageHistory.tsx src/cms/components/case/CaseMessageHistoryButton.tsx
pnpm test
```

Expected: 0 errors; lint clean on those paths (repo-wide lint has 202 pre-existing errors in unrelated files); the whole suite green.

- [ ] **Step 2: Manual checks that no unit test can make** — report honestly whether each was done:

1. Page 2 with a message open → click the case id → browser Back → page 2, same message.
2. Any state → click the SuperTopbar entry → clean Inbox, page 1, nothing selected.
3. Case modal: long message against a short list → two independent scrollbars.
4. Case modal: the case id sits under the title, clear of the close button.
5. The case screen's Back, arrived from Message History → returns to the history.
6. The trigger button sits left, next to Attach File, reads "Message", with a gap before its icon.

- [ ] **Step 3: Report against the eleven items**, one line each, with what was verified and how.
