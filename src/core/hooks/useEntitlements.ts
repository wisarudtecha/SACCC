// src/core/hooks/useEntitlements.ts
/**
 * Entitlement checks — "did this tenant buy X", layered on top of RBAC
 * ("may this user do X"). Visible = entitled AND permitted.
 *
 * Deliberately has no system-admin bypass: entitlements are tenant-scoped, so a
 * tenant's system admin only sees what the tenant purchased.
 *
 * TWO PREDICATES, TWO JOBS — do not swap them:
 *   `hasFeature` is FAIL-CLOSED. It answers "may this capability run?" and says no
 *   whenever the set is absent or unreadable (`error`, `invalid`, still loading).
 *   Every gate that GRANTS access must use it.
 *   `isLocked` is FAIL-OPEN while unresolved. It answers "should we advertise the
 *   upsell here?" and stays false until the set is settled, so a lock badge never
 *   flashes on login. Never use it to decide whether a paid capability may run.
 */
import { useAppSelector } from "@/core/hooks/redux";
import {
  getLimit as resolveLimit,
  hasAnyFeature as resolveAnyFeature,
  hasFeature as resolveFeature,
  minTierForFeature,
} from "@/core/config/entitlements";
import type {
  EntitlementFeature,
  EntitlementLimits,
} from "@/core/types/entitlement";

export const useEntitlements = () => {
  const {
    status,
    source,
    loadedForOrg,
    data,
    issues,
    documentVersion,
    updatedAt,
    error,
  } = useAppSelector((state) => state.entitlements);

  /**
   * `not_provisioned` is settled: nothing was ever written for this tenant, so the
   * baseline is the honest answer (D4). `invalid`/`error` are NOT settled — they
   * mean "we do not know", which must deny.
   */
  const isResolved =
    (status === "ready" || status === "not_provisioned") && data !== null;

  const isSettled = status !== "idle" && status !== "loading";

  return {
    status,
    isLoading: status === "idle" || status === "loading",
    /** True once the attempt finished, successfully or not. Use for neutral UI. */
    isSettled,
    /** True only when there is a usable set (ready / not_provisioned). */
    isResolved,
    source,
    loadedForOrg,
    /** Non-fatal document issues (dropped keys, malformed limits). Display only. */
    issues,
    documentVersion,
    /** Row provenance ("last updated"), when the backend returned the row. */
    updatedAt,
    error,
    plan: data?.plan ?? null,
    skus: data?.skus ?? [],
    features: data?.features ?? [],
    limits: data?.limits ?? null,
    seats: data?.seats ?? null,
    renewedAt: data?.renewedAt ?? null,
    expiresAt: data?.expiresAt ?? null,

    /** FAIL-CLOSED capability check. The one to use behind a gate. */
    hasFeature: (feature: EntitlementFeature) =>
      isResolved ? resolveFeature(data, feature) : false,

    hasAnyFeature: (features: EntitlementFeature[]) =>
      isResolved ? resolveAnyFeature(data, features) : false,

    getLimit: (key: keyof EntitlementLimits) =>
      isResolved ? resolveLimit(data, key) : null,

    minTierForFeature,

    /**
     * FAIL-OPEN while unresolved: true only when the set is settled AND the feature
     * is not granted. While loading/errored this stays false so gates render a
     * neutral state instead of flashing lock UI on every login.
     *
     * BADGE/UPSELL ONLY. See the header: this must never decide whether a paid
     * capability is allowed to run.
     */
    isLocked: (feature: EntitlementFeature) =>
      isResolved ? !resolveFeature(data, feature) : false,
  };
};
