// src/core/hooks/useEntitlementsBootstrap.ts
/**
 * Loads the current tenant's entitlements once a user is authenticated, and
 * reloads when the tenant changes (re-login as another org).
 * Mount once near the top of the app (AuthProvider).
 *
 * KEYED BY `user.orgId`, not by the `organization` display string: the config
 * property row is scoped by the caller's token, and `orgId` is the value every other
 * tenant-scoped read in this app already uses (`useOrgConfigProperties`). Using the
 * display string would also make two tenants whose names differ only by case/space
 * share a cache entry.
 *
 * EVERY PATH MUST SETTLE. A gate renders `null` while entitlements are `idle`, so a
 * session that can never produce a tenant id has to end in `error` (→ deny) rather
 * than sit in `idle` (→ blank screen). The same reason `loadEntitlements` has a
 * timeout.
 */
import { useCallback, useEffect } from "react";
import { useAuth } from "@/core/hooks/useAuth";
import { useAppDispatch, useAppSelector } from "@/core/hooks/redux";
import {
  loadEntitlements,
  markEntitlementsUnavailable,
  resetEntitlements,
} from "@/core/store/slices/entitlementSlice";

export const useEntitlementsBootstrap = () => {
  const { state } = useAuth();
  const dispatch = useAppDispatch();
  const loadedForOrg = useAppSelector((s) => s.entitlements.loadedForOrg);
  const status = useAppSelector((s) => s.entitlements.status);

  const orgId = state.isAuthenticated ? state.user?.orgId : undefined;
  const orgKey = state.user?.organization;

  useEffect(() => {
    if (!orgId) {
      if (state.isAuthenticated) {
        // Signed in but the session carries no tenant id: entitlements cannot be
        // read at all, so say so instead of leaving every gate on a blank screen.
        if (status !== "error") {
          dispatch(
            markEntitlementsUnavailable(
              "The session carries no organisation id, so entitlements cannot be read",
            ),
          );
        }
        return;
      }
      // Logged out — entitlements are tenant-scoped, drop them. `status` is checked
      // too, because the "no tenant id" error above has a null `loadedForOrg`.
      if (loadedForOrg !== null || status !== "idle") dispatch(resetEntitlements());
      return;
    }
    // Load once per tenant; an org switch or logout/re-login re-triggers. A failed
    // load is NOT retried here on purpose (that would hot-loop a broken backend);
    // the settings page offers an explicit refresh instead. `loadedForOrg` is stamped
    // when the request starts (see the pending reducer), so this effect cannot fire a
    // second request for the same tenant while the first is in flight.
    if (loadedForOrg === orgId) return;
    dispatch(loadEntitlements({ orgId, orgKey }));
  }, [orgId, orgKey, loadedForOrg, status, state.isAuthenticated, dispatch]);
};

/**
 * Manual refresh for the Subscription & Entitlements page (decision D7: entitlements
 * load once per session, so a change made by the Provisioning system shows up after
 * a refresh or the next login — never by polling).
 *
 * `force` bypasses the RTK Query cache; without it the same session would be served
 * the cached row and the button would do nothing.
 */
export const useRefreshEntitlements = (): (() => void) => {
  const { state } = useAuth();
  const dispatch = useAppDispatch();
  const orgId = state.user?.orgId ?? "";
  const orgKey = state.user?.organization;

  return useCallback(() => {
    if (!orgId) return;
    void dispatch(loadEntitlements({ orgId, orgKey, force: true }));
  }, [dispatch, orgId, orgKey]);
};
