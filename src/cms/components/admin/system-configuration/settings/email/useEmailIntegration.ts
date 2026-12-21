// The one surface the Email settings section uses to read and persist the organization's mail
// integration.
//
// Mirrors `useOrgConfigProperties` (a document-level hook the sections project over), except this
// record lives at its OWN endpoint (`/organization/integrations/email`) instead of inside the
// `org.config.properties` document — which is why the section is `editable: false` on the settings
// page and owns its Save.
//
// FAILURE IS NOT SILENT, and "empty" is not "broken":
//   - a read that fails for a real reason reports `loadState: "error"` with the server's own
//     sentence, and the section disables Save (defaults plus an enabled Save would overwrite a
//     configuration that is really there);
//   - a record that has never been created reports `"empty"` — reachable from either an
//     inconclusive success with `data: null` or a failure whose wording says "not found" — so a
//     fresh tenant can actually configure mail;
//   - a save that is not a CONFIRMED success resolves `{ ok: false }` (never throws) so the
//     caller keeps the admin's edits and shows the persistent "not saved" banner.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/core/hooks/useAuth";
import {
  useGetEmailIntegrationQuery,
  useSetEmailIntegrationMutation,
  useTestEmailIntegrationMutation,
} from "@/core/store/api/emailIntegrationApi";
import type {
  EmailIntegrationSettings,
  EmailIntegrationTestResult,
} from "@/core/types/emailIntegration";
import {
  isNotStoredMessage,
  readMutationError,
} from "@/core/utils/apiResponseStatus";
import {
  hasHttpStyleEnvelopeFailure,
  readHttpStyleFailureMessage,
} from "@/core/utils/httpEnvelopeFailure";
import {
  buildDefaultEmailIntegrationSettings,
  decodeEmailIntegration,
  decodeEmailIntegrationTestResult,
  encodeEmailIntegrationInput,
} from "@/core/utils/emailIntegration";
import { DEV_CONFIG } from "@/cms/utils/constants";
import {
  patchEmailIntegrationStub,
  readEmailIntegrationStub,
  testEmailIntegrationStub,
} from "./emailIntegrationStub";

/**
 * `empty` = nothing has ever been saved for this organization (defaults are what the admin starts
 * from). `error` = the read failed for a reason other than a missing record, or failed with
 * wording we do not recognise — the safe side, because a false `empty` invites a Save over the
 * real configuration.
 */
export type EmailIntegrationLoadState = "loading" | "ready" | "empty" | "error";

export interface EmailIntegrationSaveResult {
  ok: boolean;
  /** The server's own wording when it rejected the write, for the banner. */
  message?: string;
  /** The record as the server echoed it back, when it returned one. */
  record?: EmailIntegrationSettings;
}

export interface UseEmailIntegrationResult {
  /** Always fully populated: the stored record, or schema defaults. */
  loaded: EmailIntegrationSettings;
  loadState: EmailIntegrationLoadState;
  /** Server wording (or transport error text). Empty when there is nothing to say. */
  loadError: string;
  /** First fetch only — never a literal, so a settled section can leave its skeleton. */
  isLoading: boolean;
  isSaving: boolean;
  isTesting: boolean;
  isMock: boolean;
  /** Persist the record. `typedPassword` is required on every write (`String!`). */
  save: (
    draft: EmailIntegrationSettings,
    typedPassword: string
  ) => Promise<EmailIntegrationSaveResult>;
  /**
   * Run the connectivity check with the current draft + typed password. Never persists the
   * record; the verdict comes from the probes (`data.smtp.ok` / `data.imap.ok`), not the envelope.
   */
  test: (
    draft: EmailIntegrationSettings,
    typedPassword: string
  ) => Promise<EmailIntegrationTestResult>;
  reload: () => void;
}

