// src/core/store/slices/entitlementSlice.ts
/**
 * Entitlement state — the tenant's purchased plan, SKUs, and feature grants.
 *
 * ENFORCEMENT SOURCE. This slice is the single read point for every gate in the
 * app (`useEntitlements` is the only consumer surface). The data comes from the
 * tenant's config property `org.entitlement.properties`, written by the
 * Provisioning system and never by this app. See
 * `src/core/config/entitlements/entitlementDocument.ts`,
 * `src/core/config/entitlements/entitlementResponse.ts` (the response → state
 * table) and `docs/ENTITLEMENT-Provisioning-Contract-Plan.md`.
 *
 * THE STATUS SET IS NOT DECORATION:
 *   ready            a document was read and decoded (or a fixture, in mock mode)
 *   not_provisioned  the key does not exist yet → the baseline applies (D4)
 *   invalid          a document exists but cannot be read (version/shape) → deny
 *   error            the read failed (401/403/500/transport/timeout) → deny
 * `ready` and `not_provisioned` are the two statuses that carry `data`; `invalid`
 * and `error` deliberately leave it null so no gate can treat a failed read as a
 * grant.
 *
 * MOCK MODE is `VITE_MOCK_API`: fixtures only, no request. There is deliberately no
 * second "entitlements source" switch — one switch cannot disagree with itself, and
 * a stale flag that silently keeps serving fixtures is exactly the drift this work
 * removes.
 */
import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { EntitlementSource, TenantEntitlements } from "@/core/types/entitlement";
import { DEV_CONFIG } from "@/core/utils/constants";
import { readMutationError } from "@/core/utils/apiResponseStatus";
import { resolveFixture } from "@/core/mocks/entitlements";
import { configPropertyApi } from "@/core/store/api/configPropertyApi";
import { ENTITLEMENT_PROP_KEY } from "@/core/config/entitlements/entitlementDocument";
import {
  buildNotProvisionedPayload,
  classifyEntitlementResponse,
  isNotStoredMessage,
  type EntitlementSettledPayload,
} from "@/core/config/entitlements/entitlementResponse";

/**
 * How long a read may hang before it is treated as a failure. Without it a stalled
 * request leaves the status at `loading` forever, and a route-level gate — which
 * renders `null` while loading — is a blank screen with no way forward.
 */
export const ENTITLEMENT_LOAD_TIMEOUT_MS = 15_000;

export type EntitlementStatus =
  | "idle"
  | "loading"
  | "ready"
  | "not_provisioned"
  | "invalid"
  | "error";

/** The statuses that carry a usable entitlement set. */
export type SettledEntitlementStatus = Extract<
  EntitlementStatus,
  "ready" | "not_provisioned"
>;

export interface EntitlementState {
  status: EntitlementStatus;
  /** Provenance of `data`, so the UI can say where the grant came from. */
  source: EntitlementSource | null;
  /** Tenant (`user.orgId`) the current `data` was resolved — or last attempted — for. */
  loadedForOrg: string | null;
  data: TenantEntitlements | null;
  /** Non-fatal document problems (dropped keys, malformed limits). Display only. */
  issues: string[];
  /** Document version the values came from, for the "invalid" message. */
  documentVersion: number | null;
  /** Row provenance ("last updated"), when the backend returned the row. */
  updatedAt: string | null;
  /** Transport/envelope failure text. Empty unless `status === "error"`. */
  error: string | null;
}

const initialState: EntitlementState = {
  status: "idle",
  source: null,
  loadedForOrg: null,
  data: null,
  issues: [],
  documentVersion: null,
  updatedAt: null,
  error: null,
};

export interface LoadEntitlementsArgs {
  /** Session tenant id. Also the RTK Query cache salt (the BFF scopes rows by token). */
  orgId: string;
  /** Organization display string — only used to pick a fixture in mock mode. */
  orgKey?: string;
  /** Bypass the RTK Query cache. Used by the manual refresh in the settings page. */
  force?: boolean;
}

/** A fixture, for `VITE_MOCK_API`. Never reached with a real backend. */
function fixturePayload(orgKey: string | undefined): EntitlementSettledPayload {
  return {
    status: "ready",
    data: resolveFixture(orgKey),
    source: "fixture",
    issues: [],
    documentVersion: null,
    updatedAt: null,
  };
}

