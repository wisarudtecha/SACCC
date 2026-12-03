// src/cms/components/crm/DetailModal.tsx
import { type ReactNode, useState } from "react";
import { X } from "lucide-react";
import { useImageValidator } from "@/core/hooks/useImageValidator";
import { useTranslation } from "@/core/hooks/useTranslation";
import { Cell } from "@/cms/components/crm/View";
import { getColSpanClass } from "@/cms/utils/productHelper";
import type { Column } from "@/cms/types/product";
import Button from "@/core/components/ui/button/Button";

/**
 * One extra read-only tab of the detail modal.
 *
 * `renderExtra` was the first shape of this idea: ONE block of extra detail, either below the
 * column grid or as its own tab. A screen that holds several distinct blocks (the CRM Store's
 * attribute sections and its Loop Email block, for instance) needs more than one, so this carries
 * the same idea one step further without changing what `renderExtra` does.
 */
export interface DetailExtraTab<T> {
  /** Unique id, used for the tab button's DOM id - keep it stable across renders. */
  id: string;
  label: string;
  render: (item: T) => ReactNode;
}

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
  /**
   * Further read-only tabs, after the column grid (and after `renderExtra` when that is a tab too).
   * Supplying one turns the modal into a tabbed one even without `renderExtra`.
   */
  extraTabs?: DetailExtraTab<T>[];
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onImageClick?: (url: string, alt: string) => void;
}

/** The column grid is always the first tab; its id is fixed so existing tests keep resolving. */
const COLUMNS_TAB = "columns";
/** The `renderExtra` block, when it is shown as a tab. */
const EXTRA_TAB = "extra";

/** What one rendered tab needs: an id, its label, and the body it shows when selected. */
interface DetailTabEntry {
  id: string;
  label: string;
  content: ReactNode;
}

const DetailModal = <T,>({
  columns,
  data,
  open,
  title,
  getImage,
  renderExtra,
  extraTabLabel,
  columnsTabLabel,
  extraTabs,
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
  const [tabState, setTabState] = useState<{ data: T | null; tab: string }>({ data, tab: COLUMNS_TAB });

  if (tabState.data !== data) {
    setTabState({ data, tab: COLUMNS_TAB });
  }

  if (!open || !data) {
    return null;
  }

  const extraTabsList = extraTabs ?? [];
  const extraIsTab = renderExtra !== undefined && extraTabLabel !== undefined;
  const tabsEnabled = extraIsTab || extraTabsList.length > 0;

  const imageUrl = imageStatus === "valid" && image?.url ? image?.url : "/images/crm/placeholder.svg";

  const columnsBody = (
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
              <Cell col={col} item={data} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  /**
   * The tabs, in render order: the column grid, the `renderExtra` block (only when it has a label),
   * then whatever further tabs the screen supplied.
   */
  const tabEntries: DetailTabEntry[] = [
    { id: COLUMNS_TAB, label: columnsTabLabel ?? title, content: columnsBody },
    ...(extraIsTab && renderExtra !== undefined
      ? [{ id: EXTRA_TAB, label: extraTabLabel ?? "", content: renderExtra(data) }]
      : []),
    ...extraTabsList.map(entry => ({ id: entry.id, label: entry.label, content: entry.render(data) }))
  ];

  /**
   * The open tab. A tab list can change while the modal is open (a record whose details failed to
   * load, a screen that gains a section), so an id that no longer exists falls back to the grid
   * rather than rendering an empty panel.
   */
  const activeTabId = tabEntries.some(entry => entry.id === tabState.tab) ? tabState.tab : COLUMNS_TAB;
  const activeTab = tabEntries.find(entry => entry.id === activeTabId) ?? tabEntries[0];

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
            {tabEntries.map(entry => {
              const isActive = entry.id === activeTabId;

              return (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  id={`detail-modal-tab-${entry.id}`}
                  aria-selected={isActive}
                  aria-controls="detail-modal-panel"
                  // Roving tabindex: only the open tab is in the tab order.
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setTabState({ data, tab: entry.id })}
                  className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
                    isActive
                      ? "border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400"
                      : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90"
                  }`}
                >
                  {entry.label}
                </button>
              );
            })}
          </div>
        )}

        <div
          id={tabsEnabled ? "detail-modal-panel" : undefined}
          role={tabsEnabled ? "tabpanel" : undefined}
          aria-labelledby={tabsEnabled ? `detail-modal-tab-${activeTabId}` : undefined}
        >
          {tabsEnabled ? activeTab?.content : (
            <>
              {columnsBody}

              {/* The original extension point, unchanged: without a tab label the extra content is
                  appended BELOW the grid, so a screen that only wanted extra detail needed no
                  change when tabs arrived. */}
              {renderExtra !== undefined && (
                <div className="border-t border-gray-200 pb-6 dark:border-gray-700">
                  {renderExtra(data)}
                </div>
              )}
            </>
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