export function useEmailIntegration(): UseEmailIntegrationResult {
  const { state } = useAuth();
  const orgId = state.user?.orgId ?? "";
  const isMock = DEV_CONFIG.MOCK_API;

  // `currentData`, not `data`: that is the result scoped to THIS hook's argument, so switching
  // tenant can never render the previous tenant's mail server while the new one loads.
  const { currentData, isLoading, isError, error, refetch } = useGetEmailIntegrationQuery(
    { orgId },
    { skip: !orgId || isMock }
  );
  const [setEmailIntegration, { isLoading: isSaving }] = useSetEmailIntegrationMutation();
  const [testEmailIntegration, { isLoading: isTesting }] = useTestEmailIntegrationMutation();

  // Mock mode keeps the record in state so a mock Save re-renders the section from it.
  const [mockRecord, setMockRecord] = useState<EmailIntegrationSettings | null>(null);

  const decoded = useMemo<EmailIntegrationSettings | null>(
    () => decodeEmailIntegration(currentData?.data),
    [currentData]
  );

  // Retained so the refetch every Save triggers (the tag is invalidated) cannot drop the form back
  // to defaults: `currentData` goes undefined for the duration of that request.
  //
  // STAMPED WITH ITS ORG. An unstamped record would outlive a tenant switch and show one tenant's
  // SMTP host - and the password state - to another, because the new argument's first render has
  // no data of its own to replace it with.
  const [retained, setRetained] = useState<{
    orgId: string;
    record: EmailIntegrationSettings;
  } | null>(null);
  useEffect(() => {
    if (decoded && orgId) {
      setRetained({ orgId, record: decoded });
    }
  }, [decoded, orgId]);

  const retainedForThisOrg = retained && retained.orgId === orgId ? retained.record : null;

  const defaults = useMemo(() => buildDefaultEmailIntegrationSettings(), []);

  // Identity must be stable: the section re-seeds its draft from `loaded`, so a fresh object every
  // render would loop.
  const loaded = useMemo<EmailIntegrationSettings>(() => {
    if (isMock) {
      return mockRecord ?? (orgId ? readEmailIntegrationStub(orgId) : defaults);
    }
    if (decoded) {
      return decoded;
    }
    return retainedForThisOrg ?? defaults;
  }, [isMock, mockRecord, orgId, decoded, retainedForThisOrg, defaults]);

  const envelopeMessage = readHttpStyleFailureMessage(currentData);
  const loadError = isError ? readMutationError(error) : envelopeMessage;

  const loadState = useMemo<EmailIntegrationLoadState>(() => {
    if (isMock) {
      return "ready";
    }
    if (decoded) {
      return "ready";
    }
    // Nothing has told us the read is unusable, and we have a record from before: this is the
    // post-save refetch window.
    if (retainedForThisOrg && !isError && !hasHttpStyleEnvelopeFailure(currentData)) {
      return "ready";
    }
    if (isLoading && !!orgId) {
      return "loading";
    }
    if (isError) {
      return isNotStoredMessage(loadError) ? "empty" : "error";
    }
    if (currentData !== undefined) {
      // Resolved with no record. An HTTP-style failure code is a failure; anything else — a
      // success or an inconclusive status — is the normal "never configured" answer.
      return hasHttpStyleEnvelopeFailure(currentData) ? "error" : "empty";
    }
    return "loading";
  }, [isMock, decoded, retainedForThisOrg, isError, currentData, isLoading, orgId, loadError]);

  const save = useCallback<UseEmailIntegrationResult["save"]>(
    async (draft, typedPassword) => {
      const input = encodeEmailIntegrationInput(draft, typedPassword);

      if (isMock) {
        const record = patchEmailIntegrationStub(orgId, input);
        setMockRecord(record);
        return { ok: true, record };
      }

      try {
        const response = await setEmailIntegration(input).unwrap();

        // Only report success on positive evidence: a 401 arrives as HTTP 200 with
        // `status: "401"`, which the shared classifier calls "unknown", and toasting over it would
        // announce a save that never happened.
        if (hasHttpStyleEnvelopeFailure(response)) {
          return { ok: false, message: readHttpStyleFailureMessage(response) };
        }

        return { ok: true, record: decodeEmailIntegration(response?.data) ?? undefined };
      } catch (caught) {
        return { ok: false, message: readMutationError(caught) };
      }
    },
    [isMock, orgId, setEmailIntegration]
  );

  const test = useCallback<UseEmailIntegrationResult["test"]>(
    async (draft, typedPassword) => {
      const input = encodeEmailIntegrationInput(draft, typedPassword);

      if (isMock) {
        return testEmailIntegrationStub(input);
      }

      const failed = (message: string): EmailIntegrationTestResult => ({
        ok: false,
        smtp: null,
        imap: null,
        message,
      });

      try {
        const response = await testEmailIntegration(input).unwrap();

        // Same rule as save: a 401 arrives as HTTP 200 with `status: "401"`, which the shared
        // classifier calls "unknown" — never let that read as a passed connection test.
        if (hasHttpStyleEnvelopeFailure(response)) {
          return failed(readHttpStyleFailureMessage(response));
        }

        // The envelope's `status: "0"/msg: "Success"` is NOT the verdict: staging reports a failed
        // SMTP dial inside `data.smtp.ok = false` while the envelope still says Success.
        const expectImap = input.imapHost.trim() !== "" || input.imapPort !== null;
        const decoded = decodeEmailIntegrationTestResult(response?.data, response?.msg, expectImap);
        if (!decoded) {
          return failed("");
        }
        return decoded;
      } catch (caught) {
        return failed(readMutationError(caught));
      }
    },
    [isMock, testEmailIntegration]
  );

  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    loaded,
    loadState,
    loadError,
    // Never a literal: a constant `true` is indistinguishable from a real in-flight request and
    // leaves the section on its skeleton forever.
    isLoading: !isMock && !!orgId && isLoading,
    isSaving,
    isTesting,
    isMock,
    save,
    test,
    reload,
  };
}
