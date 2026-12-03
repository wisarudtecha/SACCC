// /src/core/components/import/ImportDialog.tsx
/**
 * The shared import dialog: pick a file, have it checked as a file, upload it, and
 * show what came back.
 *
 * Everything that varies between modules arrives through `definition` - the title,
 * the template link, the transport, and the result panel. Everything here is the
 * part that does not vary: the picker, the checks, the progress, the failure block
 * and the retry.
 *
 * There is no row preview and no per-row error UI. Whether the file's contents are
 * valid is the backend's answer to give; this dialog intentionally has no opinion
 * about it.
 */
import React, { useEffect, useMemo, useRef } from "react";
import { AlertTriangle, Download, Upload } from "lucide-react";
import { CloseIcon } from "@/core/icons";
import { Modal } from "@/core/components/ui/modal";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { formatFileSize } from "@/core/utils/formatFileSize";
import ImportFileInfo, { type ImportFileStatusTone } from "@/core/components/import/ImportFileInfo";
import { useFileImport } from "@/core/components/import/useFileImport";
import type { ImportDialogDefinition } from "@/core/components/import/types";

interface ImportDialogProps<TResult> {
  isOpen: boolean;
  onClose: () => void;
  definition: ImportDialogDefinition<TResult>;
  /** Receives the success sentence, once per successful import. */
  onSuccess?: (message: string) => void;
  /** Receives the failure sentence, once per failed import. */
  onError?: (message: string) => void;
}

const FILE_INPUT_ID = "file-import-input";
const FILE_HINT_ID = "file-import-hint";
const RESULT_ID = "file-import-result";

