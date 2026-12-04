# TASK-2026-CORE-0001 — Tenant Entitlements & Subscription-Based Feature Gating

## Identity

- Task: Package/entitlement system (Essential / Professional / Enterprise tiers) gating features by tenant subscription
- Ticket: Not located (provisional ID)
- Project: Cloud Contact Center
- Feature Area: core / entitlements (consumed by cms, kms, cc)
- Role: Owner (implementation)
- Status: **Delivered** — committed `8acc496`, released **0.85.0** (2026-09-25); rollout continued in **0.86.0** (2026-09-28, commit `9fe8d1d`); source of truth moved from fixtures to the tenant's own provisioning document, released **0.109.0** (2026-11-27, commits `aea4ece` / `f9a8274` / `6df959d`) — see the 2026-11-27 update at the end of this record
- Date: 2026-09-25 (initial), 2026-09-28 (rollout), 2026-11-27 (provisioning contract + fail-closed gates)
- Source Confidence: Explicit (git log + diffs); business/pricing rationale Unknown (no ticket found)

## Context

The product previously had no concept of tenant subscription tiers — all authenticated
tenants saw the same feature set. `docs/CC-Super-App-Product-Pricing-Model.md` exists in the
working tree (untracked) alongside this work, suggesting a pricing-tier plan was in progress,
but no ticket links the two — Strongly Inferred, not confirmed.

## Problem

KB (`kms`) and GIS/Maps routes, and specific sub-features within them, needed to be
restricted per subscription tier without a backend entitlement service necessarily being
ready first, and without silently breaking navigation for tenants who lack a tier.

## My Contribution

I implemented the full client-side entitlement layer:

- `resolveEntitlements.ts` (`src/core/config/entitlements/`) — pure resolution logic from a
  tenant's package/SKU to a feature-flag map, with a dedicated unit test file
  (`resolveEntitlements.test.ts`, 139 lines) and fixture-based tests
  (`entitlementFixtures.test.ts`, 62 lines) covering 4 mock tenants (`bma`, `sih`, `sky-ai`,
  `default`).
- `EntitlementGate`, `EntitlementLockedPage`, `LockedFeature`, `UpgradeModal`,
  `useUpgradePrompt` — the reusable gating UI: a route-level gate, a full locked-page
  fallback, an inline locked-feature wrapper, and an upgrade-prompt modal.
- `useEntitlements` / `useEntitlementsBootstrap` hooks + `entitlementSlice.ts` (Redux) to
  load and cache the tenant's entitlement state.
- Wired the gate into `ProtectedRoute.tsx` (KB and GIS/Maps routes) and into
  `SuperSidebar.tsx` (lock badge + upgrade prompt on nav items for unentitled features).
- Added a **Subscription & Entitlements** section to Organization Settings showing plan,
  seat usage, and per-feature status.
- Fixed a gap in `AuthProvider.tsx`/`types/auth.ts`: login now backfills the tenant key used
  for entitlement lookup when the BFF omits it, so entitlement resolution doesn't silently
  fail for tenants missing that field.
- 2026-09-28: extended the rollout — grouped the Place/Device map menus under a new
  "Map Management" parent in `SuperTopbar.tsx` (commit `e84d99d`), added a KB semantic-search
  toggle gated behind `entitlement.kb.semantic_search` (`kms`, commit `545253f` — UI is a real
  consumer of the gate; the semantic-search backend endpoint itself does not exist yet, so
  entitled tenants see "coming soon" rather than a working feature), and added a `cc` live-chat
  placeholder page set gated behind an entitlement flag (commit `caf8bc4`) as a second
  cross-module consumer of the same gate. Documented the pattern as an anti-regression rule
  (commit `6b62dbf`, see `.agents/skills/anti-regression/SKILL.md`). Published as **0.86.0**
  together with the case-overview map (TASK-2026-CMS-0016).

## Technical Decision

### Context
Feature gating needed to work before any backend entitlement service was necessarily final,
across three architecturally different modules (`core`/`cms` on RTK Query, `kms` on
`antd`+`react-query`, `cc` as its own app shell).

### Options Considered
- Gate at the API layer only (block requests) — rejected, doesn't prevent a confusing broken
  UI for users who can see a nav item they can't use.
- Gate per-component ad hoc in each module — rejected, would duplicate the lock/upgrade-modal
  UX three times with drift risk.

