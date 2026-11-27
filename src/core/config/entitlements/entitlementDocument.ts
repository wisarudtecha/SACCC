// src/core/config/entitlements/entitlementDocument.ts
/**
 * The tenant-entitlement DOCUMENT — the wire contract of the config property
 * `org.entitlement.properties`.
 *
 * Provisioning (a separate system) writes ONE JSON document per tenant; this
 * module is the only place that turns it into the `TenantEntitlements` model the
 * app enforces. See docs/ENTITLEMENT-Provisioning-Contract-Plan.md and
 * docs/contracts/entitlement.v1.schema.json.
 *
 * Four rules carry the weight here:
 *
 * 1. `features[]` IS THE ENFORCEMENT. It is the only field that decides whether a
 *    paid capability is available (D2). `plan` and `skus` are display state and are
 *    never expanded into features at runtime — a frontend that derived grants from
 *    the package tier would silently grant (or withhold) a capability the tenant
 *    did not actually buy.
 * 2. AN UNREADABLE DOCUMENT DENIES, IT DOES NOT GUESS. A document whose version we
 *    do not support, or whose `features` is not an array, decodes to `invalid`; the
 *    caller denies. Only a MISSING row is allowed to fall back to the baseline
 *    (D4) — "we were told nothing" and "we were told something we cannot read" are
 *    different facts, and conflating them hides a broken provisioning pipeline
 *    behind plausible defaults.
 * 3. EVERYTHING ELSE IS TOLERATED. Missing/typed-wrong `plan`, `skus`, `limits` and
 *    dates only produce `issues`; they degrade a label, never a capability. The
 *    backend does not validate `propVal` (by contract), so a strict decoder would
 *    turn one typo into a tenant-wide outage.
 * 4. `orgId` IS NEVER READ FROM THE DOCUMENT. Tenant identity comes from the session
 *    (and, for defense in depth, from the config-properties ROW). This mirrors the
 *    `isOrgMapSettings` lesson: requiring `orgId` inside the stored payload made
 *    every real payload fail its guard.
 */
import type {
  EntitlementFeature,
  EntitlementLimits,
  PackageTier,
  SkuCode,
  TenantEntitlements,
} from "@/core/types/entitlement";
import { FEATURE_CATALOG } from "./featureCatalog";
import { SKU_CATALOG } from "./skuCatalog";

/** The one config-properties key a tenant's entitlement document lives under. */
export const ENTITLEMENT_PROP_KEY = "org.entitlement.properties";

/** Document version this client understands. Anything else is `invalid`. */
export const ENTITLEMENT_DOCUMENT_VERSION = 1;

/**
 * Known keys come from the catalogues, not from a second hardcoded list: adding a
 * feature to `FEATURE_CATALOG` must not require remembering to teach this decoder
 * about it as well.
 */
const KNOWN_FEATURES: ReadonlySet<string> = new Set(Object.keys(FEATURE_CATALOG));
const KNOWN_SKUS: ReadonlySet<string> = new Set(Object.keys(SKU_CATALOG));
const KNOWN_PLANS: readonly PackageTier[] = ["essential", "professional", "enterprise"];

/**
 * Minimum accepted value per limit. `maxAgents` cannot be 0 — a tenant with zero
 * agents is not a configuration, it is a mistake. The rest legitimately can be 0.
 */
const LIMIT_MINIMUMS: Record<keyof EntitlementLimits, number> = {
  maxAgents: 1,
  maxStorageGB: 0,
  maxCasesPerMonth: 0,
  maxAPICallsPerDay: 0,
};

/** The stored document, as loosely typed as the wire is. */
export interface EntitlementDocument {
  schemaVersion: number;
  plan?: unknown;
  skus?: unknown;
  features: unknown;
  limits?: unknown;
  renewedAt?: unknown;
  expiresAt?: unknown;
  providerConfig?: unknown;
}

/** What `GetConfigPropertyByKey` may answer with, normalized. */
export interface EntitlementPayload {
  /** The value to decode: `row.propVal`, or the document itself when sent bare. */
  propVal: unknown;
  /**
   * `orgId` from the config-properties ROW only. A document-shaped answer carries no
   * row, so this stays null and an `orgId` sitting inside the document is ignored
   * on purpose (rule 4 above).
   */
  rowOrgId: string | null;
  /** True when the BFF answered with a row rather than with the stored document. */
  fromRow: boolean;
  /** The row's `updatedAt` — provenance for the admin UI. Null for a bare document. */
  rowUpdatedAt: string | null;
}

