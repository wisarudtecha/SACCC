import type { TenantEntitlements } from "@/core/types/entitlement";
import bmaFixture from "./bma.json";
import lotusFixture from "./lotus.json";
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
 * TENANT CODE
 * The registry key is the string typed into the login form and the one the BFF knows,
 * so it stays plain A-Z: it ends up in config-property keys, URL paths, case-insensitive
 * comparison and Jasper usernames (`<tenant>_<username>`, see `cms/components/report`).
 *
 *   display name "Lotus"  ->  tenant code `LOTUS`  (fixture `lotus.json`)
 *
 * Punctuation or spacing in the key would make the same tenant reachable under spellings
 * that are not interchangeable when a person retypes them.
 */
export const ENTITLEMENT_FIXTURES: Record<string, TenantEntitlements> = {
  BMA: bmaFixture as TenantEntitlements,
  LOTUS: lotusFixture as TenantEntitlements,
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
 * Look up the fixture for an organization name; falls back to the Essential
 * default for unknown orgs so a new tenant always gets a working baseline.
 * Matching is trim + case-insensitive: the org string comes from a server payload
 * or from a field a person typed, so neither casing nor surrounding whitespace is
 * ours to rely on. Registry keys are punctuation-free by design (see "TENANT CODE"
 * above), which is what keeps this simple comparison sufficient.
 */
export function resolveFixture(orgKey: string | undefined | null): TenantEntitlements {
  const normalized = orgKey?.trim().toUpperCase();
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
      key.toUpperCase(),
      fixture,
    ]),
  );