### Decision
Built a single core-owned gate (`EntitlementGate`/`useEntitlements`/`isLocked(feature)`) that
any module can import and check against a feature-key catalog (`featureCatalog.ts`), keeping
gating logic and UX centralized in `core` while individual modules only decide *which* feature
keys to check.

### Rationale
Matches the existing architectural direction (other modules depend on `core`) and avoids
three parallel implementations of the same lock/upgrade-prompt pattern.

### Trade-offs
Mock entitlement fixtures (`src/core/mocks/entitlements/*.json`) stand in for a real backend
entitlement service — real tenant-to-package mapping and enforcement server-side is Unknown /
not yet verified.

### Expected Impact
Enables tiered pricing to be enforced in the UI ahead of, or independent from, backend
enforcement, and gives a single reusable pattern for gating any future paid feature.

### Actual Result
Not yet measured — no production tenant/usage data available in this session.

## Outcome

Package/entitlement gating shipped across two releases (0.85.0, 0.86.0) and is now live on
KB routes, GIS/Maps routes, a new Organization Settings subscription panel, and is being used
by two new feature rollouts (`kms` semantic-search toggle, `cc` chat placeholder) as real
consumers of the gate rather than just the initial 43-file foundational commit.

## Impact

- **Technical**: introduced a reusable, tested (139+62 lines of unit tests) entitlement
  resolution + gating layer usable across architecturally different modules.
- **Product**: Not yet measured — no confirmed tier pricing or conversion data available.
- Impact: Not yet measured beyond the technical foundation.

## Evidence

- Commit `8acc496` — feat(core): add tenant entitlements and subscription-based feature gating (43 files, +1881/-22)
- Commit `3c27df1` — chore(release): publish subscription entitlement gating as 0.85.0
- Commit `e84d99d` — feat(core): group Place and Device menus under Map Management
- Commit `545253f` — feat(kms): add semantic search mode toggle with entitlement gating
- Commit `caf8bc4` — feat(cc): add live chat placeholder pages behind entitlement gate
- Commit `6b62dbf` — chore: document anti-regression rule for entitlement gates
- Commit `9fe8d1d` — chore(release): publish entitlement placeholders, map menu, and case overview map as 0.86.0
- Docs: `docs/CC-Super-App-Product-Pricing-Model.md` (untracked, context only, not confirmed linked)

## Career Signals

- Architecture — designed a single cross-module gating primitive rather than duplicating per module
- Ownership — carried the feature from foundational commit through two release rollouts as real consumers adopted it
- Quality — added unit + fixture tests for the resolution logic at introduction time, not after the fact

## Confidence

- Technical implementation: Explicit
- Business/pricing rationale: Unknown
- Task title/grouping: Strongly Inferred (no ticket located)

## Impact Level

L4 — System Improvement (new reusable platform capability spanning 3 modules; business impact not yet measurable)

## Correction — 2026-11-18 (post-delivery audit)

Two statements above were true when written and are no longer true; recorded rather than edited,
per the rule that when a document contradicts the code the code wins and the contradiction gets an
explicit entry.

1. **"added a KB semantic-search toggle gated behind `entitlement.kb.semantic_search`"** — that
   toggle was removed in commit `8cf3d4e` (`chore(kms): remove unused semantic search toggle`)
   because the backend endpoint does not exist. As of today `entitlement.kb.semantic_search` has
   **no UI consumer**; the catalogue entry is retained for the pricing model only.

2. **"live on ... GIS/Maps routes"** — over-stated. `entitlement.gis` was enforced only inside
   `AddressMap` (the map SDK switch) and in the org Map Settings form. Every GIS capability that
   renders without a map stayed open, confirmed by a user report and then by an audit:
   - the assignment picker's **ETA/TTL column** rendered for an unentitled tenant, and its
     Calculate button called the paid routing provider (`routeService`);
   - the **dispatch dashboard heatmap** was ungated (and fetched a 500-case sample);
   - the **case-summary-by-area choropleth** was ungated and fetched district boundary geometry
     from object storage;
   - the top-level **`/cms/dashboard/case-summary-by-area` route** had no `requiredFeature`.
   Also, `staff.etaTtl.applyToAssignmentPicker` and the three `assignment.*` map settings were
   editable in the admin form and read by nobody.

   Fixed in the same session: capability gates at every GIS provider switch, a declarative column
   list in the picker (`officerColumns.ts`), an `enabled` guard on `useOfficerRouteSolves`, the
   route gate, widget-level `feature` declarations (`isWidgetAvailable`), `feature` support in the
   cms sidebar and the topbar "More" menu (both previously unable to express it), the four dead
   org settings wired up, and `FEATURE_SURFACES` + a coverage test so a future catalogue entry
   cannot ship without naming its gate. See the `## Entitlements (paid capabilities)` section of
   `CLAUDE.md`.