export type EntitlementDocumentStatus = "ready" | "invalid";

export interface DecodedEntitlementDocument {
  status: EntitlementDocumentStatus;
  /** The enforced model. `null` only for `invalid` — never a half-decoded guess. */
  data: TenantEntitlements | null;
  /** Human-readable reasons, technical English; surfaced by the admin UI later. */
  issues: string[];
  /** The version we found, when it was a number. For display/diagnostics only. */
  documentVersion: number | null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Normalize a `propVal` into a plain object.
 *
 * `ConfigPropVal.MarshalJSON` returns the decoded JSON only when the stored text
 * starts with `{` or `[`; anything else is returned as a JSON *string*. A row
 * written by another client can therefore legitimately arrive as text, so parsing
 * has to be attemptable rather than assumed. Never throws.
 */
export function readDocumentObject(propVal: unknown): Record<string, unknown> | null {
  if (isPlainObject(propVal)) {
    return propVal;
  }
  if (typeof propVal === "string") {
    try {
      const parsed: unknown = JSON.parse(propVal);
      return isPlainObject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Unwrap whatever `GetConfigPropertyByKey` returned.
 *
 * Both shapes are real (see the same accommodation in `useOrgConfigProperties`):
 * the BFF may answer with the row (`{ propKey, propVal, orgId, ... }`) or with the
 * stored document itself. Handling only one of them turns the other into "nothing
 * stored", which for entitlements is the difference between the baseline and the
 * tenant's actual package.
 */
export function readEntitlementPropVal(payload: unknown): EntitlementPayload | null {
  const record = isPlainObject(payload) ? payload : readDocumentObject(payload);
  if (!record) {
    return null;
  }
  const fromRow = "propVal" in record;
  const rowOrgId =
    fromRow && typeof record.orgId === "string" && record.orgId.trim() !== ""
      ? record.orgId
      : null;
  const rowUpdatedAt =
    fromRow && typeof record.updatedAt === "string" && record.updatedAt.trim() !== ""
      ? record.updatedAt
      : null;
  return {
    propVal: fromRow ? record.propVal : record,
    rowOrgId,
    fromRow,
    rowUpdatedAt,
  };
}

/**
 * Structural guard for a version-1 document. Deliberately narrow: it checks ONLY
 * the enforcement-critical shape. Everything else is normalized by the decoder, so
 * a wrong `limits.maxAgents` cannot fail the guard and deny a tenant.
 */
export function isEntitlementDocument(value: unknown): value is EntitlementDocument {
  if (!isPlainObject(value) || Array.isArray(value)) {
    return false;
  }
  return (
    value.schemaVersion === ENTITLEMENT_DOCUMENT_VERSION && Array.isArray(value.features)
  );
}

/** One enforcement feature list, deduped, with unknown keys dropped and reported. */
function readFeatures(raw: unknown, issues: string[]): EntitlementFeature[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const features: EntitlementFeature[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") {
      // A non-string entry means the payload is not what it claims to be. Guessing
      // around it would leave us enforcing a list the provisioner did not write.
      return null;
    }
    if (!KNOWN_FEATURES.has(entry)) {
      // Forward compatible: a key this release does not know about is ignored, not
      // fatal. The tenant simply does not get a capability shipped after this build.
      issues.push(`ignored unknown feature key: ${entry}`);
      continue;
    }
    const feature = entry as EntitlementFeature;
    if (!features.includes(feature)) {
      features.push(feature);
    }
  }
  return features;
}

function readPlan(raw: unknown, issues: string[]): PackageTier | null {
  if (typeof raw === "string" && KNOWN_PLANS.includes(raw as PackageTier)) {
    return raw as PackageTier;
  }
  if (raw !== undefined && raw !== null) {
    issues.push(`unknown plan: ${String(raw)}`);
  }
  return null;
}

function readSkus(raw: unknown, issues: string[]): SkuCode[] {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) {
      issues.push("skus is not an array");
    }
    return [];
  }
  const skus: SkuCode[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") {
      issues.push("ignored non-string entry in skus");
      continue;
    }
    if (!KNOWN_SKUS.has(entry)) {
      issues.push(`ignored unknown sku: ${entry}`);
      continue;
    }
    const sku = entry as SkuCode;
    if (!skus.includes(sku)) {
      skus.push(sku);
    }
  }
  return skus;
}

/**
 * Limits are display-only: a malformed value becomes `null` (rendered as "—") and
 * never an invalid document. `null` is honest where `0` would read as "no agents".
 */
