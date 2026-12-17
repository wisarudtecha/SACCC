// The one surface the Escalation settings tab uses to read and persist
// `org.escalation.email.external`.
//
// Mirrors `useEmailIntegration` (a section-level facade with its own Save, because the record
// lives outside the page's `org.config.properties` document), except the record is a config
// property rather than an endpoint of its own.
//
// WHY TWO MUTATIONS. The requirement is explicit that the first write CREATES the key
// (`CreateConfigProperty`) and later writes UPDATE it (`SetConfigPropertyByKey`). Which one runs is
// decided by what the READ observed - `loadState === "empty"` means no row exists - never by a
// guess about whether Set happens to upsert.
//
// FAILURE IS NOT SILENT, and "empty" is not "broken":
//   - `GetConfigPropertyByKey` answers a key that was never saved with `status: "-1"`, which the
//     hybrid base query turns into a real RTK error, so the empty state is reached through the
//     error path and recognised by its wording (`isNotStoredMessage`);
//   - a read that failed for any other reason reports `"error"` with the server's own sentence,
//     and the section disables Save - defaults plus an enabled Save would overwrite a
//     configuration that is really there;
//   - a write that is not a CONFIRMED success resolves `{ ok: false }` (never throws), so the
//     caller keeps the admin's edits and shows the persistent "not saved" banner. An
//     unauthenticated call arrives as HTTP 200 with `status: "401"`, which the shared classifier
//     calls "unknown" - `hasHttpStyleEnvelopeFailure` is what promotes it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/core/hooks/useAuth";
import {
  useCreateConfigPropertyMutation,
  useGetConfigPropertyByKeyQuery,
  useSetConfigPropertyByKeyMutation,
} from "@/core/store/api/configPropertyApi";
import { isConfigPropertyRow } from "@/core/types/organization";
import { isNotStoredMessage, readMutationError } from "@/core/utils/apiResponseStatus";
import {
  hasHttpStyleEnvelopeFailure,
  readHttpStyleFailureMessage,
} from "@/core/utils/httpEnvelopeFailure";
import { DEV_CONFIG } from "@/cms/utils/constants";
import type { EscalationEmailSettings } from "@/cms/types/escalationEmail";
import {
  ESCALATION_EMAIL_PROP_KEY,
  buildDefaultEscalationEmailSettings,
  decodeEscalationEmailSettings,
  encodeEscalationEmailSettings,
} from "@/cms/utils/escalationEmailSettings";
import {
  patchEscalationEmailSettingsStub,
  readEscalationEmailSettingsStub,
} from "./escalationEmailSettingsStub";

/**
 * `empty` = the key has never been saved (the normal first-run state; the defaults are what the
 * admin starts from and the first Save creates the row). `error` = the read failed for a reason
 * other than a missing key, or failed with wording we do not recognise - the safe side, because a
 * false `empty` invites a Save over a configuration that is really there.
 */
export type EscalationEmailLoadState = "loading" | "ready" | "empty" | "error";

export interface EscalationEmailSaveResult {
  ok: boolean;
  /** The server's own wording when it rejected the write, for the banner. */
  message?: string;
}

export interface UseEscalationEmailSettingsResult {
  /** Always fully populated: the stored record, or the defaults. */
  loaded: EscalationEmailSettings;
  loadState: EscalationEmailLoadState;
  /** Server wording (or transport error text). Empty when there is nothing to say. */
  loadError: string;
  /** First fetch only - never a literal, so a settled section can leave its skeleton. */
  isLoading: boolean;
  isSaving: boolean;
  isMock: boolean;
  /**
   * Persist the record: Create on the first write, Set afterwards.
   * Resolves `{ ok: false }` on any failure and never throws.
   */
  save: (settings: EscalationEmailSettings) => Promise<EscalationEmailSaveResult>;
  reload: () => void;
}

