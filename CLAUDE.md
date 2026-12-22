# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Cloud Contact Center — a React/TypeScript enterprise web app for case management, CRM (products, inventory, appointments), workflow automation, and dashboards. Built on a TailAdmin dashboard template scaffold, but the template branding in `README.md` no longer reflects the actual product.

## Coding Rules

- Avoid `any` unless necessary.
- Break down components to make them smaller and easier to read.
- Write readable code rather than overly short code.
- Do not delete existing code if you don't understand its function.
- Every time you make a mistake. Write that lesson in CLAUDE.md so you don't have to repeat it next time.

## Workflow

Before creating or modifying code, follow these steps:

- Read the relevant files first.
- Briefly explain your plan for creating or modifying the code.
- Create or modify only the necessary files.
- Check that the code doesn't affect other parts of the code.
- Summarize what you created or modified after you're finished.

## Tech Stack

- **Framework**: React 19 + TypeScript, built with Vite 6
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`)
- **Routing**: React Router v7 (nested `<Routes>` per module, see Module architecture)
- **State**: Redux Toolkit + RTK Query (server state/API); no separate local-state library — component state is plain React `useState`/`useReducer` (e.g. `src/core/hooks/useDashboard.ts`)
- **Data viz**: ApexCharts / react-apexcharts, Recharts
- **Drag & drop**: `@dnd-kit/*`, `react-dnd`, `@hello-pangea/dnd` (different features use different DnD libraries — check the surrounding component before picking one)
- **Calendar/scheduling**: FullCalendar
- **UI primitives**: Headless UI, Radix UI, Lucide icons
- **i18n**: custom JSON-catalog loader (`en`/`th`/`cn`), catalogs served from `public/i18n/` — not Lingui, see i18n section below. Exception: `kms` uses `i18next`/`react-i18next` instead (its own island, see Module architecture).
- **Maps**: the case-form address map supports three interchangeable providers selected via `VITE_MAP_PROVIDER` (`src/core/config/api.ts` → `API_CONFIG.MAP_PROVIDER`): `@arcgis/core` (Esri, default), MapLibre GL + MapTiler, and Longdo (loaded as a `window.longdo` script tag, not an npm package — see `longdoSetup.ts`). Each lives under its own folder in `src/cms/components/case/createCase/map/{arcgis,maptiler,longdo}*`.
- **Export/reporting**: `jspdf`, `html2canvas`, `html-to-image` (dashboard export, `src/cms/components/dashboard/ServiceDashboard.tsx`)
- **Persistence**: `idb` (IndexedDB) for offline/case caching, `js-cookie`
- **Linting/typing**: ESLint (`typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`); TypeScript is `strict` with `noUnusedLocals`/`noUnusedParameters` on (`tsconfig.app.json`) — unused vars/params fail `pnpm build`, not just lint

## Commands

```bash
pnpm install          # this repo uses pnpm (pnpm-lock.yaml is authoritative; package-lock.json is stale)
pnpm dev              # start Vite dev server on :5173
pnpm build            # tsc -b && cross-env NODE_OPTIONS=--max-old-space-size=8192 vite build
pnpm lint             # eslint .
pnpm test             # vitest run (unit tests only)
pnpm preview          # preview a production build
pnpm prod             # build then preview
```

- Mode-specific builds: `vite build --mode <env>` where `<env>` matches one of `.env.dev`, `.env.qa`, `.env.sit`, `.env.staging`, `.env.production` (see Dockerfile `ARG ENVIRONMENT`).
- Test runner is **Vitest** (`pnpm test` / `pnpm test:watch`), added 2026-09 for the case-map Place/Device work. Config is a `test` block in `vite.config.ts` (`environment: "node"`, `include: ["src/**/*.test.{ts,tsx}"]`). Most coverage is pure logic (`*.test.ts` — `src/cms/utils/pointInPolygon.test.ts`, `.../incidentRadius.test.ts`, `src/cms/components/case/formFields/serviceCenterMatch.test.ts`, `src/cms/components/case/createCase/map/device/*.test.ts`, `src/core/config/featureFlags.test.ts`, `src/core/layout/navVisibility.test.ts`); DOM tests opt in per file with a `// @vitest-environment jsdom` docblock and render through `createRoot` + `act` (`MapSettingsSection.test.tsx`, `EntitlementGate.test.tsx`). No E2E. `*.test.ts(x)` is excluded from `tsconfig.app.json`, so `tsc -b` / `pnpm build` ignore tests.
- `depcheck`, `ts-prune`, and `unimported` are devDependencies for manual dead-code audits; run via `npx` (no npm scripts wire them up).
- No ESLint/type-check filtering for a single file is scripted — run `pnpm lint` or `tsc -b` directly, or point ESLint/tsc at a specific path.

## Path aliases

