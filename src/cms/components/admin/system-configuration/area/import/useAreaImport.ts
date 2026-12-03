// /src/cms/components/admin/system-configuration/area/import/useAreaImport.ts
/**
 * State and submit logic for the Area Management import dialog.
 *
 * Kept out of the modal so the component is only markup, and so the rules that
 * are easy to get wrong live in one readable place:
 *   - a file that fails a front-end check cannot be uploaded (canUpload);
 *   - a second submit cannot start while one is in flight - guarded by a ref, not
 *     only by the mutation's isLoading, because two clicks in one tick both read
 *     the pre-render value;
 *   - nothing sets state after the dialog has closed (mountedRef), so a slow
 *     upload that outlives the modal does not warn in the console;
 *   - the File object stays in this hook. It is never copied into Redux.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useImportAreaFileMutation } from "@/cms/store/api/area";
import { isAreaImportConfigured } from "@/cms/utils/areaImportContract";
import { resolveApiError, resolveApiMessage } from "@/cms/utils/apiResponse";
import {
  readEnvelopeMessage,
  readEnvelopeStatus,
  readGraphQLErrorMessage
} from "@/core/utils/apiResponseStatus";
import { IMPORT_FILE_RULES, validateImportFile } from "@/core/utils/importFile";
import { buildAreaImportReport, pickAreaImportSuccessMessage } from "@/cms/utils/areaImportResponse";
import type { ImportFileValidationResult } from "@/core/types/import";
import type {
  AreaImportPhase,
  AreaImportReport
} from "@/cms/types/areaImport";

interface UseAreaImportOptions {
  /** Called once per successful import, with the message to announce. */
  onSuccess?: (message: string) => void;
  /** Called once per failed import, with the message to announce. */
  onError?: (message: string) => void;
}

export interface UseAreaImportResult {
  file: File | null;
  /** The result of the last check. `{ valid: true }` until something is picked. */
  validation: ImportFileValidationResult;
  phase: AreaImportPhase;
  /** An upload is in flight - drive every "disabled while uploading" control off this. */
  isUploading: boolean;
  /** File present, checks passed, nothing in flight, and an endpoint configured. */
  canUpload: boolean;
  /** False while the endpoint placeholder in @/cms/store/api/area is still empty. */
  isConfigured: boolean;
  /** Row outcomes plus the raw counters, or null when the response carried none. */
  report: AreaImportReport | null;
  /** The success or failure sentence currently shown, or "". */
  message: string;
  selectFile: (file: File) => void;
  removeFile: () => void;
  reset: () => void;
  upload: () => Promise<void>;
}

const VALID: ImportFileValidationResult = { valid: true };

export const useAreaImport = ({
  onSuccess,
  onError
}: UseAreaImportOptions = {}): UseAreaImportResult => {
  const { t } = useTranslation();
  const [importAreaFile, { isLoading: isMutating, reset: resetMutation }] = useImportAreaFileMutation();

  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<ImportFileValidationResult>(VALID);
  const [phase, setPhase] = useState<AreaImportPhase>("idle");
  const [report, setReport] = useState<AreaImportReport | null>(null);
  const [message, setMessage] = useState("");

  // The guard that actually stops a double submit: isLoading is only true from the
  // next render onwards, so a second click in the same tick would get through.
  const isSubmittingRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isConfigured = isAreaImportConfigured();
  const isUploading = isMutating || isSubmittingRef.current;

  const clearOutcome = useCallback(() => {
    setReport(null);
    setMessage("");
  }, []);

  const selectFile = useCallback((next: File) => {
    const result = validateImportFile(next, IMPORT_FILE_RULES);

    setFile(next);
    setValidation(result);
    setPhase(result.valid ? "ready" : "idle");
    clearOutcome();
  }, [clearOutcome]);

  const removeFile = useCallback(() => {
    setFile(null);
    setValidation(VALID);
    setPhase("idle");
    clearOutcome();
    // Drop the mutation's own error/data so the next attempt starts clean.
    resetMutation();
  }, [clearOutcome, resetMutation]);

  const reset = useCallback(() => {
    isSubmittingRef.current = false;
    setFile(null);
    setValidation(VALID);
    setPhase("idle");
    clearOutcome();
    resetMutation();
  }, [clearOutcome, resetMutation]);

  const upload = useCallback(async () => {
    if (!file || !validation.valid || isSubmittingRef.current) {
      return;
    }

    if (!isConfigured) {
      const notConfigured = t("crud.area.import.error.not_configured");
      setPhase("failed");
      setMessage(notConfigured);
      onError?.(notConfigured);
      return;
    }

    isSubmittingRef.current = true;
    setPhase("uploading");
    clearOutcome();

    try {
      const response = await importAreaFile({ file }).unwrap();

      // Deliberately NOT `isApiSuccess`: that answers "is the envelope successful",
      // and this response is not always an envelope. hybridBaseQuery returns the
      // full `{ status, msg, data, desc }` envelope on the GraphQL transport, but
      // `normalizeToApiResponse` unwraps it on the REST transport, leaving the bare
      // payload with no `status` at all - which isApiSuccess reads as a failure and
      // would report a successful import as failed. A conclusive failure is already
      // converted into a rejection by hybridBaseQuery, so only that case is checked
      // here, using the same three-state helper the base query uses.
      if (readEnvelopeStatus((response as { status?: unknown } | null)?.status) === "failure") {
        throw new Error(readEnvelopeMessage(response as { status?: unknown; msg?: unknown; message?: unknown; desc?: unknown }) || resolveApiError(response));
      }

      // `msg: "Success"` is an acknowledgement, not a sentence - the dialog's own
      // translated wording is shown instead when that is all the server sent.
      const successMessage = pickAreaImportSuccessMessage(
        resolveApiMessage(response, ""),
        t("crud.area.import.success.message")
      );
      // The counts sit in `data` when the envelope survived, and are the response
      // itself when it did not. The adapter ignores keys it was not told to read,
      // so handing it the wrong one is harmless rather than wrong.
      const reportPayload = (response as { data?: unknown } | null)?.data ?? response;

      if (isMountedRef.current) {
        setReport(buildAreaImportReport(reportPayload));
        setMessage(successMessage);
        setPhase("success");
      }

      onSuccess?.(successMessage);
    }
    catch (error) {
      // Three shapes reach here: an envelope rejection, a GraphQL `errors` array
      // (an upload goes through graphqlBaseQuery, and a wrong input-type name shows
      // up exactly there - the server's sentence is the only thing that makes it
      // fixable), and a transport failure with no message at all. The translated
      // sentence is the last resort, never the first.
      const failureMessage =
        resolveApiError(error)
        || readGraphQLErrorMessage(error)
        || t("crud.area.import.error.unknown");

      if (isMountedRef.current) {
        setMessage(failureMessage);
        setPhase("failed");
      }

      onError?.(failureMessage);
    }
    finally {
      isSubmittingRef.current = false;
    }
  }, [clearOutcome, file, importAreaFile, isConfigured, onError, onSuccess, t, validation.valid]);

  return {
    file,
    validation,
    phase,
    isUploading,
    canUpload: Boolean(file) && validation.valid && !isUploading && isConfigured,
    isConfigured,
    report,
    message,
    selectFile,
    removeFile,
    reset,
    upload
  };
};