## Update — 2026-11-27 — Entitlements come from the tenant's own provisioning document (release 0.109.0)

### Context

This is the same engineering objective as the original record — decide what a signed-in tenant may
use — with the source of truth replaced. The 2026-09-25 record named its own limitation under
Technical Decision → Trade-offs: *"Mock entitlement fixtures (`src/core/mocks/entitlements/*.json`)
stand in for a real backend entitlement service."* On 2026-11-27 the answer moved to the tenant's
own config property `org.entitlement.properties` (decision **D1**: a row separate from
`org.config.properties`), owned and written by a separate **Provisioning** system; this application
reads it and never writes it (**D9**). The commit names Provisioning as the document's owner; how
Provisioning actually writes (route, credentials, audit trail) is recorded as still unknown in the
plan's **D6** and §11 — Explicit as a gap, not as a working integration.

This update supersedes that Trade-off entry without editing it: fixtures are now mock-mode only
(`VITE_MOCK_API`), and the wire document is the decision source.

### Problem

Four properties had to hold before swapping the source, and none of them held against fixtures:

1. **No cross-tenant bleed.** A fixture keyed by the organization string carried at login is
   demonstration data; two tenants with a similar login string could receive one another's answer.
   The document is per tenant, so the tenancy comes from the record, not from a name.
2. **A failed read must not read as a licence.** Once the read can fail (401/403/500, transport
   failure, 15 s timeout), every path that treated "unknown" as "allowed" is a free grant during an
   outage. The existing `isLocked()` helper is fail-OPEN while unresolved.
3. **"Nothing provisioned yet" ≠ "we could not read it."** Both arrive with no data, but the first
   is a business state (decision **D4**: baseline Essential) and the second must deny. The only
   in-band way to tell them apart is the BFF envelope's wording: a missing key comes back as
   `status: "-1"` (turned into a real rejection by `hybridBaseQuery`), while 401/403/500 resolve
   inconclusively.
4. **Usage numbers are not stored anywhere** (decision **D3**), so any figure the UI shows must
   either be read or be visibly absent — not defaulted to zero.

### My Contribution

I owned the rework end to end — decoder, response classification, slice, hooks, gates, provenance
UI, contract artifacts and validator.

- **Decoder** — `src/core/config/entitlements/entitlementDocument.ts` (383 lines) + 312-line test:
  version gate, feature keys checked against the enforced catalogue, unknown keys dropped and
  *reported* rather than failing the whole document, `features[]` treated as the only granting field.
- **Response classification** — `entitlementResponse.ts` (147 lines) + 151-line test: one read →
  four states (`ready`, `not_provisioned`, `invalid`, `error`), the "nothing stored" wording matched
  in exactly one place, 15 s timeout so a stalled request cannot leave every gated route blank.
- **State** — `src/core/store/slices/entitlementSlice.ts` (209 changed lines, 180-line test),
  `useEntitlements.ts` (64 changed lines, 195-line test), `useEntitlementsBootstrap.ts` (71 changed
  lines): nullable
  `plan` / limits / `seats.used`, and `loadedForOrg` stamped when a load **starts** so the bootstrap
  effect cannot fire a second request for the same tenant.
- **Fail-closed gates** — `EntitlementGate.tsx`, `ProtectedRoute.tsx`, `types/entitlement.ts` moved
  from `isLocked` to `hasFeature`. Menus deliberately keep `isLocked`.
- **Mock isolation** — `mocks/entitlements/index.ts` reduced to a `VITE_MOCK_API`-only fixture with
  its own guard; `provisioningContract.test.ts` (172 lines) pins the validator's tables against the
  frontend catalogues so the two sides cannot diverge silently.
- **Provenance UI** (`f9a8274`) — new `EntitlementProvenanceBanner.tsx` (174 lines) + 160-line test,
  `SeatUsageCard.tsx`, `SubscriptionEntitlementsSection.tsx`, labels in all three catalogs: names the
  source (platform / sample data / none provisioned), states that paid features are locked and why in
  the two denying states, offers the only refresh (D7: once per session, no polling), and renders the
  purchased cap with "—" instead of a fabricated 0% when usage is unknown.
