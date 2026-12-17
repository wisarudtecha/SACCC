# Escalation Settings (External Email) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an **Escalation** tab to the Organization/System Settings page whose form reads and writes the config property `org.escalation.email.external` with the document `{ "assign": { "mode": "auto" }, "maxLimit": 3 }`, using `CreateConfigProperty` on the first write and `SetConfigPropertyByKey` afterwards — never `SetEmailIntegration`.

**Architecture:** One new section registered in `SETTINGS_SECTIONS` as `editable: false` (its own Save, because it lives under a different config-property key than the page's `org.config.properties` document) — the same shape the Email (SMTP) tab already uses. Behind it: a section hook over `configPropertyApi`, one new endpoint (`POST /config_properties/add`) plus its `GQL_MAP` entry, and one pure wire↔form adapter. The page shell keeps the tab's draft so switching tabs cannot discard it.

**Tech Stack:** React 19 + TypeScript (strict, `noUnusedLocals`/`noUnusedParameters`), RTK Query over `createHybridBaseQuery` (GraphQL transport in every environment), Vitest (`pnpm test`), custom JSON i18n catalogs under `public/i18n/`.

**Spec:** There is no spec in this repo — a full-repo search for `escalation.email.external`, `maxLimit` and `escalation.external` returns nothing. The requirements are the four points of the request plus the server contract below, which was verified by anonymous introspection rather than inferred:

```
https://cc-bff-stg.one-sky.ai/graphql  (introspected 2026-12-17)

Mutation.ConfigProperty.CreateConfigProperty(input: ConfigPropertyInput)   -> ApiResponse
Mutation.ConfigProperty.SetConfigPropertyByKey(input: ConfigPropertySetInput) -> ApiResponse
ConfigPropertyInput    { propKey: String!, propVal: JSON! }
ConfigPropertySetInput { propKey: String!, propVal: JSON! }
Query.ConfigProperty.GetConfigPropertyByKey(input: ConfigPropertyKeyInput) -> ApiResponse
```

(Note the two mutation arguments are **nullable** in the schema — `input: ConfigPropertyInput`, no `!`. The variable declaration in the document may still use `!`; that is valid and matches the existing `SetConfigPropertyByKey` entry.)

## Global Constraints

- `propKey` is exactly `org.escalation.email.external`; `propVal` is exactly `{ "assign": { "mode": <mode> }, "maxLimit": <n> }` — no `orgId`, no timestamps. `orgId` is a column on the row, not part of the document.
- This feature must **not** call `SetEmailIntegration` or any other `OrganizationIntegration` operation.
- `VITE_USE_GRAPHQL="true"` in every environment: there is **no REST fallback**. A URL without a `GQL_MAP` entry is a user-facing failure, not a silent degrade.
- Every new i18n key lands in `public/i18n/en.json`, `th.json` **and** `cn.json` in the same change; `emailSettingsI18n.test.ts` scans this whole directory and fails on a key that does not resolve.
- `tsc -b` / `pnpm build` fail on unused locals and parameters.
- Do not modify, mount or delete the unmounted `settings/escalation/*` files (`useEscalationRules.ts`, `EscalationRulesSection.tsx`, `EscalationRuleCard.tsx`, `escalationRulesStub.ts`). They implement a *different* feature (SLA escalation-rule policies against `/organizations/{orgId}/escalation-rules`) and are deliberately left alone — see decision D8.

## Review Focus

1. **A tenant that has never saved the key must still be able to save.** `GetConfigPropertyByKey` answers an absent key with `status: "-1"` + `data: null`, which `hybridBaseQuery` turns into a real RTK **error**. That must render as "not configured yet" with Save **enabled**, not as a load failure.
2. **An unauthenticated call must not report success.** The BFF answers HTTP 200 with `{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }`, which `readEnvelopeStatus` calls `"unknown"`. Both the read and the write have to promote that to a failure.
3. **A tab switch must not discard the draft.** Only the active section is mounted, so the draft lives in the page shell (exactly like the Email tab's password field).
4. **Exactly one Save on this tab.** The page-level Save belongs to the `org.config.properties` document and must not render here, or an admin could believe the page Save wrote the escalation key.
5. **A bad `maxLimit` must be refused on the field, not silently clamped at save.** `maxLimit: 0`, `2.5`, `"abc"` and `11` each need the field error, and the request must not be sent.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | `maxLimit` = maximum escalation levels per case, integer in `[1, 10]`. | Confirmed by the request. 10 is the existing product cap (`MAX_CASE_ESCALATION_LEVELS = 10`, `src/cms/types/caseEscalation.ts`); a test pins the two constants equal so they cannot drift. |
| D2 | Save calls `CreateConfigProperty` when `loadState === "empty"`, `SetConfigPropertyByKey` otherwise. | Confirmed by the request. Driven by what the read observed, not by a guess about whether Set upserts. |
| D3 | New tab **inside** the existing Organization Settings page, `editable: false`. | Confirmed by the request. A different config-property key must never travel inside the page's single Save. |
| D4 | Cache tags stay the plain `"OrgSettings"`; no per-key tag scoping. | Saving one key also refetches the other. Safe here: RTK keeps `currentData` across a refetch and applies structural sharing, so an unchanged document keeps its reference and the shell's `[loaded]` effect does not re-seed the map form. Per-key tags would be tighter but change the existing read/mutation pair for no correctness gain. |
| D5 | Defaults shown before anything is saved: `{ assign: { mode: "auto" }, maxLimit: 3 }`. | These are the values the request names; a default is what the form starts from, and Save is what stores it. |
| D6 | `assign.mode` reuses `AutoManualMode` (`"auto" \| "manual"`) from `@/core/types/organization`. | One vocabulary for one concept across the settings page. |
| D7 | Copy namespace `settings.escalation.email_external.*`; tab label `settings.section.escalation`. | The unmounted SLA block already owns `settings.section.escalation_rules` and `settings.escalation.{group,field,role,banner,action}`; a nested `email_external` key set cannot collide with it. |
| D8 | The unmounted `settings/escalation/*` files are out of scope. | They are a separate, unbuilt feature with a different backend contract. Mounting or deleting them is a product decision nobody has made. |
| D9 | Section is **not** entitlement-gated. | No escalation feature key exists in `FEATURE_CATALOG`; inventing one would be a contract change. `FEATURE_SURFACES` is therefore untouched. |

---

### Task 1: `CreateConfigProperty` endpoint and GraphQL mapping

**Files:**
- Modify: `src/core/store/api/graphql/configPropertyQueries.ts`
- Modify: `src/core/store/api/configPropertyApi.ts`
- Test: `src/core/utils/gqlMapper.test.ts` (append one `describe` block)

**Interfaces:**
- Produces: `useCreateConfigPropertyMutation` from `@/core/store/api/configPropertyApi`, taking `{ propKey: string; propVal: unknown }` and returning `ApiResponse<ConfigPropertyRow>`.

- [ ] **Step 1: Record the validator baseline before changing anything**

```bash
node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql
```

Write the failure count down. The script prefers `.env.local` → `.env.dev` → `.env`, i.e. a **different host** from the one above, so a bare run is not comparable. Every later comparison must name this same URL.

- [ ] **Step 2: Write the failing test**

Append to `src/core/utils/gqlMapper.test.ts`:

```ts
describe("buildGraphQLQuery - config property create", () => {
  test("POST /config_properties/add maps to CreateConfigProperty with the body forwarded verbatim", () => {
    const body = {
      propKey: "org.escalation.email.external",
      propVal: { assign: { mode: "auto" }, maxLimit: 3 },
    };

    const result = buildGraphQLQuery({ url: "/config_properties/add", method: "POST", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("mutation CreateConfigProperty");
    expect(result!.query).toContain("$input: ConfigPropertyInput!");
    expect(result!.query).toContain("ConfigProperty { CreateConfigProperty(input: $input)");
    expect(result!.variables.input).toEqual(body);
  });

  test("POST /config_properties/key/:propKey still maps to SetConfigPropertyByKey", () => {
    const result = buildGraphQLQuery({
      url: "/config_properties/key/org.escalation.email.external",
      method: "POST",
      body: { propVal: { maxLimit: 3 } },
    });

    expect(result!.query).toContain("SetConfigPropertyByKey");
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `pnpm test -- src/core/utils/gqlMapper.test.ts -t "config property create"`
Expected: FAIL — the first case gets `null` (no `GQL_MAP` entry for `/config_properties/add`).

- [ ] **Step 4: Add the mapping**

In `src/core/store/api/graphql/configPropertyQueries.ts`, next to the existing two entries, and register it in `GQL_CONFIG_PROPERTY`:

```ts
// Create (not an upsert): declared for the escalation settings key, which is created once and
// then updated through SetConfigPropertyByKey. Input type verified by introspection on
// cc-bff-stg, 2026-12-17: ConfigPropertyInput { propKey: String!, propVal: JSON! }.
const CREATE_CONFIG_PROPERTY_MUTATION = {
  operationName: "CreateConfigProperty",
  root: "ConfigProperty",
  inputType: "ConfigPropertyInput!",
  fields: `status msg data desc`,
  mutation: true
};

export const GQL_CONFIG_PROPERTY = {
  // Declared BEFORE the /key/ route: a literal segment cannot match the /key/:propKey pattern,
  // but keeping the specific path first makes that independent of the matcher's iteration order.
  "/config_properties/add": {
    POST: CREATE_CONFIG_PROPERTY_MUTATION,
  },
  "/config_properties/key/:propKey": {
    GET: GET_CONFIG_PROPERTY_BY_KEY_QUERY,
    POST: SET_CONFIG_PROPERTY_BY_KEY_MUTATION,
  },
};
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/core/utils/gqlMapper.test.ts`
Expected: PASS for both cases.

- [ ] **Step 6: Add the RTK endpoint**

In `src/core/store/api/configPropertyApi.ts`, inside `endpoints`, after `setConfigPropertyByKey`:

```ts
    // POST api/v1/config_properties/add
    //
    // A real CREATE (rejects a key that already exists), unlike the Set above. The escalation
    // settings key is created once and updated afterwards with SetConfigPropertyByKey; see
    // `useEscalationEmailSettings`, which chooses between the two from what the read observed.
    createConfigProperty: builder.mutation<
      ApiResponse<ConfigPropertyRow>,
      { propKey: string; propVal: unknown }
    >({
      query: ({ propKey, propVal }) => ({
        url: "/config_properties/add",
        method: "POST",
        body: { propKey, propVal },
      }),
      invalidatesTags: ["OrgSettings"],
    }),
```

and extend the export:

```ts
export const {
  useCreateConfigPropertyMutation,
  useGetConfigPropertyByKeyQuery,
  useSetConfigPropertyByKeyMutation,
} = configPropertyApi;
```

- [ ] **Step 7: Re-run the validator and compare like for like**

```bash
node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql
```

Expected: the same failure count as Step 1, with no `/config_properties/add` entry among the failures. A count that moved must be explained before continuing — do not "fix" a pre-existing failure that belongs to this new entry.

- [ ] **Step 8: Type-check and lint**

Run: `npx tsc -b && pnpm lint`
Expected: both clean.

- [ ] **Step 9: Commit**

```bash
git add src/core/store/api/configPropertyApi.ts src/core/store/api/graphql/configPropertyQueries.ts src/core/utils/gqlMapper.test.ts
git commit -m "feat(config-properties): add CreateConfigProperty endpoint and GraphQL mapping"
```

(End the message with the required Monarch trailers.)

---

### Task 2: Document type and pure wire↔form adapter

**Files:**
- Create: `src/cms/types/escalationEmail.ts`
- Create: `src/cms/utils/escalationEmailSettings.ts`
- Test: `src/cms/utils/escalationEmailSettings.test.ts`

**Interfaces:**
- Consumes: `AutoManualMode` from `@/core/types/organization`; `decodePropVal`, `isPlainObject` from `@/cms/utils/orgConfigProperties`; `MAX_CASE_ESCALATION_LEVELS` from `@/cms/types/caseEscalation` (test only).
- Produces, all from `@/cms/utils/escalationEmailSettings`:
  - `ESCALATION_EMAIL_PROP_KEY = "org.escalation.email.external"`
  - `ESCALATION_MAX_LIMIT_MIN = 1`, `ESCALATION_MAX_LIMIT_MAX = 10`
  - `buildDefaultEscalationEmailSettings(): EscalationEmailSettings`
  - `decodeEscalationEmailSettings(raw: unknown): EscalationEmailSettings`
  - `encodeEscalationEmailSettings(rawDoc: unknown, settings: EscalationEmailSettings): Record<string, unknown>`
  - `validateEscalationEmailSettings(settings: EscalationEmailSettings): Record<string, string>`
  - `readMaxLimit(value: unknown): number` — tolerant numeric read + clamp
- Produces, from `@/cms/types/escalationEmail`: `EscalationEmailAssign`, `EscalationEmailSettings`, `isEscalationEmailSettings(value: unknown): value is EscalationEmailSettings`.

- [ ] **Step 1: Write the failing test**

Create `src/cms/utils/escalationEmailSettings.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { MAX_CASE_ESCALATION_LEVELS } from "@/cms/types/caseEscalation";
import {
  ESCALATION_EMAIL_PROP_KEY,
  ESCALATION_MAX_LIMIT_MAX,
  ESCALATION_MAX_LIMIT_MIN,
  buildDefaultEscalationEmailSettings,
  decodeEscalationEmailSettings,
  encodeEscalationEmailSettings,
  readMaxLimit,
  validateEscalationEmailSettings,
} from "./escalationEmailSettings";

const DEFAULT_DOCUMENT = { assign: { mode: "auto" }, maxLimit: 3 };

describe("escalation email settings adapter", () => {
  it("uses the documented config-property key", () => {
    expect(ESCALATION_EMAIL_PROP_KEY).toBe("org.escalation.email.external");
  });

  it("defaults to the documented document", () => {
    expect(buildDefaultEscalationEmailSettings()).toEqual(DEFAULT_DOCUMENT);
  });

  it("keeps the max-limit ceiling in step with the case-escalation level cap", () => {
    expect(ESCALATION_MAX_LIMIT_MAX).toBe(MAX_CASE_ESCALATION_LEVELS);
  });

  it("decodes a stored document unchanged", () => {
    expect(decodeEscalationEmailSettings({ assign: { mode: "manual" }, maxLimit: 8 })).toEqual({
      assign: { mode: "manual" },
      maxLimit: 8,
    });
  });

  it("decodes a propVal that arrived as JSON text", () => {
    expect(decodeEscalationEmailSettings('{"assign":{"mode":"manual"},"maxLimit":2}')).toEqual({
      assign: { mode: "manual" },
      maxLimit: 2,
    });
  });

  it("falls back to defaults on a shape it cannot represent", () => {
    for (const raw of [null, undefined, [], "not json", 7, { assign: "auto" }]) {
      expect(decodeEscalationEmailSettings(raw)).toEqual(DEFAULT_DOCUMENT);
    }
  });

  it("accepts a numeric string for maxLimit and clamps it into range", () => {
    expect(decodeEscalationEmailSettings({ maxLimit: "4" }).maxLimit).toBe(4);
    expect(readMaxLimit(0)).toBe(ESCALATION_MAX_LIMIT_MIN);
    expect(readMaxLimit(99)).toBe(ESCALATION_MAX_LIMIT_MAX);
    expect(readMaxLimit(2.6)).toBe(3);
    expect(readMaxLimit("abc")).toBe(DEFAULT_DOCUMENT.maxLimit);
  });

  it("merges a save onto the stored document instead of rebuilding it", () => {
    const stored = { assign: { mode: "auto" }, maxLimit: 3, futureKey: "keep-me" };

    expect(encodeEscalationEmailSettings(stored, { assign: { mode: "manual" }, maxLimit: 5 })).toEqual({
      assign: { mode: "manual" },
      maxLimit: 5,
      futureKey: "keep-me",
    });
  });

  it("writes no orgId or audit fields into propVal", () => {
    const encoded = encodeEscalationEmailSettings(
      { orgId: "org-1", updatedAt: "2026-12-17T00:00:00Z" },
      buildDefaultEscalationEmailSettings()
    );

    expect(encoded).toEqual(DEFAULT_DOCUMENT);
  });

  it("refuses a maxLimit outside 1..10 or not a whole number", () => {
    const key = "settings.escalation.email_external.field.max_limit.error";

    for (const maxLimit of [0, 11, 2.5, Number.NaN]) {
      expect(validateEscalationEmailSettings({ assign: { mode: "auto" }, maxLimit })).toEqual({
        maxLimit: key,
      });
    }
    expect(validateEscalationEmailSettings(DEFAULT_DOCUMENT)).toEqual({});
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test -- src/cms/utils/escalationEmailSettings.test.ts`
Expected: FAIL with "Failed to resolve import ./escalationEmailSettings".

- [ ] **Step 3: Create the type module**

`src/cms/types/escalationEmail.ts` — the stored document, nothing else:

```ts
// `propVal` of the `org.escalation.email.external` config property. The wire document is EXACTLY
// these two keys - `orgId` and the audit columns are columns on the row, never part of the value
// (see `encodeEscalationEmailSettings`).
import type { AutoManualMode } from "@/core/types/organization";

export interface EscalationEmailAssign {
  /** auto = the system assigns; manual = the officer chooses. */
  mode: AutoManualMode;
}

export interface EscalationEmailSettings {
  assign: EscalationEmailAssign;
  /** Maximum escalation levels per case, whole number in [ESCALATION_MAX_LIMIT_MIN, MAX]. */
  maxLimit: number;
}

export function isEscalationEmailSettings(value: unknown): value is EscalationEmailSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const candidate = value as { assign?: unknown; maxLimit?: unknown };
  const assign = candidate.assign;
  return (
    typeof assign === "object" &&
    assign !== null &&
    ((assign as { mode?: unknown }).mode === "auto" ||
      (assign as { mode?: unknown }).mode === "manual") &&
    typeof candidate.maxLimit === "number"
  );
}
```

- [ ] **Step 4: Create the adapter**

`src/cms/utils/escalationEmailSettings.ts` — pure, no React, no SDK. Implement exactly the exported signatures from the Interfaces block, with these rules:

- `ESCALATION_MAX_LIMIT_MAX = 10`, with a comment naming `MAX_CASE_ESCALATION_LEVELS` (`@/cms/types/caseEscalation`) as the cap it must equal. The module hard-codes the number rather than importing it, and the test imports both and asserts they are equal — so moving either constant fails a test instead of silently changing the ceiling.
- `decodeEscalationEmailSettings` starts from `buildDefaultEscalationEmailSettings()` and coerces field by field; it never throws and never returns a partially-filled object (mirror the "decode never trusts the document's shape" rule in `orgConfigProperties.ts`).
- `readMaxLimit` accepts a number or a numeric string, rejects `NaN`/non-numeric by returning the default `3`, rounds to the nearest integer, then clamps into `[1, 10]`.
- `encodeEscalationEmailSettings` starts from `decodePropVal(rawDoc)`, spreads it, and replaces only `assign` (merging its inner keys) and `maxLimit`; it deletes `orgId`, `updatedAt`, `updatedBy` from the result.
- `validateEscalationEmailSettings` returns `{ maxLimit: "settings.escalation.email_external.field.max_limit.error" }` when `maxLimit` is not an integer or out of range, else `{}`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/cms/utils/escalationEmailSettings.test.ts`
Expected: PASS (10 cases).

- [ ] **Step 6: Commit**

```bash
git add src/cms/types/escalationEmail.ts src/cms/utils/escalationEmailSettings.ts src/cms/utils/escalationEmailSettings.test.ts
git commit -m "feat(escalation): add external-email escalation settings document and adapter"
```

---

### Task 3: Section hook (read, create-or-set, mock stub)

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/escalation/escalationEmailSettingsStub.ts`
- Create: `src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.ts`
- Test: `src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.test.tsx`

**Interfaces:**
- Consumes: `useGetConfigPropertyByKeyQuery`, `useSetConfigPropertyByKeyMutation`, `useCreateConfigPropertyMutation` (`@/core/store/api/configPropertyApi`); `isConfigPropertyRow` (`@/core/types/organization`); `isNotStoredMessage`, `readMutationError` (`@/core/utils/apiResponseStatus`); `hasHttpStyleEnvelopeFailure`, `readHttpStyleFailureMessage` (`@/core/utils/httpEnvelopeFailure`); everything produced by Task 2; `useAuth`; `DEV_CONFIG` (`@/cms/utils/constants`).
- Produces:
  - `export type EscalationEmailLoadState = "loading" | "ready" | "empty" | "error"`
  - `export interface EscalationEmailSaveResult { ok: boolean; message?: string }`
  - `export interface UseEscalationEmailSettingsResult { loaded: EscalationEmailSettings; loadState: EscalationEmailLoadState; loadError: string; isLoading: boolean; isSaving: boolean; isMock: boolean; save: (settings: EscalationEmailSettings) => Promise<EscalationEmailSaveResult>; reload: () => void }`
  - `export function useEscalationEmailSettings(): UseEscalationEmailSettingsResult`
  - Stub: `readEscalationEmailSettingsStub(orgId: string)`, `patchEscalationEmailSettingsStub(orgId: string, settings: EscalationEmailSettings)`.

- [ ] **Step 1: Write the failing test**

Model the harness on `email/useEmailIntegration.test.tsx`: a `Probe` component that assigns the hook result to a module-level `captured`, `createRoot` + `act`, and `vi.mock` of `@/cms/utils/constants`, `@/core/hooks/useAuth` and `@/core/store/api/configPropertyApi`. Mark the file `// @vitest-environment jsdom`.

The API mock must capture which mutation was called:

```ts
// state keys: propValPayload, data, isError, error, queryLoading, mutationResponse,
// createdArg, setArg, mutationThrows
vi.mock("@/core/store/api/configPropertyApi", () => ({
  useCreateConfigPropertyMutation: () => [
    (arg: unknown) => {
      state.createdArg = arg;
      return {
        unwrap: async () => {
          if (state.mutationThrows) throw new Error("rejected");
          return state.mutationResponse;
        },
      };
    },
    { isLoading: false },
  ],
  useSetConfigPropertyByKeyMutation: () => [ /* same shape, records state.setArg */ ],
  useGetConfigPropertyByKeyQuery: () => ({ currentData: state.data, isLoading: state.queryLoading, isFetching: false, isError: state.isError, error: state.error, refetch: () => undefined }),
}));
```

Cases (each an `it`):
1. `isLoading mirrors the query flag` — with `queryLoading: false` the hook reports `isLoading === false`; with `true`, `true`. (A literal `true` here is the bug that shipped once in `useOrgMapSettings`.)
2. `an unsaved key is "empty", not an error` — `isError: true`, `error: { data: { status: "-1", msg: "Failure", desc: "Config property not found" } }` → `loadState === "empty"`, `loadError` carries the server's sentence, and `loaded` equals the defaults.
3. `an unauthenticated read is an error` — `currentData: CAPTURED_UNAUTHORIZED` (`{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }`) → `loadState === "error"` and `loadError` contains `"Missing Authorization header"`.
4. `the first save CREATES the key` — `loadState` forced to empty (case 2's setup); `save({ assign: { mode: "manual" }, maxLimit: 5 })` → `state.createdArg` equals `{ propKey: "org.escalation.email.external", propVal: { assign: { mode: "manual" }, maxLimit: 5 } }` and `state.setArg` is `undefined`.
5. `a later save SETS the key` — `currentData` a stored row (`{ propKey: "org.escalation.email.external", propVal: { assign: { mode: "auto" }, maxLimit: 3 } }`) → `state.setArg` equals the same payload shape and `state.createdArg` is `undefined`.
6. `a save keeps keys the client does not model` — stored row's `propVal` contains `futureKey: "keep-me"`; saving `maxLimit: 5` sends a `propVal` that still contains `futureKey: "keep-me"`.
7. `an unauthenticated write is not a success` — `mutationResponse = CAPTURED_UNAUTHORIZED` → `save()` resolves `{ ok: false, message: "Unauthorized" }`.
8. `a rejected write is not a success` — `mutationThrows: true` → `{ ok: false }` with a non-empty `message`, and nothing is thrown.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test -- src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.test.tsx`
Expected: FAIL with "Failed to resolve import ./useEscalationEmailSettings".

- [ ] **Step 3: Create the mock stub**

`escalationEmailSettingsStub.ts` mirrors `email/emailIntegrationStub.ts`: a session-scoped `Map<string, EscalationEmailSettings>`, `read` seeding `buildDefaultEscalationEmailSettings()` on first read, `patch` merging through `encodeEscalationEmailSettings` → `decodeEscalationEmailSettings` so a mock save round-trips like the real one. Header comment must state it is used only when `VITE_MOCK_API="true"` and is not wired to live data.

- [ ] **Step 4: Create the hook**

`useEscalationEmailSettings.ts`. Structure and rules:

```ts
const { currentData, isLoading, isError, error, refetch } =
  useGetConfigPropertyByKeyQuery(
    { propKey: ESCALATION_EMAIL_PROP_KEY, orgId },
    { skip: !orgId || isMock }
  );
```

- Read `currentData` (arg-scoped), never `data`, and retain the last decoded record stamped with its `orgId` (so a refetch after a save cannot drop the form to defaults, and a tenant switch cannot show one org's settings to another).
- `loadState`, in this order: `isMock` → `"ready"`; `decoded` → `"ready"`; retained-for-this-org **and** `!isError` **and** `!hasHttpStyleEnvelopeFailure(currentData)` → `"ready"`; `isError` → `isNotStoredMessage(loadError) ? "empty" : "error"`; `currentData !== undefined` → `hasHttpStyleEnvelopeFailure(currentData) ? "error" : "empty"`; else `"loading"`.
- `isLoading: !isMock && !!orgId && isLoading` — never a literal.
- `save(settings)`:
  - mock mode → patch the stub, return `{ ok: true }`.
  - `const propVal = encodeEscalationEmailSettings(storedPropVal, settings)` where `storedPropVal` is `isConfigPropertyRow(currentData?.data) ? currentData.data.propVal : {}`.
  - `loadState === "empty"` → `createConfigProperty({ propKey, propVal })`; otherwise → `setConfigPropertyByKey({ propKey, propVal })`. Both `.unwrap()`, one `try`.
  - `if (hasHttpStyleEnvelopeFailure(response)) return { ok: false, message: readHttpStyleFailureMessage(response) }` — a 401 arrives as HTTP 200 and must not be announced as stored.
  - `catch` → `{ ok: false, message: readMutationError(caught) }`. Never throws.
- `reload` → `void refetch()`. Memoise `loaded` (the section re-seeds its draft from it; a fresh object per render would loop).

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.test.tsx`
Expected: PASS (8 cases).

- [ ] **Step 6: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/escalation/escalationEmailSettingsStub.ts src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.ts src/cms/components/admin/system-configuration/settings/escalation/useEscalationEmailSettings.test.tsx
git commit -m "feat(escalation): add external-email escalation settings hook"
```

---

### Task 4: Section, page tab, copy, and page-level tests

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/escalation/EscalationEmailSection.tsx`
- Modify: `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.tsx`
- Modify: `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json`
- Modify: `src/cms/components/admin/system-configuration/settings/email/emailSettingsI18n.test.ts`
- Modify: `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx`

**Interfaces:**
- Consumes: `useEscalationEmailSettings` and the adapter from Tasks 2–3; `FieldRow` from `../map/settingsControls` (a generic label/help/error row — reuse it rather than duplicating the markup); `Input` from `@/core/components/form/input/InputField`; `Select` from `@/core/components/form/Select` (accepts `id`).
- Produces: `export interface EscalationEmailSectionProps { draft: EscalationEmailSettings | null; onDraftChange: (draft: EscalationEmailSettings | null) => void }` and `export function EscalationEmailSection(props): JSX.Element`.

- [ ] **Step 1: Add the failing page tests**

In `OrganizationSettingsManagement.test.tsx`, append a block after the Email block, with its own state and mocks. Two things this file does **not** have yet and needs: a mock of `@/core/store/api/configPropertyApi` (the page's own document hook is mocked wholesale at `./useOrgConfigProperties`, so nothing else in this file has ever imported that module) — and, because these tests switch tabs, that mock must be in place or the `escalation` tab throws for want of a store.

```ts
const ESCALATION_TAB = "settings.section.escalation";
const escalationState = vi.hoisted(() => ({
  row: undefined as unknown,
  isError: false,
  error: undefined as unknown,
  createdArg: undefined as unknown,
  setArg: undefined as unknown,
}));

vi.mock("@/core/store/api/configPropertyApi", () => ({
  useGetConfigPropertyByKeyQuery: () => ({
    currentData: escalationState.row,
    isLoading: false,
    isFetching: false,
    isError: escalationState.isError,
    error: escalationState.error,
    refetch: () => undefined,
  }),
  useSetConfigPropertyByKeyMutation: () => [ /* records escalationState.setArg */, { isLoading: false } ],
  useCreateConfigPropertyMutation: () => [ /* records escalationState.createdArg */, { isLoading: false } ],
}));
```

Cases:
1. `renders the escalation form on the Escalation tab` — click the tab, then assert `#escalation-assign-mode` and `#escalation-max-limit` exist and the section's own copy key is in `container.textContent` (assert the BRANCH SWITCHED, not just that a click happened).
2. `offers exactly one Save on the Escalation tab` — buttons whose trimmed text is `settings.actions.save` have length 1.
3. `keeps the escalation draft when the admin switches tabs and comes back` — set the mode selector to `manual`/max limit to `5`, click the Map tab, click back, assert the values survived.
4. `creates the key on the first save and sets it afterwards` — empty state → click Save → `escalationState.createdArg` populated, `setArg` undefined; then with a stored row → Save → `setArg` populated.
5. `refuses an out-of-range max limit without calling the server` — set `#escalation-max-limit` to `11`, click Save, assert `settings.escalation.email_external.field.max_limit.error` renders and both `createdArg` and `setArg` are `undefined`.
6. `blocks the escalation Save when the read failed` — `escalationState.error` = the captured 401 envelope → the load-failed banner renders and the tab's Save button is `disabled`.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm test -- src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx`
Expected: FAIL — `settings.section.escalation` is not a rendered button.

- [ ] **Step 3: Create the section component**

`EscalationEmailSection.tsx`, structured like `email/EmailIntegrationSection.tsx`:

- `current = draft ?? loaded`; `applyPatch(patch)` merges and reports `null` when `JSON.stringify(next) === JSON.stringify(loaded)`.
- Header block (`…email_external.title` + `.help`), then a `FieldRow` pair:
  - `#escalation-assign-mode` — `Select` with options `[{ value: "manual", label: t("…field.assign.manual") }, { value: "auto", label: t("…field.assign.auto") }]`, `disabled={isSaving}`.
  - `#escalation-max-limit` — `Input type="number"` `min={String(ESCALATION_MAX_LIMIT_MIN)}` `max={String(ESCALATION_MAX_LIMIT_MAX)}` `step={1}`, `error={Boolean(errors.maxLimit)}`.
- Banners, in the order the email section uses them: `load_failed` (with Retry → `reload`), `not_configured` (`loadState === "empty"`), `not_saved` (rejected or failed write, with the server's own sentence).
- Skeleton only for the first load: `if (isLoading && loadState === "loading")`.
- `cannotSave = loadState === "error" || isSaving`.
- `handleSave`: `validateEscalationEmailSettings(current)` → set errors and **return before any request** when non-empty; then `save(current)`; on `ok` clear errors/banner, `onDraftChange(null)`, toast `…action.save.success`; otherwise keep the draft and show `not_saved` with `result.message`.
- `handleCancel`: `onDraftChange(null)` + clear errors and banner.
- The export must be both named and default (`export default EscalationEmailSection`), matching the Email section.

- [ ] **Step 4: Register the tab in the page shell**

In `OrganizationSettingsManagement.tsx`:

- Add `Bell` to the `lucide-react` import and `import { EscalationEmailSection } from "./escalation/EscalationEmailSection";` plus `import type { EscalationEmailSettings } from "@/cms/types/escalationEmail";`.
- Insert into `SETTINGS_SECTIONS` between `assignment-rules` and `email`:

```tsx
  {
    id: "escalation",
    labelKey: "settings.section.escalation",
    icon: Bell,
    // NOT part of `org.config.properties`: this is its own key
    // (`org.escalation.email.external`), so the page-level Save must never carry it. The section
    // renders its own Save/Cancel bar, like the Email tab.
    editable: false,
    render: ({ sectionDrafts, onChangeSectionDraft }) => (
      <EscalationEmailSection
        draft={(sectionDrafts.escalation as EscalationEmailSettings | null | undefined) ?? null}
        onDraftChange={draft => onChangeSectionDraft("escalation", draft)}
      />
    ),
  },
```

- Nothing else changes: `editable: false` already keeps this tab out of the page's validation and out of the page's Save bar, and `isDirty` already counts any non-empty `sectionDrafts` entry, so an edit here raises the page's unsaved-work indicator (and its unload warning) without further wiring.

- [ ] **Step 5: Add the copy to all three catalogs**

Add under `settings.section` and `settings.escalation` (a new nested object `email_external`, sibling to the existing `group`/`field`/`role`/`banner`/`action` blocks — do not touch those). In the table, `...` stands for `settings.escalation.email_external`:

| key | en | th | cn |
|---|---|---|---|
| `settings.section.escalation` | Escalation | การยกระดับเคส | 升级 |
| `settings.escalation.email_external.title` | External email escalation | การยกระดับเคสผ่านอีเมลภายนอก | 外部邮件升级 |
| `settings.escalation.email_external.help` | Used when a case is escalated to email recipients outside the organisation. | ใช้เมื่อยกระดับเคสไปยังผู้รับอีเมลภายนอกองค์กร | 用于将案件升级至组织外部的邮件收件人。 |
| `...field.assign.label` | Assignment | การมอบหมาย | 分派 |
| `...field.assign.help` | Auto lets the system assign; Manual leaves the choice to the officer. | อัตโนมัติให้ระบบเป็นผู้มอบหมาย ส่วนกำหนดเองให้เจ้าหน้าที่เลือกเอง | 自动由系统分派；手动由工作人员选择。 |
| `...field.assign.auto` | Auto | อัตโนมัติ | 自动 |
| `...field.assign.manual` | Manual | กำหนดเอง | 手动 |
| `...field.max_limit.label` | Maximum escalation levels | จำนวนระดับการยกระดับสูงสุด | 最大升级层级数 |
| `...field.max_limit.help` | A whole number from 1 to 10. | จำนวนเต็มตั้งแต่ 1 ถึง 10 | 1 至 10 的整数。 |
| `...field.max_limit.error` | Enter a whole number between 1 and 10. | กรุณากรอกจำนวนเต็มระหว่าง 1 ถึง 10 | 请输入 1 至 10 之间的整数。 |
| `...banner.not_configured.title` | Not configured yet | ยังไม่ได้ตั้งค่า | 尚未配置 |
| `...banner.not_configured.body` | Nothing has been saved for this organisation yet. The values below are defaults; Save stores them. | ยังไม่มีการบันทึกค่าสำหรับองค์กรนี้ ค่าด้านล่างเป็นค่าเริ่มต้น กดบันทึกเพื่อจัดเก็บ | 本组织尚未保存设置。以下为默认值，保存后即生效。 |
| `...banner.load_failed.title` | Could not load the escalation settings | ไม่สามารถโหลดการตั้งค่าการยกระดับเคสได้ | 无法加载升级设置 |
| `...banner.load_failed.body` | Saving is disabled so the stored settings are not overwritten. | ปิดการบันทึกไว้เพื่อไม่ให้เขียนทับค่าที่จัดเก็บไว้ | 已禁用保存，以免覆盖已存储的设置。 |
| `...banner.load_failed.retry` | Retry | ลองอีกครั้ง | 重试 |
| `...banner.not_saved.title` | Not saved | ยังไม่ได้บันทึก | 未保存 |
| `...banner.not_saved.body` | Your changes were not stored. Fix the problem and try again. | การเปลี่ยนแปลงของคุณยังไม่ถูกจัดเก็บ กรุณาแก้ไขแล้วลองอีกครั้ง | 您的更改未保存，请修正后重试。 |
| `...banner.not_saved.dismiss` | Dismiss | ปิด | 关闭 |
| `...action.save.success` | Escalation settings saved. | บันทึกการตั้งค่าการยกระดับเคสแล้ว | 升级设置已保存。 |

Insert by splicing text at a unique anchor and keeping each file's own line endings — do **not** `JSON.stringify` the whole catalog and write it back, which rewrites thousands of lines for a few dozen additions. Then verify: `node -e "for (const l of ['en','th','cn']) JSON.parse(require('fs').readFileSync('public/i18n/'+l+'.json','utf8'))"` and `git diff --stat public/i18n` — an addition must show as a small number of inserted lines.

- [ ] **Step 6: Extend the i18n coverage test**

In `emailSettingsI18n.test.ts`, add `settings.section.escalation` and `settings.escalation.email_external.field.max_limit.error` to the "scan did not silently match nothing" assertions so a missing section label or error string fails loudly. No other change: the pattern already scans this whole directory, so every new key is covered automatically.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `pnpm test -- src/cms/components/admin/system-configuration/settings/`
Expected: PASS — the new page cases, the hook cases, the adapter cases and the i18n coverage test.

- [ ] **Step 8: Verify the build**

Run: `npx tsc -b && pnpm lint`
Expected: both clean. Then `pnpm dev` and open the page: the Escalation tab appears between Assignment Rules and Email; on a tenant with no stored key it shows the "not configured" notice with Save enabled; the map/assignment Save bar does not appear on this tab.

- [ ] **Step 9: Commit**

```bash
git add src/cms/components/admin/system-configuration/settings/escalation/EscalationEmailSection.tsx src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.tsx src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx src/cms/components/admin/system-configuration/settings/email/emailSettingsI18n.test.ts public/i18n/en.json public/i18n/th.json public/i18n/cn.json
git commit -m "feat(settings): add Escalation tab backed by org.escalation.email.external"
```

Stage the paths explicitly — do not `git add` a directory: the working tree is shared and already dirty.

---

## Out of scope (stated so no task silently does it)

- No consumption of this value anywhere else in the app. Nothing reads `org.escalation.email.external` today, and the escalation engine is a backend concern.
- No change to the unmounted `settings/escalation/*` SLA-rule files (D8), no sidebar or topbar entry (the tab lives inside the existing page), no entitlement feature key (D9).
- No per-key cache-tag scoping (D4).
