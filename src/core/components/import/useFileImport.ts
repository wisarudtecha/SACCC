// /src/core/components/import/useFileImport.ts
/**
 * The shared import state machine: choose → check → upload → report.
 *
 * One place for the rules that are easy to get wrong in each copy of this dialog:
 *   - a file that fails a front-end check cannot be uploaded (`canUpload`);
 *   - a second submit cannot start while one is in flight - guarded by a ref, not
 *     only by the module's loading flag, because two clicks in one tick both read
 *     the pre-render value;
 *   - nothing sets state after the dialog has closed (`isMountedRef`), so a slow
 *     upload that outlives it does not warn in the console;
 *   - the File object stays in this hook. It is never copied into Redux or a cache.
 *
 * It knows nothing about endpoints, counters or wording: a module passes an
 * `ImportDefinition` (see @/core/types/import) that sends the file and phrases the
 * outcome.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IMPORT_FILE_RULES, buildImportAcceptAttribute, validateImportFile } from "@/core/utils/importFile";
import { readImportFailureMessage, readImportSuccessMessage } from "@/core/utils/importResult";
import { readEnvelopeMessage, readEnvelopeStatus } from "@/core/utils/apiResponseStatus";
import type {
  ImportDefinition,
  ImportFileRules,
  ImportFileValidationResult,
  ImportPhase
} from "@/core/types/import";

export interface UseFileImportOptions<TResult> {
  definition: ImportDefinition<TResult>;
  /** Called once per successful import, with the message to announce. */
  onSuccess?: (message: string) => void;
  /** Called once per failed import, with the message to announce. */
  onError?: (message: string) => void;
}

export interface UseFileImportResult<TResult> {
  file: File | null;
  /** The result of the last check. `{ valid: true }` until something is picked. */
  validation: ImportFileValidationResult;
  phase: ImportPhase;
  /** An upload is in flight - drive every "disabled while uploading" control off this. */
  isUploading: boolean;
  /** File present, checks passed, nothing in flight, and the module is configured. */
  canUpload: boolean;
  isConfigured: boolean;
  /** The merged file rules, for a dialog that renders the limit or accept attribute. */
  rules: ImportFileRules;
  /** The input's `accept` attribute, derived from the same rules. */
  acceptAttribute: string;
  /** Whatever `definition.mapResult` produced, or null. */
  result: TResult | null;
  /** The success or failure sentence currently shown, or "". */
  message: string;
  selectFile: (file: File) => void;
  removeFile: () => void;
  reset: () => void;
  upload: () => Promise<void>;
}

const VALID: ImportFileValidationResult = { valid: true };

export const useFileImport = <TResult = unknown>({
  definition,
  onSuccess,
  onError
}: UseFileImportOptions<TResult>): UseFileImportResult<TResult> => {
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<ImportFileValidationResult>(VALID);
  const [phase, setPhase] = useState<ImportPhase>("idle");
  const [result, setResult] = useState<TResult | null>(null);
  const [message, setMessage] = useState("");

  // The guard that actually stops a double submit: the module's isLoading is only
  // true from the next render onwards.
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const rules = useMemo<ImportFileRules>(
    () => ({ ...IMPORT_FILE_RULES, ...definition.rules }),
    [definition.rules]
  );
  const acceptAttribute = useMemo(() => buildImportAcceptAttribute(rules), [rules]);

  const isConfigured = definition.isConfigured ?? true;
  const isUploading = isSubmitting;

  const clearOutcome = useCallback(() => {
    setResult(null);
    setMessage("");
  }, []);

  const selectFile = useCallback((next: File) => {
    const checked = validateImportFile(next, rules);

    setFile(next);
    setValidation(checked);
    setPhase(checked.valid ? "ready" : "idle");
    clearOutcome();
  }, [clearOutcome, rules]);

  const clearFile = useCallback(() => {
    setFile(null);
    setValidation(VALID);
    setPhase("idle");
    clearOutcome();
  }, [clearOutcome]);

  const removeFile = useCallback(() => {
    clearFile();
    // Drop the transport's own error/data so the next attempt starts clean.
    definition.onResetTransport?.();
  }, [clearFile, definition]);

  const reset = useCallback(() => {
    isSubmittingRef.current = false;
    setIsSubmitting(false);
    clearFile();
    definition.onResetTransport?.();
  }, [clearFile, definition]);

  const upload = useCallback(async () => {
    if (!file || !validation.valid || isSubmittingRef.current) {
      return;
    }

    if (!isConfigured) {
      const notConfigured = definition.notConfiguredMessage ?? "";
      setPhase("failed");
      setMessage(notConfigured);
      onError?.(notConfigured);
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setPhase("uploading");
    clearOutcome();

    try {
      const response = await definition.upload(file);

      // A conclusive business failure is converted into a rejection by
      // hybridBaseQuery already; this keeps the check for a transport that resolves
      // one instead. Not `isApiSuccess`: on the REST transport the payload arrives
      // without a `status` at all, which that helper reads as a failure.
      if (readEnvelopeStatus((response as { status?: unknown } | null)?.status) === "failure") {
        throw new Error(readEnvelopeMessage(response as Parameters<typeof readEnvelopeMessage>[0]));
      }

      const successMessage =
        definition.getSuccessMessage?.(response)
        || readImportSuccessMessage(response)
        || definition.successFallbackMessage
        || "";

      if (isMountedRef.current) {
        setResult(definition.mapResult ? definition.mapResult(response) : null);
        setMessage(successMessage);
        setPhase("success");
      }

      onSuccess?.(successMessage);
    }
    catch (error) {
      const failureMessage = definition.getErrorMessage?.(error)
        || readImportFailureMessage(error, definition.unknownErrorMessage ?? "");

      if (isMountedRef.current) {
        setMessage(failureMessage);
        setPhase("failed");
      }

      onError?.(failureMessage);
    }
    finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [clearOutcome, definition, file, isConfigured, onError, onSuccess, validation.valid]);

  return {
    file,
    validation,
    phase,
    isUploading,
    canUpload: Boolean(file) && validation.valid && !isUploading && isConfigured,
    isConfigured,
    rules,
    acceptAttribute,
    result,
    message,
    selectFile,
    removeFile,
    reset,
    upload
  };
};
