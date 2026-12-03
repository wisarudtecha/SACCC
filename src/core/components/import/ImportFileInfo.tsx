// /src/core/components/import/ImportFileInfo.tsx
/**
 * The selected file: what it is called, how big it is, where it stands, and the two
 * actions a user needs - replace it, or remove it.
 *
 * Presentation only. The status text and tone are computed by the dialog, because
 * they depend on the upload phase, which this card has no business knowing.
 */
import React from "react";
import { FileSpreadsheet, FileText, RefreshCw, X } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import { formatFileSize } from "@/core/utils/formatFileSize";
import { getFileExtension } from "@/core/utils/importFile";

export type ImportFileStatusTone = "ready" | "invalid" | "uploading" | "success" | "failed";

/**
 * Tone classes written out in full: Tailwind scans the source for literal class
 * names, so an interpolated `bg-${tone}-50` would never be generated.
 */
const TONE_CLASSES: Record<ImportFileStatusTone, string> = {
  ready: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
  invalid: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400",
  uploading: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
  success: "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400",
  failed: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
};

interface ImportFileInfoProps {
  file: File;
  statusLabel: string;
  statusTone: ImportFileStatusTone;
  /** Both actions are held while an upload is in flight. */
  disabled?: boolean;
  onReplace: () => void;
  onRemove: () => void;
}

const ImportFileInfo: React.FC<ImportFileInfoProps> = ({
  file,
  statusLabel,
  statusTone,
  disabled = false,
  onReplace,
  onRemove
}) => {
  const { t } = useTranslation();
  // The spreadsheet icon follows the extension, not a module name: every importer
  // here takes a tabular file.
  const isSpreadsheet = getFileExtension(file.name) === ".xlsx";
  const FileIcon = isSpreadsheet ? FileSpreadsheet : FileText;

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-white/[0.03]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <FileIcon
            className="mt-0.5 h-8 w-8 shrink-0 text-brand-500 dark:text-brand-400"
            aria-hidden="true"
          />
          <div className="min-w-0">
            {/* The full name is in `title` and read out by screen readers, while
                the visible line truncates - an import file's name is often long
                and its tail is the part that identifies it. */}
            <p
              className="truncate text-sm font-medium text-gray-800 dark:text-gray-100"
              title={file.name}
            >
              {file.name}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {formatFileSize(file.size)}
            </p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASSES[statusTone]}`}
            >
              {statusLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            onClick={onReplace}
            disabled={disabled}
            startIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {t("common.file_import.file.replace")}
          </Button>
          <Button
            size="xs"
            variant="ghost-error"
            onClick={onRemove}
            disabled={disabled}
            ariaLabel={t("common.file_import.file.remove")}
            title={t("common.file_import.file.remove")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ImportFileInfo;
