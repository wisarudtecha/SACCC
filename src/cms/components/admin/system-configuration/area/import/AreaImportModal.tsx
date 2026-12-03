// /src/cms/components/admin/system-configuration/area/import/AreaImportModal.tsx
/**
 * Imports areas from an .xlsx/.csv file.
 *
 * Version 1 is a basic import: choose a file, have it checked as a file (not as
 * data), upload it, and report what came back. Nothing here previews rows or
 * reports per-row errors - that is the backend's validation, and it has no UI in
 * this version by design.
 *
 * Where the unfinished pieces are:
 *   - the endpoint and the multipart field name: `@/cms/store/api/area`
 *   - the template path: `./areaImportConfig.ts`
 *   - the response field names for the summary: `@/cms/utils/areaImportResponse`
 * All three degrade visibly rather than pretending to work.
 */
import React, { useEffect, useMemo, useRef } from "react";
import { AlertTriangle, Download, Upload } from "lucide-react";
import { CloseIcon } from "@/core/icons";
import { Modal } from "@/core/components/ui/modal";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { formatFileSize } from "@/core/utils/formatFileSize";
import { useFileImport } from "@/core/components/import/useFileImport";
import { getAreaImportTemplateUrl, useAreaImportDefinition } from "./areaImportConfig";
import AreaImportFileInfo from "./AreaImportFileInfo";
import type { AreaImportReport } from "@/cms/types/areaImport";
import AreaImportResultPanel from "./AreaImportResultPanel";

interface AreaImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the success sentence, once per successful import. */
  onSuccess?: (message: string) => void;
  /** Receives the failure sentence, once per failed import. */
  onError?: (message: string) => void;
}

const FILE_INPUT_ID = "area-import-file-input";
const FILE_HINT_ID = "area-import-file-hint";

const AreaImportModal: React.FC<AreaImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onError
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Area supplies the definition; the flow itself is shared. `result` is the report
  // the panel renders (Area's mapResult produced it).
  const definition = useAreaImportDefinition();
  const {
    file,
    validation,
    phase,
    isUploading,
    canUpload,
    isConfigured,
    rules,
    acceptAttribute,
    result: report,
    message,
    selectFile,
    removeFile,
    reset,
    upload
  } = useFileImport<AreaImportReport | null>({ definition, onSuccess, onError });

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

  const templateUrl = useMemo(() => getAreaImportTemplateUrl(), []);

  const sizeLimitLabel = formatFileSize(rules.maxSizeBytes);

  const validationMessage = validation.valid
    ? ""
    : t(`crud.area.import.error.${validation.code}`, { size: sizeLimitLabel });

  const status = useMemo(() => {
    if (!file) {
      return null;
    }

    if (!validation.valid) {
      return { tone: "invalid" as const, label: t("crud.area.import.status.invalid") };
    }

    switch (phase) {
      case "uploading":
        return { tone: "uploading" as const, label: t("crud.area.import.status.uploading") };
      case "success":
        return { tone: "success" as const, label: t("crud.area.import.status.success") };
      case "failed":
        return { tone: "failed" as const, label: t("crud.area.import.status.failed") };
      default:
        return { tone: "ready" as const, label: t("crud.area.import.status.ready") };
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

  const hasFile = Boolean(file);
  const isSettled = phase === "success";
  const uploadLabel = isUploading
    ? t("crud.area.import.action.uploading")
    : phase === "failed"
      ? t("crud.area.import.action.retry")
      : t("crud.area.import.action.upload");

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      // The header already carries a close button, and this one has an accessible
      // name ("Close"); the Modal's own circle button has none, so two of them
      // would leave a screen reader with one unnamed close control.
      showCloseButton={false}
      className="max-w-2xl p-6 max-h-[85vh] overflow-y-auto"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {t("crud.area.import.title")}
        </h3>
        <Button
          onClick={handleRequestClose}
          variant="ghost"
          size="sm"
          disabled={isUploading}
          ariaLabel={t("crud.area.import.action.close")}
        >
          <CloseIcon className="w-4 h-4" />
        </Button>
      </div>

      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        {t("crud.area.import.description")}
      </p>

      {/* Formats, limit and the template link: everything a user needs before
          picking a file. */}
      <div className="mb-4 flex flex-col gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/[0.03] dark:text-gray-400 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
          <span>{t("crud.area.import.formats")}</span>
          <span>{t("crud.area.import.size_limit", { size: sizeLimitLabel })}</span>
        </div>

        {templateUrl ? (
          // `download` is a hint: the response's Content-Disposition decides the
          // filename, and the template is a static file in public/.
          <a
            href={templateUrl}
            download
            className="inline-flex items-center gap-1 font-medium text-brand-500 hover:underline dark:text-brand-400"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("crud.area.import.template.label")}
          </a>
        ) : (
          <span
            className="inline-flex items-center gap-1 text-gray-400 dark:text-gray-500"
            title={t("crud.area.import.template.unavailable")}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("crud.area.import.template.unavailable")}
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

      {hasFile && file && status ? (
        <AreaImportFileInfo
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
            {t("crud.area.import.field.file.browse")}
          </label>
          <p id={FILE_HINT_ID} className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {t("crud.area.import.field.file.hint")}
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

      {file && (
        <p id={FILE_HINT_ID} className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {t("crud.area.import.field.file.hint")}
        </p>
      )}

      {/* No endpoint yet: say so instead of enabling a button that cannot work. */}
      {!isConfigured && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t("crud.area.import.hint.not_configured")}
        </p>
      )}

      {/* Indeterminate on purpose: fetchBaseQuery reports when a request starts and
          finishes, not how many bytes went out, so a percentage here would be
          invented. See the note in useAreaImport.ts. */}
      {isUploading && (
        <div className="mt-4">
          <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
            {t("crud.area.import.status.uploading")}
          </p>
          <div
            role="progressbar"
            aria-label={t("crud.area.import.status.uploading")}
            aria-valuetext={t("crud.area.import.status.uploading")}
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
            {t("crud.area.import.error.title")}
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-400">{message}</p>
        </div>
      )}

      {isSettled && (
        <div className="mt-4">
          <AreaImportResultPanel report={report} message={message} onStartNew={reset} />
        </div>
      )}

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-gray-200 pt-6 dark:border-gray-700">
        {/* Cancel is held during an upload as well: closing is refused at that point,
            so an enabled button that does nothing would be worse than a disabled one. */}
        <Button onClick={handleRequestClose} variant="outline" disabled={isUploading}>
          {isSettled ? t("crud.area.import.action.close") : t("crud.common.form.action.cancel")}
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

export default AreaImportModal;
