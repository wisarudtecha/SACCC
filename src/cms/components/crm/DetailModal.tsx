// src/cms/components/crm/DetailModal.tsx
import { type ReactNode, useState } from "react";
import { X } from "lucide-react";
import { useImageValidator } from "@/core/hooks/useImageValidator";
import { useTranslation } from "@/core/hooks/useTranslation";
import { Cell } from "@/cms/components/crm/View";
import { getColSpanClass } from "@/cms/utils/productHelper";
import type { Column } from "@/cms/types/product";
import Button from "@/core/components/ui/button/Button";

interface DetailModalProps<T> {
  columns: Column<T>[];
  data: T | null;
  open: boolean;
  title: string;
  getImage?: (item: T) => { url: string; alt: string } | null;
  /**
   * Extra read-only content - an extension point for a screen that holds more than its list
   * columns show. Without `extraTabLabel` it renders BELOW the column grid (the behaviour every
   * existing caller gets); with it, the two halves become two tabs and the modal opens on the
   * columns, exactly as before.
   */
  renderExtra?: (item: T) => ReactNode;
  /** Tab label for the extension. Supplying it is what turns the extra content into a tab. */
  extraTabLabel?: string;
  /** Tab label for the column grid when tabs are in use. Defaults to `title`. */
  columnsTabLabel?: string;
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onImageClick?: (url: string, alt: string) => void;
}

type DetailTab = "columns" | "extra";

const DetailModal = <T,>({
  columns,
  data,
  open,
  title,
  getImage,
  renderExtra,
  extraTabLabel,
  columnsTabLabel,
  onClose,
  onDelete,
  onEdit,
  onImageClick
}: DetailModalProps<T>) => {
  const image = data ? getImage?.(data) : null;
  const imageStatus = useImageValidator(image?.url);
  const { t } = useTranslation();

  // Which tab is open, and the record it belongs to. A record change re-seeds the tab the same way
  // the store form re-seeds its draft: opening a different row must not land on the second tab.
  const [tabState, setTabState] = useState<{ data: T | null; tab: DetailTab }>({ data, tab: "columns" });

  if (tabState.data !== data) {
    setTabState({ data, tab: "columns" });
  }

  if (!open || !data) {
    return null;
  }

  const tabsEnabled = Boolean(renderExtra !== undefined && extraTabLabel);
  const tab = tabState.tab;
  const showColumns = !tabsEnabled || tab === "columns";
  const showExtra = renderExtra !== undefined && (!tabsEnabled || tab === "extra");

  const imageUrl = imageStatus === "valid" && image?.url ? image?.url : "/images/crm/placeholder.svg";

  return (
    <div className="fixed inset-0 bg-white/90 dark:bg-black/70 flex items-center justify-center z-9999">
      <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-semibold text-black dark:text-white">{title}</h2>
          
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        {image && (
          <div className="h-64 bg-gray-100 dark:bg-gray-800 rounded-lg flex items-center justify-center mb-4 overflow-hidden">
            <img
              src={imageUrl}
              alt={image.alt}
              className="w-full h-full object-cover cursor-pointer"
              onClick={() => onImageClick?.(image.url, image.alt)}
            />
          </div>
        )}

        {tabsEnabled && (
          <div
            role="tablist"
            aria-label={title}
            className="mb-2 flex gap-1 border-b border-gray-200 dark:border-gray-700"
          >
            <button
              type="button"
              role="tab"
              id="detail-modal-tab-columns"
              aria-selected={tab === "columns"}
              aria-controls="detail-modal-panel"
              tabIndex={tab === "columns" ? 0 : -1}
              onClick={() => setTabState({ data, tab: "columns" })}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
                tab === "columns"
                  ? "border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90"
              }`}
            >
              {columnsTabLabel ?? title}
            </button>

            <button
              type="button"
              role="tab"
              id="detail-modal-tab-extra"
              aria-selected={tab === "extra"}
              aria-controls="detail-modal-panel"
              tabIndex={tab === "extra" ? 0 : -1}
              onClick={() => setTabState({ data, tab: "extra" })}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
                tab === "extra"
                  ? "border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90"
              }`}
            >
              {extraTabLabel}
            </button>
          </div>
        )}

        <div
          id={tabsEnabled ? "detail-modal-panel" : undefined}
          role={tabsEnabled ? "tabpanel" : undefined}
          aria-labelledby={tabsEnabled ? (tab === "columns" ? "detail-modal-tab-columns" : "detail-modal-tab-extra") : undefined}
        >
          {showColumns && (
            <div className="py-6">
              {/* Two-column grid layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {columns.map(col => (
                  <div
                    key={String(col.key)}
                    className={getColSpanClass(col as unknown as Column<unknown>)}
                  >
                    <label className="text-gray-500 dark:text-gray-400 text-sm">{col.label}</label>

                    <div className="text-black dark:text-white font-semibold">
                      {/* {col.render ? col.render(data) : String(data[col.key as keyof T] || "")} */}
                      <Cell col={col} item={data} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* The extension point. With tabs it is the second tab's whole body; without them it is
              appended below the grid, so a screen that only wanted extra detail needed no change. */}
          {showExtra && (
            <div className={showColumns ? "border-t border-gray-200 pb-6 dark:border-gray-700" : "pb-6"}>
              {renderExtra(data)}
            </div>
          )}
        </div>

        <div className="flex gap-2 justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
          {onDelete && (
            <Button variant="outline-error" size="sm" onClick={onDelete}>
              {t("crud.common.delete")}
            </Button>
          )}
          {onEdit && (
            <Button variant="outline" size="sm" onClick={onEdit}>
              {t("crud.common.update")}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default DetailModal;