export const loadEntitlements = createAsyncThunk<
  EntitlementSettledPayload,
  LoadEntitlementsArgs
>("entitlements/load", async ({ orgId, orgKey, force = false }, { dispatch, rejectWithValue }) => {
  if (DEV_CONFIG.MOCK_API) {
    // Yield a microtask so consumers can't depend on synchronous fixture
    // resolution — keeps timing semantics identical to the API path.
    await Promise.resolve();
    return fixturePayload(orgKey);
  }

  // The generic config-properties endpoint is reused as-is: its REST path is already
  // mapped to ConfigProperty.GetConfigPropertyByKey in configPropertyQueries.ts, so
  // this read costs no new GQL_MAP entry (a missing one is a hard error under
  // VITE_USE_GRAPHQL="true").
  const request = dispatch(
    configPropertyApi.endpoints.getConfigPropertyByKey.initiate(
      { propKey: ENTITLEMENT_PROP_KEY, orgId },
      { forceRefetch: force },
    ),
  );

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    request.abort();
  }, ENTITLEMENT_LOAD_TIMEOUT_MS);

  try {
    const response = await request.unwrap();
    const classified = classifyEntitlementResponse(response, orgId);
    if (classified.outcome === "unreadable") {
      return rejectWithValue(classified.reason);
    }
    return classified.payload;
  } catch (error) {
    if (timedOut) {
      return rejectWithValue(
        `The entitlement read timed out after ${ENTITLEMENT_LOAD_TIMEOUT_MS} ms`,
      );
    }
    const message = readMutationError(error);
    // A missing key is the most common state of all, and it arrives HERE: the hybrid
    // base query turns `status: "-1"` into a rejection. Treating it as a failure
    // would deny every tenant that has not been provisioned yet.
    if (isNotStoredMessage(message)) {
      return buildNotProvisionedPayload(orgId);
    }
    return rejectWithValue(message);
  } finally {
    clearTimeout(timer);
    // Not a hook subscription: the values are copied into Redux, so the query cache
    // entry must not linger and serve a stale set on the next session.
    request.unsubscribe();
  }
});

const entitlementSlice = createSlice({
  name: "entitlements",
  initialState,
  reducers: {
    resetEntitlements: () => initialState,
    /**
     * The session has no tenant id, so nothing can be read. Recorded as an error
     * state rather than left `idle`: `idle` renders as "still loading", and every
     * gated route would show a blank screen instead of the lock page.
     */
    markEntitlementsUnavailable: (state, action: PayloadAction<string>) => {
      state.status = "error";
      state.source = null;
      state.data = null;
      state.issues = [];
      state.documentVersion = null;
      state.updatedAt = null;
      state.error = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadEntitlements.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        // Stamp the tenant at PENDING time, not only when it settles. The bootstrap
        // effect keys off this value, so without it a `status` change (idle→loading)
        // re-runs the effect while the value is still null and fires a SECOND request
        // for the same tenant. "Attempted for" is also what a rejection needs.
        state.loadedForOrg = action.meta.arg.orgId;
      })
      .addCase(loadEntitlements.fulfilled, (state, action) => {
        state.status = action.payload.status;
        state.source = action.payload.source;
        state.loadedForOrg = action.meta.arg.orgId;
        state.data = action.payload.data;
        state.issues = action.payload.issues;
        state.documentVersion = action.payload.documentVersion;
        state.updatedAt = action.payload.updatedAt;
        state.error = null;
      })
      .addCase(loadEntitlements.rejected, (state, action) => {
        // Fail closed: no `data`, so `hasFeature` answers false for everything paid.
        state.status = "error";
        state.source = null;
        state.data = null;
        state.issues = [];
        state.documentVersion = null;
        state.updatedAt = null;
        // `rejectWithValue` puts the server's own wording in `payload`; a thrown
        // error only has `error.message`.
        state.error =
          typeof action.payload === "string"
            ? action.payload
            : action.error.message ?? null;
        // Mark the failed org so the bootstrap hook doesn't hot-loop retries.
        state.loadedForOrg = action.meta.arg.orgId;
      });
    // NOTE: no logout extraReducer here — the Redux authSlice.logout action
    // is never dispatched in this app (AuthProvider uses its own context
    // reducer), so the bootstrap hook resets this slice on logout instead.
  },
});

export const { resetEntitlements, markEntitlementsUnavailable } = entitlementSlice.actions;
export default entitlementSlice.reducer;