- **Contract artifacts** (`6df959d`) — `docs/ENTITLEMENT-Provisioning-Contract-Plan.md` (485 lines,
  decisions D1–D9 + response→state table), `docs/contracts/entitlement.v1.schema.json` (87 lines),
  `scripts/validate-entitlement-doc.mjs` (399 lines), and the rewritten `## Entitlements` section of
  `CLAUDE.md` (+10/−1).
- **Supporting documentation** — `src/core/mocks/organizationSettings.sh` (100 lines, `e64e4e9`)
  recording the config-property read/write request shapes the entitlement read sits on. Causal link
  to the D6 write-channel gap is Strongly Inferred from content and timing, not stated in the commit.
- **Process** — `d1296c2` added the rule the new slice tests produced to
  `.agents/skills/anti-regression/SKILL.md`: `createAsyncThunk(...).rejected(error, arg)` does not set
  `meta.arg`, so a rejected-branch assertion that reads `meta.arg` must build the action by hand
  instead of reshaping the reducer. The lesson names the work itself ("ENTITLEMENT PR-A").

### Technical Decision

#### Context

The gating layer had to keep working across `core`/`cms` while its truth source changed from a
compile-time fixture to a server document another team owns, with no write path in this app.

#### Options Considered

- **Derive grants from `plan` / `skus` on the wire** — rejected (**D2**). It would hand a tenant a
  capability it did not buy, and a frontend cannot infer entitlement from a tier name.
- **Reuse `org.config.properties`** — rejected (**D1**). `Set` replaces the whole property, so
  org-settings saves and provisioning writes would read-merge-write over each other (lost update);
  a separate `propKey` also separates cache tags and write permissions.
- **Keep `isLocked()` on the gates** — rejected. Its fail-open default was harmless against
  fixtures and is a free-grant during an outage once the read is real.
- **Store `seats.used` in the document** — rejected (**D3**). A stored usage count is stale the
  moment it is written.
- **Fall back to fixtures when the read fails** — rejected. It converts an outage into a grant.

#### Decision

Keep the existing core-owned gate as the single enforcement primitive, and replace only what feeds
it: a thin decoder over the tenant's own document, one classification of the read into four states,
fail-closed gates, and a provenance surface that says which state produced the answer.

#### Rationale

It preserves the cross-module gating pattern already established (2026-09-25), keeps exactly one
place responsible for telling "not provisioned" from "unreadable", and makes every denial
explainable on screen instead of silent.

#### Trade-offs

The app cannot provision anything itself: until Provisioning writes the row, a tenant sees the
Essential baseline (**D4**) and the banner says so. `expiresAt` is displayed but not enforced
(**D5**). A change made by Provisioning appears only after a refresh or the next login (**D7**).

#### Expected Impact

The enforced entitlement set matches what each tenant actually bought, and an outage, an invalid
document or an expired session lands users on a locked surface rather than an entitled one.

#### Actual Result

Not measured. No live tenant was checked in this session and no provisioning row was confirmed to
exist for any tenant; whether the provisioning path is wired at all is Unknown (D6/§11).

### Outcome

Released as **0.109.0** (2026-11-27, `src/changelog.json`, `package.json`, commit `c7d720f`) with
user-facing notes for both halves of the change. The entitlement chain is now: tenant's config
property → decoder → four-state classification → `hasFeature` gates → provenance banner. An
organization with no document works on the Essential baseline; a failed or invalid read locks paid
features and says why; the Subscription & Entitlements page no longer displays a package or a 0% seat
bar as if both were known.

Verification (this session, 2026-11-27 17:46 local): `pnpm test` → **110 files / 1181 tests passed**
(exit 0), including `entitlementDocument.test.ts`, `entitlementResponse.test.ts`,
`provisioningContract.test.ts`, `entitlementSlice.test.ts`, `useEntitlements.test.tsx`,
`EntitlementGate.test.tsx`, `EntitlementProvenanceBanner.test.tsx`. That run covers the committed
state *plus* the uncommitted working-tree changes noted below, so it is not specific to `aea4ece`.
This repo has no CI, so nothing else verifies it automatically.

### Impact

- **Technical**: the entitlement layer's trust boundary moved from compile-time demonstration data
  to a versioned, schema-checked document the tenant owns, with a validator and a contract test
  holding the Provisioning side and the frontend side together.