export function useEscalationEmailSettings(): UseEscalationEmailSettingsResult {
  const { state } = useAuth();
  const orgId = state.user?.orgId ?? "";
  const isMock = DEV_CONFIG.MOCK_API;

  // `currentData`, not `data`: the arg-scoped result, so switching tenant can never render the
  // previous tenant's escalation settings while the new one loads.
  const { currentData, isLoading, isError, error, refetch } = useGetConfigPropertyByKeyQuery(
    { propKey: ESCALATION_EMAIL_PROP_KEY, orgId },
    { skip: !orgId || isMock }
  );
  const [createConfigProperty, { isLoading: isCreating }] = useCreateConfigPropertyMutation();
  const [setConfigPropertyByKey, { isLoading: isSetting }] = useSetConfigPropertyByKeyMutation();

  // Mock mode keeps the record in state so a mock Save re-renders the section from it.
  const [mockRecord, setMockRecord] = useState<EscalationEmailSettings | null>(null);
  useEffect(() => {
    if (isMock && orgId) {
      setMockRecord(readEscalationEmailSettingsStub(orgId));
    }
  }, [isMock, orgId]);

  const decoded = useMemo<EscalationEmailSettings | null>(() => {
    const payload = currentData?.data;
    return isConfigPropertyRow(payload)
      ? decodeEscalationEmailSettings(payload.propVal)
      : null;
  }, [currentData]);

  // Retained so the refetch every Save triggers (the tag is invalidated) cannot drop the form back
  // to the defaults - `currentData` goes `undefined` for the duration of that request. STAMPED WITH
  // ITS ORG, so a record cannot outlive a tenant switch and show one tenant's settings to another.
  const [retained, setRetained] = useState<{
    orgId: string;
    record: EscalationEmailSettings;
  } | null>(null);
  useEffect(() => {
    if (decoded && orgId) {
      setRetained({ orgId, record: decoded });
    }
  }, [decoded, orgId]);

  const retainedForThisOrg = retained && retained.orgId === orgId ? retained.record : null;

  const defaults = useMemo(() => buildDefaultEscalationEmailSettings(), []);

  // Identity must be stable: the section re-seeds its draft from `loaded`, so a fresh object every
  // render would loop.
  const loaded = useMemo<EscalationEmailSettings>(() => {
    if (isMock) {
      return mockRecord ?? (orgId ? readEscalationEmailSettingsStub(orgId) : defaults);
    }
    if (decoded) {
      return decoded;
    }
    return retainedForThisOrg ?? defaults;
  }, [isMock, mockRecord, orgId, decoded, retainedForThisOrg, defaults]);

  /** The document as it was READ - the merge base for the next write. */
  const storedPropVal = useMemo<unknown>(() => {
    const payload = currentData?.data;
    return isConfigPropertyRow(payload) ? payload.propVal : {};
  }, [currentData]);

  const loadError = isError ? readMutationError(error) : readHttpStyleFailureMessage(currentData);

  /**
   * The org whose key this hook has CONFIRMED creating, so the window between a successful create
   * and the refetch that reveals it cannot produce a second create. A ref, not state: it must not
   * re-render anything, and it is read only inside `save`.
   */
  const createdForOrgRef = useRef<string | null>(null);

  const loadState = useMemo<EscalationEmailLoadState>(() => {
    if (isMock) {
      return "ready";
    }
    if (decoded) {
      return "ready";
    }
    // Nothing has said the read is unusable and we hold a record from before: the post-save
    // refetch window.
    if (retainedForThisOrg && !isError && !hasHttpStyleEnvelopeFailure(currentData)) {
      return "ready";
    }
    if (isError) {
      return isNotStoredMessage(loadError) ? "empty" : "error";
    }
    if (currentData !== undefined) {
      // Resolved with no record. An HTTP-style failure code is a failure; anything else - a success
      // or an inconclusive status - is the normal "never configured" answer.
      return hasHttpStyleEnvelopeFailure(currentData) ? "error" : "empty";
    }
    return "loading";
  }, [isMock, decoded, retainedForThisOrg, isError, currentData, loadError]);

  const save = useCallback<UseEscalationEmailSettingsResult["save"]>(
    async (settings) => {
      if (isMock) {
        setMockRecord(patchEscalationEmailSettingsStub(orgId, settings));
        return { ok: true };
      }

      const args = {
        propKey: ESCALATION_EMAIL_PROP_KEY,
        propVal: encodeEscalationEmailSettings(storedPropVal, settings),
      };

      // A confirmed create invalidates the tag, but the refetch that would flip `loadState` to
      // "ready" has not landed yet - so for that window the read STILL says "empty". A second Save
      // inside it must Set, not Create again: a create against a key that now exists is rejected,
      // and the admin would be told their perfectly good second edit was not saved.
      const mustCreate = loadState === "empty" && createdForOrgRef.current !== orgId;

      try {
        const response = mustCreate
          ? await createConfigProperty(args).unwrap()
          : await setConfigPropertyByKey(args).unwrap();

        // Only report success on positive evidence: a 401 arrives as HTTP 200 with
        // `status: "401"`, which the shared classifier calls "unknown", and toasting over it would
        // announce a save that never happened.
        if (hasHttpStyleEnvelopeFailure(response)) {
          return { ok: false, message: readHttpStyleFailureMessage(response) };
        }

        if (mustCreate) {
          createdForOrgRef.current = orgId;
        }
        return { ok: true };
      } catch (caught) {
        return { ok: false, message: readMutationError(caught) };
      }
    },
    [isMock, orgId, storedPropVal, loadState, createConfigProperty, setConfigPropertyByKey]
  );

  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    loaded,
    loadState,
    loadError,
    isLoading: !isMock && !!orgId && isLoading,
    isSaving: isCreating || isSetting,
    isMock,
    save,
    reload,
  };
}