const ImportDialog = <TResult,>({
  isOpen,
  onClose,
  definition,
  onSuccess,
  onError
}: ImportDialogProps<TResult>) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    file,
    validation,
    phase,
    isUploading,
    canUpload,
    isConfigured,
    rules,
    acceptAttribute,
    result,
    message,
    selectFile,
    removeFile,
    reset,
    upload
  } = useFileImport<TResult>({ definition, onSuccess, onError });

  // Reopening starts clean. Keyed on the open transition rather than on `isOpen`
  // alone: an effect that also re-ran when the phase settled would wipe the result
  // panel the moment the upload finished.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      reset();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, reset]);

  const sizeLimitLabel = formatFileSize(rules.maxSizeBytes);
  const formatsLabel = rules.extensions.join(", ");

  // The one key family built from a variable - guarded by importI18n.test.ts.
  const validationMessage = validation.valid
    ? ""
    : t(`common.file_import.error.${validation.code}`, {
      formats: formatsLabel,
      size: sizeLimitLabel
    });

  const status = useMemo((): { tone: ImportFileStatusTone; label: string } | null => {
    if (!file) {
      return null;
    }

    if (!validation.valid) {
      return { tone: "invalid", label: t("common.file_import.status.invalid") };
    }

    switch (phase) {
      case "uploading":
        return { tone: "uploading", label: t("common.file_import.status.uploading") };
      case "success":
        return { tone: "success", label: t("common.file_import.status.success") };
      case "failed":
        return { tone: "failed", label: t("common.file_import.status.failed") };
      default:
        return { tone: "ready", label: t("common.file_import.status.ready") };
    }
  }, [file, phase, t, validation.valid]);

  /**
   * An upload cannot be abandoned half-way in this version: there is no cancel
   * endpoint and no resume, so closing would only leave the user guessing whether
   * anything was imported. Throwing the dialog away is therefore held until the
   * request settles.
   */
  const handleRequestClose = () => {
    if (isUploading) {
      return;
    }
    onClose();
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    // Clear the input's own value so picking the SAME file again still fires
    // `change` - required after Remove.
    event.target.value = "";

    if (selected) {
      selectFile(selected);
    }
  };

  const isSettled = phase === "success";
  // The module's panel, or none - rendered as a component so it may use hooks.
  const ResultPanel = definition.renderResult;
  const uploadLabel = isUploading
    ? t("common.file_import.action.uploading")
    : phase === "failed"
      ? t("common.file_import.action.retry")
      : t("common.file_import.action.upload");

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      // The header already carries a close button, and it has an accessible name;
      // the Modal's own circle button has none, so two of them would leave a screen
      // reader with one unnamed close control.
      showCloseButton={false}
      className="max-w-2xl p-6 max-h-[85vh] overflow-y-auto"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {definition.title}
        </h3>
        <Button
          onClick={handleRequestClose}
          variant="ghost"
          size="sm"
          disabled={isUploading}
          ariaLabel={t("common.file_import.action.close")}
        >
          <CloseIcon className="w-4 h-4" />
        </Button>
      </div>

      {definition.description && (
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
          {definition.description}
        </p>
      )}

      {/* Formats, limit and the template link: everything a user needs before
          picking a file. */}
      <div className="mb-4 flex flex-col gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/[0.03] dark:text-gray-400 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
          <span>{t("common.file_import.formats", { formats: formatsLabel })}</span>
          <span>{t("common.file_import.size_limit", { size: sizeLimitLabel })}</span>
        </div>

        {definition.templateUrl ? (
          // `download` is a hint: the response's Content-Disposition decides the
          // filename, and the template is a static file in public/.
          <a
            href={definition.templateUrl}
            download
            className="inline-flex items-center gap-1 font-medium text-brand-500 hover:underline dark:text-brand-400"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("common.file_import.template.download")}
          </a>
        ) : (
          <span
            className="inline-flex items-center gap-1 text-gray-400 dark:text-gray-500"
            title={t("common.file_import.template.unavailable")}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("common.file_import.template.unavailable")}
          </span>
        )}
      </div>

      {/* The input stays mounted for the whole dialog so Replace can reuse it, and
          stays focusable (sr-only, not hidden) so it can be reached with Tab; the
          focus ring is drawn on the wrapper below, which is its sibling. */}
      <input
        ref={fileInputRef}
        id={FILE_INPUT_ID}
        type="file"
        accept={acceptAttribute}
        onChange={handleInputChange}
        disabled={isUploading}
        aria-describedby={FILE_HINT_ID}
        className="peer sr-only"
      />

      {file && status ? (
        <ImportFileInfo
          file={file}
          statusLabel={status.label}
          statusTone={status.tone}
          disabled={isUploading}
          onReplace={openFilePicker}
          onRemove={removeFile}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 peer-disabled:opacity-60 dark:border-gray-700">
          {/* The ring lives on this wrapper, not on the label: `peer-*` only reaches
              siblings, and the label is nested one level down from the input. */}
          <label
            htmlFor={FILE_INPUT_ID}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-3 text-sm text-white shadow-theme-xs transition hover:bg-brand-600"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t("common.file_import.file.browse")}
          </label>
          <p id={FILE_HINT_ID} className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {t("common.file_import.file.hint", { formats: formatsLabel })}
          </p>
        </div>
      )}

      {/* The check runs the moment a file is picked, so the reason sits next to the
          selection rather than next to a button that never became enabled. */}
      {validationMessage && (
        <p role="alert" className="mt-2 text-xs text-red-500 dark:text-red-400">
          {validationMessage}
        </p>
      )}

      {/* The endpoint is not set up yet: say so instead of enabling a button that
          cannot work. */}
      {!isConfigured && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {definition.notConfiguredMessage || t("common.file_import.error.not_configured")}
        </p>
      )}

      {/* Indeterminate on purpose: fetchBaseQuery reports when a request starts and
          finishes, not how many bytes went out, so a percentage here would be
          invented. */}
      {isUploading && (
        <div className="mt-4">
          <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
            {t("common.file_import.status.uploading")}
          </p>
          <div
            role="progressbar"
            aria-label={t("common.file_import.status.uploading")}
            aria-valuetext={t("common.file_import.status.uploading")}
            className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          >
            {/* Full width and pulsing: a partly-filled bar would read as a percentage,
                and there is no percentage to show. */}
            <div className="h-full w-full animate-pulse rounded-full bg-brand-500" />
          </div>
        </div>
      )}

      {phase === "failed" && message && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/10"
        >
          <p className="text-sm font-semibold text-red-800 dark:text-red-300">
            {t("common.file_import.error.title")}
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-400">{message}</p>
        </div>
      )}

      {isSettled && (
        <div className="mt-4" id={RESULT_ID}>
          {ResultPanel ? (
            <ResultPanel result={result} message={message} onStartNew={reset} />
          ) : (
            // The module did not supply a panel, so only what this layer can know
            // for certain is stated: that the import finished.
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-500/30 dark:bg-green-500/10">
              <p className="text-sm font-semibold text-green-800 dark:text-green-300">
                {t("common.file_import.success.title")}
              </p>
              {message && (
                <p className="mt-1 text-sm text-green-700 dark:text-green-400">{message}</p>
              )}
              <div className="mt-4 flex justify-end">
                <Button size="sm" variant="outline" onClick={reset}>
                  {t("common.file_import.action.start_new")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-gray-200 pt-6 dark:border-gray-700">
        {/* Cancel is held during an upload as well: closing is refused at that point,
            so an enabled button that does nothing would be worse than a disabled one. */}
        <Button onClick={handleRequestClose} variant="outline" disabled={isUploading}>
          {isSettled ? t("common.file_import.action.close") : t("common.cancel")}
        </Button>

        {!isSettled && (
          <Button
            onClick={upload}
            variant="primary"
            disabled={!canUpload}
            className={!canUpload ? "cursor-not-allowed disabled" : ""}
            startIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
          >
            {uploadLabel}
          </Button>
        )}
      </div>
    </Modal>
  );
};

export default ImportDialog;
