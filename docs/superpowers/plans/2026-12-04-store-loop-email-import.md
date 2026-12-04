# Stores — Loop Email import (adopt the shared import layer) — Record

> Second of the two bulk uploads on the Stores screen. The roster import
> (`ImportStore`) was recorded in `2026-12-04-store-import-adoption.md`; this one
> reuses the same shared layer with a different endpoint, a different payload and its
> own panel.

**Status:** delivered 2026-12-04. Commits `8cd26a8` (feature) and `5ff84e2` (template).

## Where the contract came from (verified, not assumed)

| Item | Value | Source |
|---|---|---|
| REST path | `POST /api/v1/store/bulk_update_email` | `src/cms/mocks/storeCURL.sh` |
| Multipart field | `file` | same |
| GraphQL | `Store.BulkUpdateStoreEmail(input: BulkUpdateStoreEmailInput!) -> ApiResponse` | read-only introspection of `cc-bff-stg.one-sky.ai`, 2026-12-04 |
| Input type | `BulkUpdateStoreEmailInput { file: Upload! }` | same introspection |
| Response `data` | `{ total, updated, notFound, failed, dryRun, issues[] }` | the mock's recorded real response |

`issues[]` elements are `{ row, distId, status, error }` — a known shape here, unlike the
roster import's empty sample, so the panel can list them.

## Decisions

| Decision | Why |
|---|---|
| Separate dialog, not a mode of the roster import | different endpoint, template, counters and panel — one dialog with a mode flag would need every one of those to branch |
| `notFound` shown apart from `failed` | "no store with that district" is a missing target (fix the file, or import the roster first); `failed` is a broken row. Same figure would hide which is which |
| The issue list is capped at 5 with an "and N more" line | a 2,492-row file can produce hundreds |
| A partial note when `issues.length < notFound + failed` | the sample reported 121 unmatched districts and listed 2 — the list must never read as complete |
| `issues` shown verbatim (server's `error`), not translated | it states why a specific row was refused; inventing a localized equivalent would claim knowledge of the rule |
| No permission gate added | matches the roster import and the screen's existing `product.view` route gate |
| Core file rules kept (`.xlsx`/`.csv`, 10 MB) | agreed for both store uploads |

## Template

`public/import/templates/LoopMail.csv`. The committed file is **the customer's header
byte for byte** — five of six cells carry an embedded newline and a TO/CC marker, and
`Oparetion` is their spelling, which the backend maps — plus **one fabricated row** that
shows the `;`-separated CC format.

The file handed over held 2,492 real staff mailboxes; that is personal data and is
deliberately not in git (a copy stays at `.tmp/import-source/LoopMail.full.csv`,
untracked). The test pins the header and the example row, and deliberately does **not**
assert the record count: a developer machine legitimately holds the full file to run a
manual upload.

## Verification

- `tsc -b`, `eslint`, `pnpm build` (exit 0), `pnpm test` — 135 files / 1522 tests green.
- New tests, each seen failing before being kept:
  - `storeLoopEmailImportResponse.test.ts` (12) — `notFound` folded into `failed` fails it;
  - `LoopEmailImportResultPanel.test.tsx` (12, jsdom) — removing the partial note fails it;
  - `loopEmailImportConfig.test.ts` (13) — contract constants, both bulk-upload keys, header, i18n.
- Real browser (Chromium, dev server, network boundary mocked to the confirmed payload —
  nothing written to staging):
  - dialog opens from **Import Loop Email** with the Thai copy, `.xlsx, .csv`, 10 MB and the
    template link `/import/templates/LoopMail.csv`;
  - success → tiles `2,492 / 2,371 / 121 / 0`, `รายการที่ต้องตรวจสอบ (2)` with
    `แถว 2,264 · 110035` + the server's sentence, and the partial note `2 ของ 121`;
  - failure (`status: "-1"`, `msg` + `desc`) → `File is missing the District ID column
    (header row)` and `ลองใหม่`; the retry issued a second request and succeeded;
  - dry run with 7 issues → amber notice, `failed` red at 10, five rows listed, `และอีก 2`;
  - wrong extension (`.txt`) → `รองรับเฉพาะไฟล์ .xlsx, .csv เท่านั้น`, upload disabled;
  - 390×844 → dialog 327 px wide inside 390, `scrollWidth = 390` (no horizontal overflow),
    counters stacked in one column.
- **Not done:** a real upload against staging. It writes store records, so it stays the
  owner's call; the mock proves the UI and the payload reading, not that the backend
  accepts this file.

## Open questions

1. `issues[]` in the sample was shorter than `notFound` (2 vs 121) — is it capped by the
   server, or only a sample? The panel says "N of M" either way, so it stays honest, but
   the exact rule is unconfirmed.
2. The success-token list in `@/cms/utils/storeImportMessages` (which turns a bare
   `"Success"` into the localized sentence) is a guess about wording; extend it from a
   response that says something else.
3. The Loop Email template's CC columns hold `;`-separated lists written by the customer;
   whether the backend normalises them (spacing, duplicates, casing) is unverified.