- **Reliability / security posture**: the fail-open path (`isLocked` on gates) is gone; an outage, an
  expired session, a timeout or a malformed document now deny instead of grant.
- **Product / operational**: a locked feature is now explainable in-product —
  "not provisioned yet", "document invalid", "read failed" — with one refresh action, instead of an
  administrator guessing (Strongly Inferred as the operational benefit; no support-ticket data).
- **Business**: Impact: Not yet measured — no tenant revenue, conversion or enforcement-incident data
  is available, and the Provisioning write path is unconfirmed.

### Evidence

- Commit `aea4ece` — feat(core): read tenant entitlements from the provisioning document
  (17 files, +1930/−80)
- Commit `f9a8274` — feat(cms): show where the subscription came from (7 files, +405/−23)
- Commit `6df959d` — docs: add the entitlement provisioning contract (4 files, +980/−1)
- Commit `e64e4e9` — docs(core): document the config property read and write queries
  (`src/core/mocks/organizationSettings.sh`, +100)
- Commit `d1296c2` — docs: record the createAsyncThunk rejected-meta lesson
  (`.agents/skills/anti-regression/SKILL.md`, +15)
- Commit `c7d720f` — docs: update weekly development records (changelog 0.109.0 + version bump +
  `docs/work-log/2026-W48.md`, `docs/commit-log/2026-W48.md`)
- Release: **0.109.0**, 2026-11-27, MINOR, author Wisarud Techa (`src/changelog.json`)
- Docs: `docs/ENTITLEMENT-Provisioning-Contract-Plan.md`, `docs/contracts/entitlement.v1.schema.json`,
  `scripts/validate-entitlement-doc.mjs`
- Raw logs: `docs/work-log/2026-W48.md` (Friday), `docs/commit-log/2026-W48.md` (Friday)
- No PR: `gh pr list --state all` returns nothing for this repository (commits go straight to the
  branch), so there is no PR reference to cite.

### Not claimed as this day's work

Present in the working tree during this window, uncommitted, and **not** attributed above:

- The per-section gating of Organization Settings (`settingsSectionAccess.ts` and its test,
  `OrganizationSettingsManagement.tsx`, `AssignmentRulesSection.tsx`, `featureSurfaces.ts`'s
  `entitlement.cad` entry, and the matching `CLAUDE.md` bullet). It is entitlement work in the same
  family and its files carry today's modification time, but the day's own commit and commit-log
  entries do not list it, so its date is Unresolved rather than Explicit.
- The officer-workload wire shape (`unitWorkloadAdapter.ts`, `OfficerAssignedCasesCell.tsx`,
  `types/unitWorkload.ts`, `types/dispatch.ts`, `unitApi.ts`) and `src/cms/pages/Case/caseAssignment.tsx`
  — recorded by the day's commit log as earlier days' changes left uncommitted on purpose.

### Career Signals

- **Architecture** — replaced the source of truth for an existing cross-module capability without
  changing its consumers, by keeping the gate as the single primitive and swapping only the feed.
- **Problem Solving** — treated "unreadable" and "not provisioned" as different engineering facts and
  found the one signal that separates them (envelope wording), instead of collapsing them.
- **Technical Expertise** — reasoned about fail-open versus fail-closed defaults on a paywall, and
  about staleness of stored usage counters, rather than accepting the demo-shaped model.
- **Product Thinking** — designed the surface that explains a denial, and refused to render a
  fabricated 0% seat usage.
- **Delivery** — shipped contract, schema, validator, implementation, tests, translations and
  changelog together and released as 0.109.0.
- **Quality / Process** — converted a test-authoring mistake into an anti-regression rule at the time
  it was found.

No evidence in this window for Leadership, Mentoring or Collaboration: all seven commits are
single-author and cross-team review of the contract is not recorded (see Missing Evidence).

### Confidence

- Technical change (source, states, fail-closed gates, UI): Explicit (commits + diffs)
- Release 0.109.0 and its user-facing notes: Explicit
- Provisioning write path existing/working: Unknown (D6, §11)
- Operational benefit (administrators diagnosing locks without support): Strongly Inferred
- Tenant/business impact: Unknown

### Impact Level

L4 — System Improvement (changes the trust boundary of a paid capability consumed by `cms`, `kms`
and `cc`; no measured business outcome). Evidence quality score: 3 — problem solved and released,
not 4, because no live tenant or provisioning write was verified in this window. L5 would need
evidence that the Provisioning team or another engineer operates against this contract.

