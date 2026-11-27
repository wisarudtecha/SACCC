// Entitlement / SKU licensing types.
//
// Mirrors the commercial model in docs/CC-Super-App-Product-Pricing-Model.md:
// 9 SKUs bundled into Essential / Professional / Enterprise packages.
//
// `TenantEntitlements` is the ENFORCED model the app reads through
// `useEntitlements`. It is produced by decoding the tenant's config property
// `org.entitlement.properties` (see
// `src/core/config/entitlements/entitlementDocument.ts` and
// `docs/ENTITLEMENT-Provisioning-Contract-Plan.md`). The stored wire document is
// NOT this type: the document carries only what Provisioning writes, while this
// model also carries derived/volatile values (`seats`) and the session `orgId`.

/** SKU codes from the pricing doc's "Recommended Final Product Catalog". */
export type SkuCode =
  | "CC-CORE"
  | "CC-AGENT"
  | "CC-KB"
  | "CC-CHAT"
  | "CC-BOT"
  | "CC-GIS"
  | "CC-CAD"
  | "CC-CHANNEL"
  | "CC-SERVICE";

export type PackageTier = "essential" | "professional" | "enterprise";

/**
 * Feature keys in a dedicated `entitlement.*` namespace, deliberately
 * decoupled from RBAC permission keys (`module.action`). Entitlement answers
 * "did this tenant buy X"; RBAC answers "may this user do X".
 */
export type EntitlementFeature =
  | "entitlement.core"
  | "entitlement.agent.desktop"
  | "entitlement.kb"
  | "entitlement.kb.semantic_search"
  | "entitlement.chat"
  | "entitlement.bot"
  | "entitlement.gis"
  | "entitlement.cad"
  | "entitlement.channel.social"
  | "entitlement.audit"
  | "entitlement.rbac.advanced";

/**
 * Purchased ceilings. Every value is nullable because limits are DISPLAY-ONLY
 * (see the contract §4.2.1): a missing or malformed limit renders "—" and must
 * never fail the document or lock a capability. `null` is honest where `0` would
 * read as "this tenant may have no agents".
 */
export interface EntitlementLimits {
  maxAgents: number | null;
  maxStorageGB: number | null;
  maxCasesPerMonth: number | null;
  maxAPICallsPerDay: number | null;
}

/** Where the current entitlement set came from, for provenance in the UI. */
export type EntitlementSource = "api" | "fixture" | "fallback";

export interface TenantEntitlements {
  /** Session tenant id. Stamped by the client; never read from the stored document. */
  orgId: string;
  /**
   * Commercial tier, for display only. `null` when the document carries a tier this
   * release does not know — the subscription UI then shows "unknown plan" instead of
   * guessing. It never affects enforcement.
   */
  plan: PackageTier | null;
  /** Purchased SKUs, display only. Unknown codes are dropped by the decoder. */
  skus: SkuCode[];
  /** THE enforcement list: the only field that decides whether a capability runs. */
  features: EntitlementFeature[];
  limits: EntitlementLimits;
  /**
   * `used` is not stored anywhere yet (no seat-counting API): it stays null until
   * one exists. `max` is `limits.maxAgents` — one fact, one field.
   */
  seats: {
    used: number | null;
    max: number | null;
  };
  /** Reserved for per-tenant provider config set by the platform console. */
  providerConfig?: Record<string, unknown>;
  /** Document version the values came from (diagnostics only). */
  documentVersion?: number;
  renewedAt?: string;
  expiresAt?: string;
}
