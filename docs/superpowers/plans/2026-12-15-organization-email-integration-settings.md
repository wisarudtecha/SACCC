# Organization Settings — Email (SMTP) integration section — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an **Email** section to the Organization/System Settings page that reads and writes the tenant's SMTP mail integration, so Case Escalation has a real, configured mail server behind its email notifications.

**Architecture:** A new tab in the existing settings shell (`settings/OrganizationSettingsManagement.tsx`), backed by its own endpoint pair (`OrganizationIntegration.GetEmailIntegration` / `SetEmailIntegration`). Because that configuration is **not** part of the `org.config.properties` document the page's single Save writes, the section is registered `editable: false` and owns its own Save, its own dirty flag and its own error banner — the same shape `SubscriptionEntitlementsSection` already uses. Data access is a facade hook over a new RTK Query slice; all encoding/validation is pure and unit-tested; the page shell keeps the section's draft so a tab switch cannot silently discard it.

**Tech Stack:** React 19 + TypeScript (strict), RTK Query over the hybrid REST/GraphQL base query, Tailwind v4, Vitest (`jsdom` via docblock + `createRoot`/`act`), lucide-react icons.

**Spec:** this document. The contract source is `src/core/mocks/organizationSettingsCURL.sh` (`GetEmailIntegration` at lines 60–69, `SetEmailIntegration` at lines 265–287, both user-maintained — **read only, never edit**) cross-checked against live introspection (below).

---

## Where the contract came from (verified, not assumed)

| Item | Value | Source |
|---|---|---|
| REST read | `GET /api/v1/organization/integrations/email` | `src/core/mocks/organizationSettingsCURL.sh:62` |
| REST write | `PUT /api/v1/organization/integrations/email` | `src/core/mocks/organizationSettingsCURL.sh:267` |
| GraphQL read | `Query.OrganizationIntegration.GetEmailIntegration: ApiResponse` — **takes no input** | read-only introspection of the staging BFF, 2026-12-15 |
| GraphQL write | `Mutation.OrganizationIntegration.SetEmailIntegration(input: EmailIntegrationInput!): ApiResponse` | same introspection |
| Input type | `EmailIntegrationInput { provider: String, host: String, port: Int, username: String, password: String, fromEmail: String, fromName: String, secure: Boolean, active: Boolean }` | same introspection |
| Response `data` | `JSON` scalar (untyped — see Open Dependency) | `ApiResponse` fields: `status: String, msg: String, data: JSON, desc: String` |
| Auth failure | **HTTP 200** + `{ "status": "401", "msg": "Unauthorized", "data": null, "desc": "Missing Authorization header" }` | anonymous probe of both operations, 2026-12-15 |

Two consequences that must not be re-derived:

- `OrganizationIntegrationQuery` exposes **only** `GetEmailIntegration` and `OrganizationIntegrationMutation` **only** `SetEmailIntegration`. There is **no** send / test-send operation in the schema, so "send a test email" is a backend dependency, not a FE task.
- `readEnvelopeStatus("401")` returns `"unknown"`, not `"failure"` — a naive `!== "failure"` success test would toast "Settings saved" over an unauthenticated call.

**Open Dependency (must be closed during Task 2):** the shape of `data` on a *successful* authenticated GET is unverified (no token in this session; the anonymous probe only proves the failure shape). The decoder is written tolerantly, and Task 2 Step 1 captures a real response into a fixture before the field names are treated as fact.

---

## Survey — what already exists

### The settings page shell (`src/cms/components/admin/system-configuration/settings/`)

- `OrganizationSettingsManagement.tsx` holds **one** form, **one** dirty flag and **one** Save for the whole page, because the backend stores `mapSettings` + `assignmentRules` + `assignmentMode` as a single JSON document under `org.config.properties` and a write replaces it. Sections are presentational and only report edits.
- `SETTINGS_SECTIONS` is the registry: `{ id, labelKey, icon, editable, feature?, render }`. `editable: false` means *"this section is NOT part of the stored document"* — the page-level Save bar and dirty tracking do not apply to it.
- Tabs render as `active?.render(context)`, i.e. **switching tabs unmounts the section**. The shell already documents this (decision T3) and keeps `pendingTargets` in shell state for exactly that reason. Any new self-saving section inherits the same constraint.
- `useOrgConfigProperties` is the document hook; `useOrgMapSettings` / `useOrgAssignmentRules` are projections over it; `useEscalationRules` is the one self-saving precedent.
- RBAC: the route is already gated on `organization_settings.manage` (`src/cms/pages/Admin/OrganizationSettingsManagement.tsx`).

### What does **not** exist (checked, not assumed)