function readLimits(raw: unknown, issues: string[]): EntitlementLimits {
  const source = isPlainObject(raw) ? raw : {};
  if (!isPlainObject(raw)) {
    issues.push("limits is missing or not an object");
  }
  const limits = {} as EntitlementLimits;
  for (const key of Object.keys(LIMIT_MINIMUMS) as (keyof EntitlementLimits)[]) {
    const minimum = LIMIT_MINIMUMS[key];
    const value = source[key];
    const valid =
      typeof value === "number" &&
      Number.isInteger(value) &&
      Number.isFinite(value) &&
      value >= minimum;
    limits[key] = valid ? (value as number) : null;
    if (!valid && value !== undefined) {
      issues.push(`limits.${key} is not an integer >= ${minimum}`);
    }
  }
  return limits;
}

/** Dates are display-only (D5): an unparseable one is dropped, not enforced. */
function readIsoDate(raw: unknown, issues: string[], field: string): string | undefined {
  if (typeof raw !== "string" || raw.trim() === "") {
    return undefined;
  }
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    issues.push(`${field} is not a parseable date`);
    return undefined;
  }
  return raw;
}

/**
 * Decode a stored document into the enforced model. Never throws.
 *
 * `orgId` is the SESSION's tenant id; it is stamped onto the result and is never
 * taken from the payload.
 */
export function decodeEntitlementDocument(
  propVal: unknown,
  orgId: string,
): DecodedEntitlementDocument {
  const issues: string[] = [];
  const document = readDocumentObject(propVal);

  if (!document) {
    return {
      status: "invalid",
      data: null,
      issues: ["propVal is not a JSON object"],
      documentVersion: null,
    };
  }

  const rawVersion = document.schemaVersion;
  const documentVersion = typeof rawVersion === "number" ? rawVersion : null;
  if (documentVersion !== ENTITLEMENT_DOCUMENT_VERSION) {
    // Fail closed: a version we do not understand may mean grants we would silently
    // drop, so the safe answer is "cannot read this tenant's entitlements".
    return {
      status: "invalid",
      data: null,
      issues: [
        `schemaVersion ${documentVersion ?? "(missing)"} is not supported ` +
          `(this client supports ${ENTITLEMENT_DOCUMENT_VERSION})`,
      ],
      documentVersion,
    };
  }

  const features = readFeatures(document.features, issues);
  if (!features) {
    return {
      status: "invalid",
      data: null,
      issues: [...issues, "features must be an array of known feature keys"],
      documentVersion,
    };
  }

  const limits = readLimits(document.limits, issues);
  const data: TenantEntitlements = {
    orgId,
    plan: readPlan(document.plan, issues),
    skus: readSkus(document.skus, issues),
    features,
    limits,
    // `seats.used` is deliberately NOT stored (D3): a stored usage number is stale
    // the moment it is written. The cap comes from `limits.maxAgents`.
    seats: { used: null, max: limits.maxAgents },
    renewedAt: readIsoDate(document.renewedAt, issues, "renewedAt"),
    expiresAt: readIsoDate(document.expiresAt, issues, "expiresAt"),
    providerConfig: isPlainObject(document.providerConfig)
      ? document.providerConfig
      : undefined,
    documentVersion,
  };

  return { status: "ready", data, issues, documentVersion };
}

/**
 * The essential baseline a tenant gets while nothing is provisioned (D4).
 *
 * Deliberately an explicit list rather than `resolveFeatures("essential")`: deriving
 * it from the catalogue would silently hand every unprovisioned tenant any feature
 * added to an Essential SKU in a later release. Baselines should move only on
 * purpose.
 */
export const BASELINE_LIMITS: EntitlementLimits = {
  maxAgents: 20,
  maxStorageGB: 10,
  maxCasesPerMonth: 5000,
  maxAPICallsPerDay: 10000,
};

export const BASELINE_FEATURES: readonly EntitlementFeature[] = [
  "entitlement.core",
  "entitlement.agent.desktop",
  "entitlement.kb",
];

export const BASELINE_SKUS: readonly SkuCode[] = ["CC-CORE", "CC-AGENT", "CC-KB"];

/** A fresh essential record for `orgId` — never a shared reference. */
export function buildBaselineEntitlements(orgId: string): TenantEntitlements {
  return {
    orgId,
    plan: "essential",
    skus: [...BASELINE_SKUS],
    features: [...BASELINE_FEATURES],
    limits: { ...BASELINE_LIMITS },
    seats: { used: null, max: BASELINE_LIMITS.maxAgents },
  };
}