Defined in both `vite.config.ts` and `tsconfig.app.json` — keep them in sync if you add a new top-level module:

```text
@/*      -> src/*
@/core/* -> src/core/*
@/ai/*   -> src/ai/*
@/cc/*   -> src/cc/*
@/cms/*  -> src/cms/*
@/kms/*  -> src/kms/*
```

## Module architecture

`src/App.tsx` mounts one `Route` per top-level module under `SuperLayout`, each module owning its own nested `<Routes>`:

- **`core`** — shared platform: auth, layout shell (`SuperLayout`/`SuperSidebar`/`SuperTopbar`), Redux store, RTK Query base APIs, permissions, dashboard widgets (`src/core/components/dashboard/`, `src/core/components/widgets/`), websocket provider, admin (org/user/role) pages. The intended direction is that other modules depend on `core`, not the reverse — but this isn't fully enforced: `core` currently imports from `@/cms` in dozens of places, including real logic (not just types), e.g. `src/core/providers/AuthProvider.tsx` imports `caseApiSetup` from `@/cms/components/case/uitls/CaseApiManager`. Treat `core` → `cms` imports as an existing tangle to work around, not a pattern to extend.
- **`cms`** — the main product surface, mounted at `/cms/*` (see `ROUTE_PREFIX` in `src/core/router/routePrefix.ts` — currently the only module with a registered prefix; `ai`/`cc`/`kms` don't have one) and also the default redirect target (`/` → `/cms`). Contains case management, CRM (products/inventory/orders/services), appointments, workflow builder pages, area/skill/unit admin, and reporting. This is where most feature work happens.
- **`cc`** — a separate, much smaller "Cloud Contact" app (dashboard/workspace) with its own `App.tsx`, still early-stage. Owns the incoming-call screen pop (`src/cc/components/incomingCall/`): a popup mounted globally in `src/App.tsx` that consumes the normalized `CALL_INCOMING` websocket event (contract + type guards in `src/cc/types/incomingCall.ts`), resolves the caller to a customer + recent cases via existing cms endpoints, and prefills Create Case via query params (`phoneNo`/`customerId`). A dev-only mock emitter (`VITE_MOCK_API="true"` + `window.emitMockIncomingCall(...)` in the devtools console) stands in until the backend 3CX adapter exists. `cc → cms` imports are established practice; `cms → cc` imports are not.
- **`kms`** — a fully built-out Knowledge Management System (articles, category manager, broadcast, banner management, file manager, its own dashboard — ~130 files under `src/kms/`), but architecturally an island: it runs `antd` for UI, `@tanstack/react-query` for server state (its own `QueryClient` in `src/kms/App.tsx`), `i18next`/`react-i18next` for i18n, and its own `ThemeContext` — none of `core`'s RTK Query/Redux/custom-i18n patterns apply inside it. Don't reuse `core`/`cms` UI or data-fetching conventions when working in `kms`, and don't import `kms` patterns back into `core`/`cms`.
- **`ai`** — still a stub: `App.tsx` renders only a catch-all `NotFound` route. Don't assume functionality exists there beyond the route mount.

Within `cms` (and to a lesser extent `core`), feature areas follow a consistent split: `components/<feature>`, `pages/<Feature>`, `store/api/<feature>Api.ts` (RTK Query), `store/api/graphql/<feature>Queries.ts` (GraphQL mapping), `types/<feature>.ts`.

## State management

Redux Toolkit store (`src/core/store/index.ts`) combines four RTK Query API slices (`baseApi`, `baseApiCrm`, `baseWelcomeCrmApi`, `graphqlApi`) plus plain slices (`auth`, `notifications`, `realtime`, `ui`). CMS-specific endpoints are injected into the core `baseApi`/`baseApiCrm` via `injectEndpoints` from files under `src/cms/store/api/`, not a separate store.

### Hybrid REST/GraphQL query layer (important, non-obvious)

RTK Query endpoints are written as normal REST calls (`query: () => ({ url: "/area", params })`), but `createHybridBaseQuery` (`src/core/store/api/hybridBaseQuery.ts`) intercepts every request and, when `VITE_USE_GRAPHQL === "true"`, auto-converts it to a GraphQL call by looking up the request's `url` in a global map (`GQL_MAP` in `src/core/utils/gqlMapper.ts`) built by merging per-feature `GQL_<FEATURE>` objects from `**/store/api/graphql/*Queries.ts` files. Each entry maps a REST path to `{ operationName, root, inputType?, fields }`, which `buildGraphQLQuery` turns into an actual GraphQL document.

Implications when adding a new endpoint:

- Add the RTK Query endpoint as usual (REST-shaped `url`).
- If a GraphQL equivalent exists on the BFF, add a matching entry to the relevant `graphql/*Queries.ts` file keyed by the exact REST `url` string, and register it in `GQL_MAP` (`src/core/utils/gqlMapper.ts`).
- There is no REST fallback once GraphQL is enabled (`VITE_USE_GRAPHQL === "true"`): a URL with no `GQL_MAP` entry, or a GraphQL call that errors, is logged via `console.error` and returned to the caller as a hard error — it does not silently retry via REST. This means enabling GraphQL in an environment requires `GQL_MAP` coverage for everything that environment actually calls; any gap is a user-facing failure, not a silent degrade. (The separate `VITE_USE_GRAPHQL !== "true"` switch still routes everything through REST directly, with GraphQL never attempted — that's unaffected.)
- File uploads (variables containing a `File`/`Blob`) are routed through `graphqlBaseQuery` (multipart) instead of `fetchBaseQuery`, since the latter would `JSON.stringify` and lose the file.
- **A business failure is a real RTK error, but only when it is conclusive.** The BFF answers a rejected operation with HTTP 200 and `{ status: "-1", msg: "...", data: null }`. `hybridBaseQuery` runs every response (both transports) through `readEnvelopeStatus` (`src/core/utils/apiResponseStatus.ts`) and converts a `"failure"` verdict into an RTK error carrying the envelope in `error.data` — so `.unwrap()` rejects and a query hook reports `isError`. An **inconclusive** status deliberately still resolves: the *number* `-1` is what `normalizeToApiResponse` substitutes when the server omits `status`, so treating it as a failure would break every endpoint that just doesn't return the field. Two consequences worth knowing: `normalizeToApiResponse` also coerces `data: extracted?.data ?? []`, and `Boolean([])` is `true` — so a resolved response can still carry a truthy-but-empty payload, and callers must validate the payload's *shape*, never its truthiness (see `isAreaCountryTree` in `src/cms/utils/areaTree.ts`). Login is unaffected by any of this: it runs on the `graphqlApi` slice, whose base query is `graphqlBaseQuery`, not the hybrid one.
- **The REST and GraphQL transports hand callers different things back.** On the GraphQL transport a caller receives the whole `{ status, msg, data, desc }` envelope. On the REST transport `normalizeToApiResponse` unwraps it, so a mutation that returns an object payload resolves to that payload with no `status` at all. That is why `isApiSuccess()` — which answers "is this envelope successful" — reads a perfectly good REST response as a failure. An upload or mutation that must work on both transports should test `readEnvelopeStatus(response?.status) === "failure"` (a conclusive failure is already converted into a rejection upstream) and read the payload as `response?.data ?? response`. Found while verifying the Area import upload with `VITE_USE_GRAPHQL=false`; `isApiSuccess` there reported a successful import as failed.

## Auth, permissions, and routing guards

- `AuthProvider` (`src/core/providers/AuthProvider.tsx`) + `ProtectedRoute` (`src/core/components/auth/ProtectedRoute.tsx`) gate the whole app in `main.tsx`.
- Permission checks go through `PermissionManager.hasPermission(user, permission)` (`src/core/utils/permissionManager.ts`), enforced via the `PermissionGate` component (`src/core/components/auth/PermissionGate.tsx`) and the `usePermissions` hook (`src/core/hooks/usePermissions.ts`).
- `TokenManager` (`src/core/utils/tokenManager.ts`) is the source of truth for the JWT; RTK Query base queries pull the token from Redux `auth` state or fall back to `TokenManager`.

## Entitlements (paid capabilities)

Visible = entitled **and** permitted. `useEntitlements()` (`src/core/hooks/useEntitlements.ts`) answers "did this tenant buy X"; `PermissionGate`/`usePermissions` answer "may this user do X". Deliberately no admin bypass: entitlements are tenant-scoped.

**The source is the tenant's own config property, not this repository.** One JSON document per tenant lives in `org.entitlement.properties` (`public.config_properties`), written by the separate **Provisioning system**; this app only reads it (`entitlementSlice` → `configPropertyApi.getConfigPropertyByKey`). Contract and decisions: `docs/ENTITLEMENT-Provisioning-Contract-Plan.md`, schema: `docs/contracts/entitlement.v1.schema.json`, decoder: `src/core/config/entitlements/entitlementDocument.ts`, response→state table: `.../entitlementResponse.ts`. `src/core/mocks/entitlements/` is **mock mode only** (`VITE_MOCK_API`); the login form's organization autocomplete is the one place those names are still read, and it suggests strings — it does not grant anything.

- **`features[]` is the only field that grants anything.** `plan`, `skus` and `limits` are display-only and are never expanded into features at runtime. A frontend that derived grants from the package tier would hand a tenant a capability it did not buy.
- **Four states, and two of them deny.** `ready` and `not_provisioned` (no document yet ⇒ baseline Essential, decision D4) carry `data`; `invalid` (unsupported `schemaVersion`, non-array `features`) and `error` (401/403/500, transport failure, 15 s timeout) leave `data: null` on purpose. Never turn a failed read into a grant — that is the whole reason the gates use `hasFeature`.
- **A missing key arrives as a rejection, not as an empty success.** The BFF answers `status: "-1"` ("Config property not found") and `hybridBaseQuery` turns that into an RTK error, so "nothing provisioned yet" is recognised by its *wording* in the catch path — one place, `entitlementResponse.ts`. Do not reintroduce a second copy of that pattern.
- **`isLocked(feature)` vs `hasFeature(feature)` are not interchangeable.** `isLocked` is fail-OPEN while unresolved, which is right for *rendering a lock badge* and wrong for *deciding whether a capability may run*. Every gate (`EntitlementGate`, `ProtectedRoute requiredFeature`) uses `hasFeature`; menus keep `isLocked` because a menu entry grants nothing and switching it would make entitled menus flicker on every login.
- **`loadedForOrg` is stamped when a load STARTS, not when it settles.** The bootstrap effect keys off it; stamping only on settle made the `idle→loading` transition re-run the effect and fire a second request for the same tenant.
- **Gate the capability, not the component that happens to render it.** `entitlement.gis` used to be enforced only in `AddressMap` (the map SDK switch), so every GIS surface that renders *without* a map stayed open: the assignment picker's ETA/TTL column (a `routeService` call), the dispatch heatmap and the case-area choropleth. When adding a paid capability, enumerate every consumer of the service/provider behind it (`routeService`, `boundarySource`, an SDK import), not just the widget that draws it. Chokepoint gates now live at every provider switch: `AddressMap`, `CaseAreaChoroplethMap`, `DispatchHeatmap`.
- **Enforcement must not depend on `VITE_SHOW_ENTITLEMENT_UPSELL`.** That flag decides whether a locked thing is *announced* (`LockedFeature`) or hidden (`null`); the gate itself (`EntitlementGate`, `ProtectedRoute requiredFeature`, `isWidgetAvailable`, the picker's column list) applies either way.
- **Every catalogue key must name its gate.** `FEATURE_CATALOG` (`src/core/config/entitlements/featureCatalog.ts`) and `FEATURE_SURFACES` (`.../featureSurfaces.ts`) are checked against each other by `featureSurfaces.test.ts`: a new feature key either lists the files that enforce it or states why it has no UI surface, and every listed path must still exist. Adding a feature key without a `FEATURE_SURFACES` entry fails that test on purpose.
- **The Organization Settings page is gated per section, and the gate is one rule.** `map` needs `entitlement.gis`, `assignment-rules` needs `entitlement.cad`; `subscription` is deliberately ungated because it reports the entitlement set. `settingsSectionAccess.ts` decides three things from that one rule: whether the tab exists, whether the section may block the page-level Save, and whether it can be focused to show an error. A locked section is **not validated** — its errors could never be fixed, so Save would look inert — and its tab is dropped when `VITE_SHOW_ENTITLEMENT_UPSELL` is off (a locked tab would open an empty pane, not a notice). Adding a gated section means setting `feature` in `SETTINGS_SECTIONS`, wrapping its content in `EntitlementGate`, and listing both files in `FEATURE_SURFACES`.
- **Org-level narrowing sits *under* the entitlement.** The assignment picker's ETA/TTL column needs `hasFeature("entitlement.gis")` **and** the org's `staff.etaTtl.applyToAssignmentPicker`; whichever is off hides it. `/dashboard/case-summary-by-area` is route-gated on `entitlement.gis` (the page is a map end to end), while `/dashboard/dispatch` is not — only its heatmap section is withheld, because its KPIs, officer panel and event feed are not GIS.
- **Menu parity is not automatic.** Three hand-maintained menu arrays declare `feature?`: `SuperSidebar`, `cms/layout/AppSidebar` and `SuperTopbar`'s "More" dropdown, all filtered by the shared `hideLockedNavItems` (`src/core/layout/navVisibility.ts`). Adding a feature-gated entry to one means adding it to the others that list the same route — otherwise the un-updated menu advertises a dead link.
- **Provenance is shown on purpose.** Subscription & Entitlements distinguishes "provisioned", "not provisioned yet", "invalid document" and "read failed" (`EntitlementProvenanceBanner`) and offers the only refresh — entitlements load once per session, so a change made by Provisioning appears after a refresh or the next login, never by polling.
- **Before enabling this in an environment, seed the tenants.** Every tenant without an `org.entitlement.properties` row drops to the Essential baseline — including tenants that had an Enterprise-grade fixture. `node scripts/validate-entitlement-doc.mjs` checks a written document against the schema.

## PII (personal data)

The frontend **renders** PII; the BFF **masks** it. Everything the client does with personal data is downstream of the backend's published contract (`/api/v1/customer*`, `/case/{id}`, `/dispatch/{caseId}/SOP`, `/customer_contacts`), and the single source of truth in code is `src/core/security/piiFields.ts`.

Three tables, one per entity — do not merge them:

| Table | Entity | Fields | Permission |
|---|---|---|---|
| `CUSTOMER_PII_FIELDS` | `Customer` | `citizenId`, `photo`, `mobileNo`, `landline`, `email`, `gender`, `blood`, `address.*` and `currentAddress.*` (all 13 parts each) | `pii.user.sensitive.personal` |
| `CASE_PII_FIELDS` | the case's own phone number | `phoneNo` | `pii.case.phoneNo` |
| `CONTACT_PII_FIELDS` | `CustomerContact` | `contactPhone` | `pii.user.sensitive.personal` |

Dynamic-form fields an admin marks (`IndividualFormField.pii`) are the **only** place the two-way `pii.customer.general.personal` / `pii.customer.sensitive.personal` split applies — see `piiPresets.ts` in `cms`.

**The permission on a rule is the backend's, not ours.** The customer record is filed under `pii.user.*` while dynamic form fields are under `pii.customer.*`; that inversion is the contract, not a mistake. A rule pointed at the wrong permission fails silently in the worst direction — masked for everybody, or editable by everybody.

**`*` is a wire contract.** `MASK_CHAR` is `*` because the backend's write-back safeguard recognises a masked value by that pattern and restores the stored one. Any other character turns an echoed redaction into a real value written over the record.

**`mask*` vs `redact*` — two families, deliberately.** `maskValue` / `maskAddress` / `maskDynamicField` are gated by `PII_MASKING_ENABLED` and are for read-only surfaces whose display the backend already owns. `redactValue` / `redactAddress` / `redactDynamicField` (plus the case and contact variants) ignore the flag and answer only to permissions — they are what a **locked** field renders, because "may this viewer see this value?" cannot depend on which layer the deployment put in charge. A locked field is never an `<input disabled>` or `readOnly`: it renders as text styled to match an input (`MaskedField`), since a disabled input still advertises a field the user cannot have.

**The write path is not optional.** A form's PATCH body is built from state, not from the DOM, so once the backend redacts what it sends, the redaction *is* the state. Unviewable customer keys are dropped by `omitUnviewableCustomerPii`; the case phone number and dynamic-form answers are echoed and rely on the backend's write-back safeguard. When adding a surface, answer both questions: what does this form actually submit, and is a redaction in it?

**A field with two owners needs both permissions.** The case phone input displays `customerData.mobileNo` (customer record) and is submitted as the case's `phoneNo` (case data), so `canEditCasePhoneNo` requires both — with either missing the write is silently discarded.

**Photo cannot be masked** — a redaction string in `<img src>` is a broken image — so its call sites branch on `canViewField("photo")` and fall back to the initials.

## Dashboard widgets

Dashboard composition lives in `src/core/hooks/useDashboard.ts` (plain React state, types in `src/core/types/dashboard.ts`: `DashboardWidget`, `WidgetConfig`, `WidgetType`, `DashboardLayout`) plus `src/core/components/dashboard/` (`Dashboard.tsx`, `DashboardGrid.tsx`, `WidgetLibrary.tsx`). Reusable widget components live in `src/core/components/widgets/` (e.g. `MetricWidget.tsx`, `ChartWidget.tsx`, `TableWidget.tsx`); feature-specific widgets live under `src/cms/components/widgets/` (e.g. `CaseStatusWidget.tsx`, `SLAMonitorWidget.tsx`).

## Real-time and offline

`WebSocketProvider` (`src/core/components/websocket/websocket.tsx` — note the file's internal header comment still says `src/crm/...`, ignore it) wraps the app in `main.tsx` with `autoConnect`. It updates local IndexedDB (`idbStorage`, `src/cms/components/idb/idb.tsx`) and case list caches on incoming messages so case data stays live without a full refetch. `VITE_WS_URL` / `VITE_WEBSOCKET_BASE_URL` and the `/ws` Vite proxy (`vite.config.ts`) drive this in dev.

**The socket is authenticated per connection, not per frame.** A browser cannot set a header on a WebSocket upgrade (`new WebSocket(url, protocols)` has no header parameter), so the JWT rides in-band on the `SUBSCRIBE` frame as a flat field: `{ EVENT: "SUBSCRIBE", orgId, username, access_token }`. All of that lives in `src/core/components/websocket/websocketAuth.ts` — build frames through it rather than hand-writing a payload, and never read `localStorage.access_token` directly (use `TokenManager.getToken()`, which also covers `sessionStorage`). The provider fails closed with no token (`connectionState: "unauthorized"`), treats close `4401`/`4403` as "refresh once, then stop", and leaves every other outgoing frame token-free on purpose (`STAMP_EVERY_OUTGOING_FRAME`). Do not reintroduce a `Sec-WebSocket-Protocol` or query-string carrier — both were tried and dropped (see `docs/WEBSOCKET-Auth-Token-Implementation-Plan.md` §4). Server-side validation is still pending — see `docs/backend-dependency-requests.md` BDR-10, so "the FE sends a token" is not yet "the socket is authenticated".

## i18n

Runtime JSON catalogs, not Lingui — `src/core/config/i18n.ts` fetches `/i18n/{lang}.json` (served from `public/i18n/{en,th,cn}.json`) and caches them per language (`th` is default). `LanguageContext`/`LanguageContextObject` (`src/core/context/`) expose the active language and lookup; `TranslationLoader` (`src/core/components/common/TranslationLoader.tsx`) preloads all catalogs and gates initial render until ready (`main.tsx`). To add a translation key, add it to all three files under `public/i18n/`.

Note: `@lingui/*` deps, `.babelrc`, and `lingui.config.js` are leftover from an earlier approach and unused anywhere in `src` (including `kms`) — don't build new i18n on top of Lingui macros. `kms` is the one exception to everything above: it uses `i18next`/`react-i18next` (`src/kms/i18n/i18n.ts`, `lng: "th"`, `fallbackLng: "en"`) instead of the catalog loader — keep that self-contained rather than wiring it into `LanguageContext`.

## Rich text editing (message bodies)

`src/core/components/rich-text/` is the one rich-text editor (Tiptap 3 on `@tiptap/starter-kit`, plus `@tiptap/extension-text-style` for the palette-restricted colour mark — Link and Underline ship inside StarterKit 3.x, so they are not separate dependencies and must not be registered twice). It is presentational: `value` in, `onChange` out, HTML strings both ways, and it knows nothing about message templates or placeholders. The Placeholder Selector plugs in through `renderToolbarActions(insertText)`, which is why one selector serves both the escalation subjects and the message body.

- **The sync contract is one string.** The editor remembers what it emitted (`lastEmittedRef`); a `value` equal to it is an echo and is ignored, a different one is applied with `setContent(value, { emitUpdate: false })`. A parent that reformats the HTML (trim, prettify) before passing it back will have the document replaced on every keystroke. `setEditable` also emits `update` by default — always pass `false` (see the anti-regression lesson).
- **Two files decide what a body may contain:** `src/core/utils/richTextSchema.ts` (allowed tags/attributes, `inspectRichTextHtml`, `isRichTextHtmlEmpty`) and `.../rich-text/richTextEditorExtensions.ts` (the actual schema). Keep them in step — `richTextRoundTrip.test.ts` builds an editor from the real extensions and is what proves they agree.
- **Colour is palette-only, text-level, inline `span` style.** `src/core/utils/richTextColors.ts` is the single source: a fixed text-colour palette + a fixed light background-highlight palette, `normalizeRichTextColor`, and `readRichTextSpanStyle`. `richTextColorExtension.ts` adds the palette-restricted `TextStyle` + global attributes/commands (`<span style="color: …; background-color: …">` — ONE span, never `<mark>` or a block style); `RichTextColorControl.tsx` renders the two toolbar pickers. Every layer uses the same reader/writer: Tiptap's `parseHTML` drops any non-palette value (including pasted HTML), the inspector flags any other `style` declaration or colour as lossy, and preview paints only palette values. The DOM serializer writes colours as `rgb(...)`; both hex and `rgb()` are accepted and normalised to the palette hex by the shared module. Colour applies to the Message Template body and the Send Email composer (shared editor); `PlaceholderChipInput` (subject, plain text) deliberately has none. Block/paragraph background, font size/family and free colour pickers are out of scope.
- **A record with markup the schema drops is not handed to the editor.** `MessageTemplateFormModal` inspects the body it loaded and keeps such a template in the raw HTML textarea, with a warning naming what would be lost (`<div>`, `<span style="font-size: …">` / non-palette colour, tables, inline CSS outside the two colour properties); "open in the editor anyway" makes that lossy path explicit. `class`/`id`/`dir`/`lang`/`data-*`/`aria-*` are dropped silently because they cannot change what a recipient sees. `h1`–`h6` are preserved; the toolbar only offers 1–3. A palette-coloured `<span>` is representable and opens in the editor; any bare `<span>` is accepted (its wrapper is meaningless and the words survive).
- **`<p></p>` is not content.** An untouched editor serializes exactly that, so body validation uses `isRichTextHtmlEmpty` (a `{{token}}` counts as content, an empty paragraph does not) rather than `trim()`.
- **A `{{key}}` token is decorated, never converted.** `richTextTokenChips.ts` draws a badge over the text (an inline decoration plus a widget × that deletes the range) so the admin reads the translated label while the document — and therefore `getHTML()` and the backend payload — still holds the literal `{{country}}`. It is a decoration precisely so the token keeps behaving like text: select it, press Bold, and the document becomes `<strong>{{country}}</strong>`. An inline node was rejected: an atom cannot take marks and its `renderHTML` would wrap the token in a `<span>`, changing the wire format. Labels come from the caller through `tokenChips` (`MessageTemplateFormModal` builds them from the placeholder source and the active language); an unmapped key stays raw text.
- **A token is ALWAYS a badge; no action ever reveals its raw text.** Nothing — caret on it, selection, formatting, deleting — renders `{{country}}` on screen. Selecting a badge tints it (`rc-token--selected`) so the admin can then use the toolbar (Bold, paragraph, list) exactly as on ordinary text, and the document becomes `<strong>{{country}}</strong>`. This superseded an earlier rule that revealed the token under the caret: it fixed the caret but broke the product rule, and the caret is now handled by keeping it out of the badge (see the next bullets).
- **Deleting a token deletes the WHOLE token.** The plugin's `handleKeyDown` turns Backspace/Delete on a token into one range delete (plus the separator space this editor inserts after it). Without that, the browser removes one `}` at a time and leaves `{{country}` on screen — which is exactly what "no token reverts to text" forbids.
- **Why the caret stays outside the badge, and what that costs.** The badge hides its text with `font-size: 0`, and a caret inside a zero-size run is zero HEIGHT — nothing is painted (measured: `getClientRects()` height 0, no caret in a screenshot). So insertion writes the token AND a space in one transaction and leaves the caret after that space; the badge is immediate and the caret visible. A caret placed *inside* a badge is still invisible, which is why deleting there is handled as a whole-token delete rather than as text editing.
- **Tokens come from the picker, not from typing — and the UI never shows the syntax.** The scan still recognises `{{key}}` text (kept on purpose: stored templates and the round-trip path depend on it), but no admin-facing string contains `{{`: the editor's empty hint says "type your message here", the field hint points at Quick insert / Insert data, the selector rows and their tooltips show the LABEL only, and the only `{{…}}` left in the catalogs are interpolation parameters (`{{name}}`, `{{term}}`). When adding copy for this feature, do not use a token as an example.
- **Preview renders the body through an allowlist, and never `innerHTML`.** `RichTextPreview` parses the stored HTML with `DOMParser` and re-emits the editor's own tags as React elements: scripts/styles/iframes are dropped, unknown wrappers are unwrapped (their words kept), attributes are discarded except the validated palette `color`/`background-color` on a `span`, and links become non-clickable spans with the address in `title` (a click must not abandon a half-finished form). The preview is deliberately a white "paper" surface in both themes (no `dark:` variants inside the body) so a stored dark text colour cannot vanish against a dark preview. The form's Preview toggle and the View modal's default view both use it; the View modal keeps the stored markup behind a "HTML source" toggle.
- **Preview substitutes fields, and never prints `{{…}}`.** `messageTemplatePreview.ts` maps a field to a demo value for the keys an escalation uses, otherwise to `[label]` — and the sample-data note under the preview (`preview_hint`) says the values are not a real case. The same module's `maskTokensForPreviewSource` replaces every token with `[label]` in the source panel, so even the raw markup shown to an admin contains no token syntax.
- **Links are refused by scheme, not sanitized.** `src/core/utils/richTextLink.ts` allows http/https/mailto/tel and upgrades a bare host to https; everything else, including `java\nscript:`, is refused before it becomes an `href`. That is authored-input hygiene, not this app's XSS boundary: no surface renders stored HTML with `dangerouslySetInnerHTML`, and the backend sanitises before sending.

## Environment configuration

Per-environment `.env.*` files (`.env` plus `dev`/`qa`/`sit`/`staging`/`production`) define `VITE_BASE_URL`, `VITE_GRAPHQL_BASE_URL`, `VITE_WEBSOCKET_BASE_URL`, feature flags, and case-list tuning (`VITE_GET_CASE_PER_REQUEST`, SLA warning/alert thresholds in seconds, etc.). `src/core/config/api.ts` resolves these into `API_CONFIG` at runtime (`resolveRuntimeEnv`). These files carry real staging credentials/URLs — treat them as sensitive, don't paste their contents into commits, issues, or external tools.

When `VITE_MOCK_API=true` (checked in `src/core/utils/constants.ts` / `src/cms/utils/constants.ts`), some UI reads from static fixtures instead of the API — `src/core/mocks/*.json` (permissions, roles, users) and `src/cms/mocks/*.json` (appointments, case history, workflow data). If a feature behaves oddly, check this flag before assuming the API integration is broken.

**Presentation flags** (`src/core/config/featureFlags.ts`) hide whole surfaces without touching the data behind them. Both are SHOW flags whose default is ON: only the literal `"false"` (trimmed, case-insensitive) turns anything off, because `.env`/`.env.*` are gitignored here and an environment that has not been given the key must keep behaving as before. They are read at build time (Vite inlines `import.meta.env`), so changing one needs a dev-server restart or a rebuild.

- `VITE_SHOW_CASE_IOT` → `CASE_IOT_ENABLED`: the IoT surfaces of the create/edit case screens — the Device ID and alert-date fields (`caseFormFields.tsx`, `createCaseSchedule.tsx`), the Device layer and its Link/Unlink popup on the case map (`CaseLocationSection.tsx`, `CaseDisplay.tsx`, `CaseStaffMapField.tsx`), and the read-only rows (the `CasePanel` "Device info" tab, `OverviewTab`, `CaseDisplay`). `deviceId`/`startedDate` still travel in the case payload — the update request replaces the record, so hiding the input must not drop the value.
- `VITE_SHOW_ENTITLEMENT_UPSELL` → `ENTITLEMENT_UPSELL_ENABLED`: the "not in your package" UI — `EntitlementGate`'s inline lock block, `ProtectedRoute`'s `requiredFeature` lock page, and the sidebar lock badges/entries (`hideLockedNavItems` in `src/core/layout/navVisibility.ts`). With it off, inline gates render nothing and route-level gates redirect to `/cms` (never a blank page). The tenant's own Subscription & Entitlements settings page is not an upsell and is unaffected.

**`VITE_ENABLE_PII_MASKING`** (`src/core/security/piiConfig.ts`) is the one flag with the opposite polarity: OFF unless an environment sets the literal `"true"`. The backend is the masking layer (see PII above), so a deployment that has not been given the key must not mask a second time — and double-masking is lossy, not merely redundant (`maskYearOnly` cannot re-parse an already-redacted date and collapses it to a full mask). Everything permission-driven — locked fields, `omitUnviewableCustomerPii`, the whole `redact*` family — stays live either way and must never be gated on this flag.

## Known quirks

- **No CI, no git hooks**: there's no `.github/workflows` and no Husky config — don't assume lint/build/tests run automatically on commit or push.
- **`.stylelintrc.json` is orphaned**: the config file exists at the repo root, but `stylelint`/`stylelint-config-standard` aren't in `package.json` or `pnpm-lock.yaml` — there's no `pnpm lint:css` or similar script. Don't assume Stylelint runs anywhere.
- **`src/cms/components/d&d upload/`** has a space and `&` in the directory name — quote the path in any shell command that touches it.
- **Commented-out code is often intentional history, not clutter**: files like `src/core/store/api/baseApi.ts` keep large versioned blocks (`v1.0`, `v2.0`, `v3.0`) of superseded implementations commented out inline instead of deleting them. This is the concrete form the "do not delete existing code you don't understand" rule takes in practice — leave these blocks alone unless asked to clean them up.
- **`createCaseSchedule.tsx`** (`src/cms/components/case/createCase/`) is ~1,000 lines — a known exception to the "break down components" rule, not a pattern to copy into new code.
- **`/customer_contacts` has no `custId` filter and no total.** `GetListCustomerContact` takes only `start`/`length`, so `useCustomerContacts` sweeps pages (50 at a time, capped at 5) and filters by customer client-side. Hitting the cap sets `isPartial` and the tab says the list may be incomplete — a single-page fetch would silently drop contacts for any customer whose rows land beyond it. Check the contract before "simplifying" it.
- **`CustomerContact.contactName` / `contactAddr` are not classified.** The PII matrix lists only `contactPhone` for that entity, so a contact's own name and full address render in the clear even though the customer's address is masked. Closing that gap is a contract change, not a UI change.

## Build/deploy notes

- Vite `manualChunks` puts most of `node_modules` into a single `vendor` chunk, but deliberately leaves `@arcgis`/`@esri`/`@amcharts`/`@vaadin`/`@zip.js` and `maplibre-gl` (+ its transitive deps) unassigned so Rollup keeps them in their own lazy-loaded async chunks instead of dragging the ~12MB ArcGIS SDK or the MapTiler stack into the eager bundle — see the comment block above `manualChunks` in `vite.config.ts` before changing it. `maplibre-gl` is also excluded from `optimizeDeps` (its Web Worker breaks if pre-bundled). There's further commented-out per-library chunking left in the file if more bundle-size work is needed later.
- Docker build (`Dockerfile`) is a two-stage build: `npm run build -- --mode ${ENVIRONMENT}` then served via nginx (`nginx.conf`).
- Dev server proxies `/api` and `/ws` to `VITE_BASE_URL`/`VITE_WEBSOCKET_BASE_URL` to avoid CORS in local dev.

## Anti-Regression

Every mistake or correction must become a reusable rule in
`.agents/skills/anti-regression/SKILL.md`.

Fix → Learn → Document → Check before repeating similar work.
Never repeat a documented mistake.