- No email/SMTP code anywhere in `src` (grep `smtp` → 0 hits), no `/organization/integrations/email` consumer, no `EmailIntegration` type. This is greenfield.
- No entitlement catalogue key models email (`featureCatalog.ts` keys: `core`, `kb`, `chat`, `bot`, `gis`, `cad`, `audit`). **No new feature key is added** — that would require a `FEATURE_SURFACES` entry plus a test, and gating mail under `entitlement.cad` is a product decision, not an implementation detail.
- No `@testing-library/react` in the repo: DOM tests use `// @vitest-environment jsdom` + `createRoot`/`act` with a probe component (see `useOrgMapSettings.test.tsx`).

### Adjacent gap found during the survey (report only — out of scope)

`settings/escalation/EscalationRulesSection.tsx` is a fully built self-saving section that is **not registered** in `SETTINGS_SECTIONS`; `settings.section.escalation_rules` exists in all three catalogs and no tab can ever render it. Not this task, but do not copy its wiring — copy `SubscriptionEntitlementsSection`'s registration and this plan's draft handling instead.

---

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Email settings are a **new tab on the settings page**, not a new route | The user pointed at this folder; a new route also needs entries in `AppSidebar.tsx` **and** `SuperTopbar.tsx` plus their i18n blocks |
| D2 | The section is `editable: false` and owns its own Save bar | Email lives at `/organization/integrations/email`, **not** in `org.config.properties`; the page Save writes the whole document and must never carry email fields |
| D3 | The section's **draft lives in the page shell** (`sectionDrafts`), not in the section | Tabs unmount; a password typed and then a tab switch would otherwise be silently lost. Extends existing decision T3 |
| D4 | Password is **write-only**: never rendered, never seeded from the record, omitted from the payload when blank | Rendering it is a leak; submitting `""` over a stored password is a data wipe. The GraphQL mapper strips `""` but REST does not — so the omission is explicit |
| D5 | A 400+ HTTP-style `status` is a **failure** even though the shared classifier calls it "unknown" | Measured 401-as-HTTP-200 on both operations (table above) |
| D6 | No entitlement gate; RBAC stays `organization_settings.manage` | No catalogue key exists for mail; adding one is a separate product decision |
| D7 | `provider` renders as a select whose options include any value already stored | Round-trips an unknown provider instead of silently rewriting it to `smtp` |
| D8 | `active: true` with no stored/typed password is a **warning**, not a block | The server never returns the password, so "no password" is never provable from the client |
| D9 | Mock mode (`VITE_MOCK_API`) uses a session stub keyed by `orgId` | Same shape as `escalationRulesStub.ts` / `orgMapSettingsStub.ts` |
| D10 | `GetEmailIntegration` cache key includes `orgId` (salt only, no input) | Prevents tenant A's settings being served after a switch without a reload |

---

## Global Constraints

- **i18n:** every new key lands in `public/i18n/en.json`, `th.json` and `cn.json` in the same change. `t(key)` returns the key on a miss, so `t(k) || "fallback"` is dead code — never write it.
- **Do not edit** `src/core/mocks/organizationSettingsCURL.sh` (user-maintained contract notebook) and never rewrite it into a script.
- **No `any`.** `tsc -b` is strict with `noUnusedLocals` / `noUnusedParameters` — unused symbols fail the build, not just lint.
- **No new entitlement key**, no `settingsSectionAccess.ts` change (the section is ungated, so `canEditSection` already returns `"editable"`).
- **Never** call `readEnvelopeStatus(...) !== "failure"` as a success test (D5).
- **Never** gate a loading placeholder on a literal — `isLoading` must mirror the query's own flag.
- **Never** put `t` from `useTranslation` in a dependency array (new identity every render).
- Tests: `pnpm test` (Vitest). DOM tests need `// @vitest-environment jsdom` and the `createRoot` + `act` probe pattern; there is no Testing Library.
- No CI and no git hooks: run `pnpm lint`, `npx tsc -b` and `pnpm test` yourself.
- Working tree is shared and dirty: stage **explicit file paths**, never a directory, and read `git diff --cached --name-only` before committing.
- Every commit message ends with:
  ```
  Co-authored-by: Monarch <sky-ai@skyai.co.th>
  AI-Assisted: Monarch (org-default)
  ```

---

## Review Focus

The five input classes / failure modes most likely to bite a real user. Each has its test in the owning task.

1. **Expired or missing session** — the BFF answers HTTP 200 with `status: "401"`. The screen must show an error, refuse Save, and never toast success. *(Task 6)*
2. **Blank password on an existing configuration** — saving anything else must not overwrite the stored password. *(Tasks 2, 6)*
3. **Tab switch mid-edit** — the typed SMTP host/port/password must survive leaving and returning to the tab, and the page must warn before unload. *(Task 8)*
4. **`data: null` (never configured) vs an unreadable payload** — different copy; "never configured" is not an error and the first Save must be allowed. *(Task 6)*
5. **Field hygiene** — non-numeric port, port outside 1–65535, `fromEmail` with surrounding whitespace or no `@`, over-long `fromName`. *(Task 2)*

---

## File Structure

