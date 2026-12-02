import type { TenantEntitlements } from "@/core/types/entitlement";
import bmaFixture from "./bma.json";
import lotussFixture from "./lotuss.json";
import sihFixture from "./sih.json";
import skyAiFixture from "./sky-ai.json";
import skyictFixture from "./skyict.json";
import skyccFixture from "./skycc.json";
import defaultFixture from "./default.json";

/**
 * MOCK MODE ONLY (`VITE_MOCK_API="true"`).
 *
 * Production entitlements are NOT read from these files: they come from the tenant's
 * config property `org.entitlement.properties`, written by the separate Provisioning
 * system and decoded by `src/core/config/entitlements/entitlementDocument.ts`.
 * `entitlementSlice` calls `resolveFixture` only inside its mock-mode branch.
 *
 * Per-tenant fixtures, keyed by the login-time organization string
 * (`user.organization` — e.g. "BMA", "SKY-AI"), each in the `TenantEntitlements`
 * shape the app enforces. Keep them as demo data; do not treat a fixture as a
 * statement about what a real tenant owns.
 *
 * `isTenantEntitlements` below guards THESE files. The wire document has its own,
 * stricter guard (`isEntitlementDocument` + `decodeEntitlementDocument`), which does
 * not require `orgId` and tolerates a partial document.
 *
 * TENANT CODE vs DISPLAY NAME
 * The registry key is the string typed into the login form and the one the BFF knows,
 * so it has to survive config-property keys, URL paths, case-insensitive comparison and
 * Jasper usernames (`<tenant>_<username>`, see `cms/components/report`). A brand whose
 * display name carries punctuation therefore gets a plain A-Z code:
 *
 *   display name "Lotus's"  ->  tenant code `LOTUSS`  (fixture `lotuss.json`)
 *
 * Keeping the brand spelling would put an apostrophe into every one of those keys, and
 * `'` / `’` are not interchangeable when a human retypes them. `normalizeOrgKey` below
 * still accepts either spelling from the login field, so a demo operator who types the
 * brand name lands on the same tenant instead of the Essential fallback.
 */
export const ENTITLEMENT_FIXTURES: Record<string, TenantEntitlements> = {
  BMA: bmaFixture as TenantEntitlements,
  LOTUSS: lotussFixture as TenantEntitlements,
  SIH: sihFixture as TenantEntitlements,
  "SKY-AI": skyAiFixture as TenantEntitlements,
  SKYICT: skyictFixture as TenantEntitlements,
  SKYCC: skyccFixture as TenantEntitlements,
};

const FALLBACK = defaultFixture as TenantEntitlements;

/**
 * Display names for the login tenant selector's autocomplete.
 *
 * NOT a licence list: typing one of these into the Organization field only decides
 * which backend tenant you authenticate against. What that tenant bought is read from
 * its `org.entitlement.properties` row.
 */
export const FIXTURE_TENANT_NAMES: string[] = Object.keys(ENTITLEMENT_FIXTURES);

/**
 * Runtime shape guard — mirrors the isAreaCountryTree precedent. A resolved
 * response can carry a truthy-but-empty payload, so validate the *shape*,
 * never truthiness.
 */
export function isTenantEntitlements(
  value: unknown,
): value is TenantEntitlements {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<TenantEntitlements>;
  return (
    typeof candidate.orgId === "string" &&
    typeof candidate.plan === "string" &&
    Array.isArray(candidate.skus) &&
    Array.isArray(candidate.features) &&
    !!candidate.limits &&
    typeof candidate.limits.maxAgents === "number" &&
    !!candidate.seats &&
    typeof candidate.seats.used === "number" &&
    typeof candidate.seats.max === "number"
  );
}

/**
 * Shape of an organization key for lookup purposes: trimmed, upper-cased, and
 * apostrophe-free. Only apostrophes are dropped — the aim is to survive the
 * typographic variants a real keyboard produces (`'`, `’`, `‘`, `ʼ`, `` ` ``), not to
 * fuse tenants together. Everything else (`-`, `_`, spaces between words) still
 * distinguishes keys, so `SKY-AI` and `SKYICT` stay two tenants.
 *
 * Applied to the query and to the registry keys through this one function, so the two
 * sides can never drift apart.
 */
const APOSTROPHE_PATTERN = /['\u2018\u2019\u201B\u02BC\u0060]/g;

export function normalizeOrgKey(orgKey: string | undefined | null): string {
  return (orgKey ?? "").trim().toUpperCase().replace(APOSTROPHE_PATTERN, "");
}

/**
 * Look up the fixture for an organization name; falls back to the Essential
 * default for unknown orgs so a new tenant always gets a working baseline.
 * Matching is trim + case-insensitive + apostrophe-insensitive (see
 * `normalizeOrgKey`): the org string comes from a server payload, or from a field
 * a person typed, so neither casing, whitespace nor the apostrophe style is ours
 * to rely on.
 */
export function resolveFixture(orgKey: string | undefined | null): TenantEntitlements {
  const normalized = normalizeOrgKey(orgKey);
  if (normalized) {
    const fixture = ENTITLEMENT_FIXTURES_LOOKUP[normalized];
    if (fixture && isTenantEntitlements(fixture)) {
      return { ...structuredClone(fixture), orgId: orgKey as string };
    }
  }
  return { ...structuredClone(FALLBACK), orgId: orgKey ?? FALLBACK.orgId };
}

const ENTITLEMENT_FIXTURES_LOOKUP: Record<string, TenantEntitlements> =
  Object.fromEntries(
    Object.entries(ENTITLEMENT_FIXTURES).map(([key, fixture]) => [
      normalizeOrgKey(key),
      fixture,
    ]),
  );