| File | Responsibility |
|---|---|
| `src/core/types/emailIntegration.ts` *(new)* | `EmailIntegrationSettings`, `EmailIntegrationInput`, provider list, payload guard |
| `src/core/utils/emailIntegration.ts` *(new)* | Pure: defaults, tolerant decode, encode-to-input, validation |
| `src/core/utils/httpEnvelopeFailure.ts` *(new)* | Generalised "HTTP-style code ≥ 400 is a failure" |
| `src/cms/utils/caseEscalationEnvelope.ts` *(edit)* | Becomes a re-export shim (keeps 4 existing call sites + its test untouched) |
| `src/core/store/api/graphql/emailIntegrationQueries.ts` *(new)* | REST path → GraphQL operation mapping |
| `src/core/store/api/emailIntegrationApi.ts` *(new)* | RTK Query endpoints + cache tag |
| `src/core/store/api/baseApi.ts` *(edit)* | Register the `EmailIntegration` tag |
| `src/core/utils/gqlMapper.ts` *(edit)* | Spread `GQL_EMAIL_INTEGRATION` into `GQL_MAP` |
| `settings/email/emailIntegrationStub.ts` *(new)* | Mock-mode session store |
| `settings/email/useEmailIntegration.ts` *(new)* | Facade hook: load state, save, outcomes |
| `settings/email/SmtpFieldset.tsx` *(new)* | Presentational fields + a11y wiring |
| `settings/email/EmailIntegrationSection.tsx` *(new)* | Banner, fieldset, Save/Cancel, toast |
| `settings/OrganizationSettingsManagement.tsx` *(edit)* | Register the tab + `sectionDrafts` |
| `public/i18n/{en,th,cn}.json` *(edit)* | `settings.section.email` + `settings.email.*` |

---

### Task 1: Types and payload guard

**Files:**
- Create: `src/core/types/emailIntegration.ts`
- Test: `src/core/types/emailIntegration.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `EmailIntegrationSettings`, `EmailIntegrationInput`, `EMAIL_PROVIDERS`, `isEmailIntegrationPayload(value: unknown): value is Record<string, unknown>`.

- [ ] **Step 1: Write the failing test**

```ts
// src/core/types/emailIntegration.test.ts
import { describe, expect, it } from "vitest";
import { isEmailIntegrationPayload } from "./emailIntegration";

describe("isEmailIntegrationPayload", () => {
  it("accepts a plain object", () => {
    expect(isEmailIntegrationPayload({ host: "smtp.gmail.com" })).toBe(true);
  });

  it("rejects null, arrays and primitives", () => {
    expect(isEmailIntegrationPayload(null)).toBe(false);
    expect(isEmailIntegrationPayload([])).toBe(false);
    expect(isEmailIntegrationPayload("smtp")).toBe(false);
    expect(isEmailIntegrationPayload(0)).toBe(false);
    expect(isEmailIntegrationPayload(undefined)).toBe(false);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/core/types/emailIntegration.test.ts`
Expected: FAIL — `Failed to resolve import "./emailIntegration"`.

- [ ] **Step 3: Implement the module**

`EmailIntegrationSettings` is the **draft/read model** (every field present, plus `hasPassword: boolean` — the server-reported fact that a password is stored, never the value). `EmailIntegrationInput` is the **wire model** whose `password` is optional and only ever set from what the admin typed. Guard: object, not array, not null.

- [ ] **Step 4: Run the test again**

Run: `pnpm vitest run src/core/types/emailIntegration.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/types/emailIntegration.ts src/core/types/emailIntegration.test.ts
git commit -m "feat(email-integration): add email integration types and payload guard" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 2: Pure codec and validator

**Files:**
- Create: `src/core/utils/emailIntegration.ts`
- Test: `src/core/utils/emailIntegration.test.ts`
- Fixture: `src/core/mocks/emailIntegration.payload.json` *(new — see Step 1)*

**Interfaces:**
- Consumes: `EmailIntegrationSettings`, `EmailIntegrationInput`, `isEmailIntegrationPayload`, `isValidEmail` from `@/cms/utils/storeEmailList`.
- Produces:
  - `EMAIL_PORT_MIN = 1`, `EMAIL_PORT_MAX = 65535`
  - `buildDefaultEmailIntegrationSettings(): EmailIntegrationSettings`
  - `decodeEmailIntegration(payload: unknown): EmailIntegrationSettings | null`
  - `encodeEmailIntegrationInput(draft: EmailIntegrationSettings, typedPassword: string): EmailIntegrationInput`
  - `validateEmailIntegration(draft: EmailIntegrationSettings): Record<string, string>` — dotted path → **i18n key** (same convention as `validateOrgMapSettings`)

- [ ] **Step 1: Close the Open Dependency, then write the failing test**

Obtain one real authenticated `GetEmailIntegration` response (a dev/session token, or ask the backend for a sample) and save it verbatim as `src/core/mocks/emailIntegration.payload.json`. The test **reads that file** — a hand-typed fixture is what let a guessed payload pass 52 green tests before. If the capture is impossible today, write the fixture from the documented input fields and add a `// UNVERIFIED: captured shape pending` header line that names this step; do not describe the decoder as verified.

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EMAIL_PORT_MAX,
  EMAIL_PORT_MIN,
  buildDefaultEmailIntegrationSettings,
  decodeEmailIntegration,
  encodeEmailIntegrationInput,
  validateEmailIntegration,
} from "./emailIntegration";

const captured = JSON.parse(readFileSync("src/core/mocks/emailIntegration.payload.json", "utf8"));

describe("decodeEmailIntegration", () => {
  it("decodes the captured payload without inventing or losing a field", () => {
    const decoded = decodeEmailIntegration(captured);
    expect(decoded).not.toBeNull();
    expect(decoded?.host).toBe(captured.host);
    expect(decoded?.port).toBe(Number(captured.port));
  });

  it("returns null for a payload that is not an object", () => {
    expect(decodeEmailIntegration(null)).toBeNull();
    expect(decodeEmailIntegration([])).toBeNull();
  });

  it("coerces a numeric-string port and reports hasPassword from any stored password", () => {
    const decoded = decodeEmailIntegration({ port: "587", password: "secret" });
    expect(decoded?.port).toBe(587);
    expect(decoded?.hasPassword).toBe(true);
  });

  it("trims string fields", () => {
    expect(decodeEmailIntegration({ host: "  smtp.gmail.com  " })?.host).toBe("smtp.gmail.com");
  });
});

describe("encodeEmailIntegrationInput", () => {
  it("omits password when nothing was typed", () => {
    const input = encodeEmailIntegrationInput(buildDefaultEmailIntegrationSettings(), "   ");
    expect("password" in input).toBe(false);
  });

  it("sends the typed password and never hasPassword", () => {
    const draft = { ...buildDefaultEmailIntegrationSettings(), hasPassword: true };
    const input = encodeEmailIntegrationInput(draft, " new-secret ");
    expect(input.password).toBe("new-secret");
    expect("hasPassword" in input).toBe(false);
  });
});

describe("validateEmailIntegration", () => {
  const valid = { ...buildDefaultEmailIntegrationSettings(), host: "smtp.gmail.com", fromEmail: "ops@example.com" };

  it("accepts a complete configuration", () => {
    expect(validateEmailIntegration(valid)).toEqual({});
  });

  it("requires a host", () => {
    expect(validateEmailIntegration({ ...valid, host: "   " }).host).toBe("settings.email.validation.host_required");
  });

  it("rejects a non-integer or out-of-range port", () => {
    expect(validateEmailIntegration({ ...valid, port: Number.NaN }).port).toBe("settings.email.validation.port_range");
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MIN - 1 }).port).toBe("settings.email.validation.port_range");
    expect(validateEmailIntegration({ ...valid, port: EMAIL_PORT_MAX + 1 }).port).toBe("settings.email.validation.port_range");
    expect(validateEmailIntegration({ ...valid, port: 587.5 }).port).toBe("settings.email.validation.port_range");
  });

  it("requires a valid from address, tolerating surrounding whitespace", () => {
    expect(validateEmailIntegration({ ...valid, fromEmail: "" }).fromEmail).toBe("settings.email.validation.from_email_required");
    expect(validateEmailIntegration({ ...valid, fromEmail: "not-an-email" }).fromEmail).toBe("settings.email.validation.from_email_invalid");
    expect(validateEmailIntegration({ ...valid, fromEmail: "  ops@example.com  " }).fromEmail).toBeUndefined();
  });

  it("rejects an over-long from name", () => {
    expect(validateEmailIntegration({ ...valid, fromName: "x".repeat(101) }).fromName).toBe("settings.email.validation.from_name_too_long");
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/core/utils/emailIntegration.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the four functions**

Rules to honour exactly: decode is **tolerant** (unknown keys ignored, `port` accepts `number | numeric string`, booleans accept `true`/`"true"`, missing strings become `""`, `hasPassword` derives from a non-empty `password` **or** a truthy `hasPassword`); it returns `null` only when the payload is not a plain object, so "no record" stays distinguishable from "record with empty fields". Encode trims, and **deletes** `password` when the typed value trims to `""` (never rely on the mapper's empty-string strip — REST does not do it). Validation reuses `isValidEmail` rather than a second regex.

- [ ] **Step 4: Run the test again**

Run: `pnpm vitest run src/core/utils/emailIntegration.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/utils/emailIntegration.ts src/core/utils/emailIntegration.test.ts src/core/mocks/emailIntegration.payload.json
git commit -m "feat(email-integration): add pure codec and validation" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 3: Generalise the HTTP-style envelope failure check

**Files:**
- Create: `src/core/utils/httpEnvelopeFailure.ts`
- Modify: `src/cms/utils/caseEscalationEnvelope.ts` (body becomes a re-export; header comment stays)
- Test: `src/core/utils/httpEnvelopeFailure.test.ts`

**Interfaces:**
- Consumes: `readEnvelopeStatus` from `@/core/utils/apiResponseStatus`.
- Produces: `hasHttpStyleEnvelopeFailure(response: unknown): boolean`, `readHttpStyleFailureMessage(response: unknown): string`; `caseEscalationEnvelope.ts` re-exports them under the existing names.

- [ ] **Step 1: Write the failing test**

Port the assertions already proven in `src/cms/utils/caseEscalationEnvelope.test.ts` (that file stays green — it now exercises the shim) and add the captured 401 envelope:

```ts
import { describe, expect, it } from "vitest";
import { hasHttpStyleEnvelopeFailure, readHttpStyleFailureMessage } from "./httpEnvelopeFailure";

const capturedUnauthorized = { status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" };

describe("hasHttpStyleEnvelopeFailure", () => {
  it("treats the captured 401 envelope as a failure", () => {
    expect(hasHttpStyleEnvelopeFailure(capturedUnauthorized)).toBe(true);
  });

  it("still treats a status-omitting success as a success", () => {
    expect(hasHttpStyleEnvelopeFailure({ msg: "Success", data: [] })).toBe(false);
  });
});

describe("readHttpStyleFailureMessage", () => {
  it("prefers the server's own sentence", () => {
    expect(readHttpStyleFailureMessage(capturedUnauthorized)).toBe("Missing Authorization header");
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/core/utils/httpEnvelopeFailure.test.ts` → FAIL (module not found).

- [ ] **Step 3: Move the implementation, keep the history**

Move `readHttpStyleErrorCode` + both exported functions from `caseEscalationEnvelope.ts` into the new core module **unchanged**, and replace `caseEscalationEnvelope.ts`'s body with:

```ts
export {
  hasHttpStyleEnvelopeFailure as hasCaseEscalationEnvelopeFailure,
  readHttpStyleFailureMessage as readCaseEscalationFailureMessage,
} from "@/core/utils/httpEnvelopeFailure";
```

Keep the original header comment above the re-export (it is the measured evidence for why "unknown" is promoted) and add one line saying the rule now lives in core because Organization integration settings face the same 401-as-200 answer.

- [ ] **Step 4: Run both suites**

Run: `pnpm vitest run src/core/utils/httpEnvelopeFailure.test.ts src/cms/utils/caseEscalationEnvelope.test.ts` → both PASS.

- [ ] **Step 5: Commit**

```ts
git add src/core/utils/httpEnvelopeFailure.ts src/core/utils/httpEnvelopeFailure.test.ts src/cms/utils/caseEscalationEnvelope.ts
git commit -m "refactor(api): generalise HTTP-style envelope failure check" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 4: GraphQL mapping, RTK endpoints and cache tag

**Files:**
- Create: `src/core/store/api/graphql/emailIntegrationQueries.ts`
- Create: `src/core/store/api/emailIntegrationApi.ts`
- Modify: `src/core/store/api/baseApi.ts` (append `"EmailIntegration"` to `commonTagTypes`, with a comment naming the resource)
- Modify: `src/core/utils/gqlMapper.ts` (import + spread `...GQL_EMAIL_INTEGRATION`)

**Interfaces:**
- Consumes: `EmailIntegrationInput`.
- Produces: `GQL_EMAIL_INTEGRATION`; `useGetEmailIntegrationQuery`, `useSetEmailIntegrationMutation`.

- [ ] **Step 1: Write the mapping**

```ts
export const GQL_EMAIL_INTEGRATION = {
  "/organization/integrations/email": {
    GET: { operationName: "GetEmailIntegration", root: "OrganizationIntegration", fields: `status msg data desc` },
    PUT: {
      operationName: "SetEmailIntegration",
      root: "OrganizationIntegration",
      inputType: "EmailIntegrationInput!",
      fields: `status msg data desc`,
      mutation: true,
    },
  },
};
```

`mutation: true` is required even though `buildGraphQLQuery` also infers it from `PUT` — the config is the contract, the method is a coincidence.

- [ ] **Step 2: Write the endpoints**

`getEmailIntegration` takes `{ orgId }` (cache salt only — the BFF scopes by token) and returns `ApiResponse<unknown>`; its `query` returns the static path. `setEmailIntegration` takes `EmailIntegrationInput` as its body. Both use the new tag; both files pass `overrideExisting: import.meta.env.DEV`.

- [ ] **Step 3: Register the tag and the mapping**

A tag absent from `commonTagTypes` is silently inert, and an unregistered `GQL_MAP` key means "no GraphQL mapping → `buildGraphQLQuery` returns null" — with `VITE_USE_GRAPHQL="true"` there is no REST fallback, so the screen would fail hard. Do both edits in this step.

- [ ] **Step 4: Verify against the live schema**

Run: `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql`
Expected: neither `/organization/integrations/email` operation appears in the failure list. Record the run's total failure count in the commit body; compare only against a **same-host** run.

- [ ] **Step 5: Type-check and commit**

Run: `npx tsc -b` → PASS.

```bash
git add src/core/store/api/graphql/emailIntegrationQueries.ts src/core/store/api/emailIntegrationApi.ts src/core/store/api/baseApi.ts src/core/utils/gqlMapper.ts
git commit -m "feat(email-integration): map email integration endpoints to the BFF" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 5: Mock-mode session stub

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/email/emailIntegrationStub.ts`

**Interfaces:**
- Consumes: `EmailIntegrationSettings`, `EmailIntegrationInput`, `buildDefaultEmailIntegrationSettings`.
- Produces: `readEmailIntegrationStub(orgId: string): EmailIntegrationSettings`, `patchEmailIntegrationStub(orgId: string, input: EmailIntegrationInput): EmailIntegrationSettings`.

- [ ] **Step 1: Implement the stub**

A module-level `Map<string, EmailIntegrationSettings>`, keyed by `orgId`, seeded from defaults on first read. `patch` merges the input and sets `hasPassword` to `true` when `input.password` was supplied, leaving the stored flag alone otherwise. Header comment must state it is **only** reachable with `VITE_MOCK_API="true"` and must not be imported by production paths.

- [ ] **Step 2: Type-check**

Run: `npx tsc -b` → PASS. (No test file: the stub's behaviour is asserted through the facade in Task 6's mock-mode case.)

- [ ] **Step 3: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/email/emailIntegrationStub.ts
git commit -m "feat(email-integration): add mock-mode session stub" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 6: Facade hook

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.ts`
- Test: `src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `useGetEmailIntegrationQuery`, `useSetEmailIntegrationMutation`, `decodeEmailIntegration`, `encodeEmailIntegrationInput`, `hasHttpStyleEnvelopeFailure`, `readHttpStyleFailureMessage`, `readMutationError`, `DEV_CONFIG`, the stub.
- Produces:
  ```ts
  export type EmailIntegrationLoadState = "loading" | "ready" | "empty" | "error";
  export interface EmailIntegrationSaveResult { ok: boolean; message?: string; record?: EmailIntegrationSettings }
  export interface UseEmailIntegrationResult {
    loaded: EmailIntegrationSettings;
    loadState: EmailIntegrationLoadState;
    loadError: string;
    isLoading: boolean;
    isSaving: boolean;
    isMock: boolean;
    save: (draft: EmailIntegrationSettings, typedPassword: string) => Promise<EmailIntegrationSaveResult>;
    reload: () => void;
  }
  export function useEmailIntegration(): UseEmailIntegrationResult;
  ```

- [ ] **Step 1: Write the failing test** (probe-component harness copied from `useOrgMapSettings.test.tsx`; mock `useAuth`, `@/cms/utils/constants`, and `@/core/store/api/emailIntegrationApi`)

Cases, one `it` each:
1. `isLoading` mirrors the query flag (`true` while loading, `false` when `currentData` is undefined and the query settled) — never a constant.
2. `loadState === "empty"` when `currentData.data === null` and no error, and `loaded` equals the defaults.
3. `loadState === "error"` and `loadError === "Missing Authorization header"` for the captured 401 envelope (Review Focus 1).
4. `save` sends the encoded input **without** `password` when nothing was typed (Review Focus 2), and returns `{ ok: true }` on a success envelope.
5. `save` returns `{ ok: false }` for the 401 envelope — asserting no success path is taken (Review Focus 1).
6. Mock mode never calls the query (`skip` true) and `save` round-trips through the stub so `loaded` changes.

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.test.tsx` → FAIL (module not found).

- [ ] **Step 3: Implement the hook**

Read `currentData` (arg-scoped), never `data`. Derive `loadState` in this order: mock → ready; decoded record → ready; `isError` → error; `currentData === undefined` → loading; `hasHttpStyleEnvelopeFailure(currentData)` → error; otherwise empty. `isLoading` is `!isMock && !!orgId && queryIsLoading`. `save` never throws; it maps the response envelope, then falls back to `readMutationError(error)` in the catch.

- [ ] **Step 4: Run the test again**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.test.tsx` → PASS (6 cases).

- [ ] **Step 5: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.ts src/cms/components/admin/system-configuration/settings/email/useEmailIntegration.test.tsx
git commit -m "feat(email-integration): add settings facade hook" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 7: SMTP fieldset

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.tsx`
- Test: `src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.test.tsx`

**Interfaces:**
- Consumes: `EmailIntegrationSettings`, `EMAIL_PORT_MIN`/`EMAIL_PORT_MAX`, `useTranslation`, `isValidEmail`.
- Produces:
  ```ts
  export interface SmtpFieldsetProps {
    value: EmailIntegrationSettings;
    errors: Record<string, string>;
    disabled?: boolean;
    typedPassword: string;
    onChange: (patch: Partial<EmailIntegrationSettings>) => void;
    onPasswordChange: (password: string) => void;
  }
  export function SmtpFieldset(props: SmtpFieldsetProps): React.ReactElement;
  ```

- [ ] **Step 1: Write the failing test** (jsdom + `createRoot` + `act`; `t` mocked as `key => key` — the catalog itself is Task 9's job)

1. Every input has an accessible label: query by `label[for]` → control id for `host`, `port`, `username`, `password`, `fromEmail`, `fromName`, `secure`, `active`.
2. The password input's `value` is `""` even when `value.hasPassword` is `true`, and its placeholder is `settings.email.field.password.placeholder`.
3. Changing the host calls `onChange({ host: "smtp.example.com" })`.
4. Typing a port and blurring commits a clamped number; typing `abc` reverts to the previous value (precedent: `EscalationRuleCard`'s local text + commit-on-blur).
5. `secure` and `active` checkboxes render `checked` from props (a commented-out `checked` binding has shipped here before).
6. A field with an error renders the translated message and is `aria-describedby`-linked.

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.test.tsx` → FAIL.

- [ ] **Step 3: Implement the fieldset**

Native inputs styled like `EscalationRuleCard` (same Tailwind classes). `or`-grouped layout: provider + port + secure on one row, host full width, username/password next, from-email/from-name last. The `provider` select renders `smtp` plus any other stored value (D7). Every help line is `aria-describedby`-linked. No local state except the port text.

- [ ] **Step 4: Run the test again**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.test.tsx` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.tsx src/cms/components/admin/system-configuration/settings/email/SmtpFieldset.test.tsx
git commit -m "feat(email-integration): add SMTP fieldset" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 8: Section component and page-shell wiring

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/email/EmailIntegrationSection.tsx`
- Modify: `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.tsx`
- Test: extend `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx`

**Interfaces:**
- Consumes: `useEmailIntegration`, `SmtpFieldset`, `validateEmailIntegration`, `useToast`, `Button`, `CloseIcon`.
- Produces: `EmailIntegrationSection({ draft, onDraftChange })` and the shell's new context members:
  ```ts
  sectionDrafts: Readonly<Record<string, unknown>>;
  onChangeSectionDraft: (sectionId: string, draft: unknown | null) => void;
  ```

- [ ] **Step 1: Write the failing shell tests**

Mock `@/core/store/api/emailIntegrationApi` (loading + ready variants). Add:
1. **The tab exists and renders the form** — clicking `settings.section.email` shows the host field. (One tab proves nothing about the others; assert this branch really switched.)
2. **The draft survives a tab switch** (Review Focus 3) — type a host, switch to `settings.section.map`, switch back, assert the typed value is still in the field.
3. **Exactly one Save** — on the Email tab the page-level Save bar is not rendered, so `screen`-equivalent query by text `settings.actions.save` returns exactly one element.
4. **Dirty propagates** — with an email draft typed, the page's unsaved-changes indicator (`settings.shell.dirty`) is present.
5. Existing cases still pass (map + assignment documents unaffected; a locked `entitlement.cad` still cannot block a Save).

- [ ] **Step 2: Run and watch them fail**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx` → the new cases FAIL.

- [ ] **Step 3: Implement the section**

State: `draft` (from props, seeded once from `loaded` when `draft` is null), `typedPassword`, `errors`, `saveFailed`. Saving: validate → on errors, set them and return; otherwise `save(draft, typedPassword)`; on `ok` clear `typedPassword`, `errors`, `saveFailed`, call `onDraftChange(null)` and toast success; on failure keep everything and show the persistent "not saved" banner. Cancel: reset to `loaded`, clear password, `onDraftChange(null)`. Render the "never configured yet" notice when `loadState === "empty"`, and the load-error banner when `loadState === "error"` (Save disabled in that case).

- [ ] **Step 4: Wire the shell**

Add the `sectionDrafts` state, extend `DocumentSectionContext`, and register the section **after `assignment-rules`, before `subscription`**, with `icon: Mail`, `editable: false`, no `feature`. OR the drafts into `isDirty`. `handleCancel` deliberately does **not** clear `sectionDrafts` — the email tab hides the page Save, so a page-level Cancel must not silently discard email edits (comment says so).

- [ ] **Step 5: Run the whole settings suite**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/email/EmailIntegrationSection.tsx src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.tsx src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx
git commit -m "feat(email-integration): add Email tab to organization settings" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 9: i18n catalogs and coverage test

**Files:**
- Modify: `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json`
- Test: `src/cms/components/admin/system-configuration/settings/email/emailSettingsI18n.test.ts`

**Interfaces:** none — catalog keys only.

- [ ] **Step 1: Add the keys to all three catalogs**

`settings.section.email`, plus under `settings.email`:

```text
group.title            group.help
field.provider.label   field.provider.help
field.host.label       field.host.placeholder      field.host.help
field.port.label       field.port.help
field.username.label   field.username.help
field.password.label   field.password.placeholder  field.password.help
field.from_email.label field.from_email.help
field.from_name.label  field.from_name.help
field.secure.label     field.secure.help
field.active.label     field.active.help
validation.host_required   validation.port_range   validation.from_email_required
validation.from_email_invalid   validation.from_name_too_long
banner.not_configured.title     banner.not_configured.body
banner.not_saved.title          banner.not_saved.body
banner.password_missing
action.save.success    action.save.failure
provider.smtp
```

Edit the catalogs with a **script file** (`node`), `JSON.parse`-validating before writing — never an inline shell `Replace` (it has corrupted these files before), and never `ConvertFrom-Json` (it collapses keys differing only in case).

- [ ] **Step 2: Write the coverage test**

Copy the `storeAreaI18n.test.ts` shape: scan `src/cms/components/admin/system-configuration/settings` for `["'](settings\.[A-Za-z0-9_.]+)["']` literals, assert the scan finds more than 30 keys and that `settings.email.field.host.label` is among them, then assert every key resolves to a **string** in `en`, `th` and `cn`. A key-echoing `t` mock cannot catch a missing catalog entry — this file is what does.

- [ ] **Step 3: Run it**

Run: `pnpm vitest run src/cms/components/admin/system-configuration/settings/email/emailSettingsI18n.test.ts` → PASS. If it fails, the fix is a catalog key, never a fallback string.

- [ ] **Step 4: Commit**

```bash
git add public/i18n/en.json public/i18n/th.json public/i18n/cn.json src/cms/components/admin/system-configuration/settings/email/emailSettingsI18n.test.ts
git commit -m "feat(email-integration): add settings copy in en, th and cn" \
  -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 10: Full verification

**Files:** none (verification only).

- [ ] **Step 1: Type-check and lint**

Run: `npx tsc -b` then `pnpm lint` → both clean. A green `tsc` is evidence about syntax only; keep going.

- [ ] **Step 2: Full unit suite**

Run: `pnpm test` → PASS, with no new warnings about `act` or state updates after unmount.

- [ ] **Step 3: Schema validation**

Run: `node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql` → confirm the email entry is absent from the failure list and record the total.

- [ ] **Step 4: Browser smoke (the part no test can prove)**

With the dev server running, open `/cms/settings/organization`:
- the **Email** tab exists and renders the SMTP form;
- **without** a valid session the section shows the load-error banner with the server's sentence and Save is disabled (the 401-as-200 path);
- with a session, saving a host change re-reads the record (the query re-fetches on the tag) and the toast appears once;
- typing into a field and switching tabs, then returning, keeps the value typed.

Report what was and was not exercised (e.g. "no real SMTP server was contacted — sending is server-side").

- [ ] **Step 5: Confirm the working-tree boundary**

Run: `git status --porcelain` and `git diff --cached --name-only`. Every staged path must belong to this feature; no file under `src/core/mocks/organizationSettingsCURL.sh`, no unrelated i18n hunks.

---

## Self-review notes (for the implementer)

- Every task above is independently testable and reviewable; fold nothing forward.
- Types, function names and i18n keys used in later tasks match earlier ones exactly (`EmailIntegrationSettings`, `hasPassword`, `typedPassword`, `sectionDrafts`, `onChangeSectionDraft`, `settings.email.validation.*`).
- The one remaining unverified claim is the **success** shape of `GetEmailIntegration.data`; Task 2 Step 1 is where it gets closed, and until then the decoder is tolerant rather than confident.

---

## Addendum — what the live contract changed (2026-12-17)

The plan was executed in full, then smoked against staging with a real session. Four of its
decisions were **wrong**, and the live answers replaced them. Each is recorded here so a reader of
this plan is not misled by the assumptions it was written from.

| Plan said | Live contract (measured) | Consequence |
|---|---|---|
| `password` is nullable in `EmailIntegrationInput` (D4: omit it when blank = "keep the stored one") | `password: String!` — a body without it is refused: *Field "password" of required type "String!" was not provided* | The password is required on every save and always sent. "Leave blank to keep the current password" cannot exist. |
| The record reports whether a password is stored (`hasPassword`) | A configured record returns `"password": ""` — the value is never sent, so no such signal exists | `hasPassword` and the "password not entered" warning were removed rather than kept as an always-false fact. |
| A tenant with no configuration reads as `data: null` with an inconclusive status | `{ status: "-1", msg: "Failure", data: null, desc: "Email integration not configured" }` — a conclusive failure whose wording says "not configured" | `isNotStoredMessage` had to learn that wording, or a fresh tenant lands on "could not load" with Save disabled and can never configure mail. |
| `username` need not be validated | `username: String!`, and `buildGraphQLQuery` strips `""` — so a blank username removes the field and fails the mutation | The form requires a username. |

The fixture `src/core/mocks/emailIntegration.payload.json` is now the payload **captured from the
live endpoint** after a write, not a document-shaped guess.

(The plan's own review note claimed `hasPassword` is part of the interface — the shipped code has
no such field; see `src/core/types/emailIntegration.ts`.)
