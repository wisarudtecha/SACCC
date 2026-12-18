// src/cms/components/message-history/MessagePagination.tsx
//
// The list footer, built for a NARROW pane first. It replaces the shared `Pagination` here for two
// measured reasons: that component switches its layout at `xl` (so a ~22rem list pane got three
// stacked blocks with margins), and both of its controls are `h-11`, which is half a row of email.
//
// Layout: ONE row at every width, with the page-size control and the numbered pages only from
// `sm` up. Below that the reader gets what is actually usable in the space — previous / "Page 2 of
// 4" / next — instead of a wrapped block. Nothing scrolls sideways and nothing is clipped.
//
// Pagination stays SERVER-SIDE (`start`/`length` in the request, `totalFiltered`/`totalPage` from
// the response): the API reports both, so page jumps are exact and a page number is shareable.
//
// Plain <button> elements, not the shared `Button`, because these need `aria-current="page"`,
// `aria-label` and `disabled` on the same element and the shared component forwards none of them.
import React, { useId } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";

export interface MessagePaginationProps {
  page: number;
  pageSize: number;
  /** Total rows across all pages, from the response. */
  totalFiltered: number;
  totalPage: number;
  /** Rows on the current page, used only for the "showing x-y" text. */
  itemCount: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const MAX_VISIBLE_PAGES = 5;

const buildPageWindow = (page: number, totalPage: number): number[] => {
  if (totalPage <= MAX_VISIBLE_PAGES) {
    return Array.from({ length: totalPage }, (_unused, index) => index + 1);
  }
  const half = Math.floor(MAX_VISIBLE_PAGES / 2);
  let start = Math.max(1, page - half);
  const end = Math.min(totalPage, start + MAX_VISIBLE_PAGES - 1);
  start = Math.max(1, end - MAX_VISIBLE_PAGES + 1);
  return Array.from({ length: end - start + 1 }, (_unused, index) => start + index);
};

const baseButtonClasses =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const quietButtonClasses =
  `${baseButtonClasses} border-gray-300 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5`;
const currentButtonClasses =
  `${baseButtonClasses} border-brand-500 bg-brand-500 text-white`;

const MessagePagination: React.FC<MessagePaginationProps> = ({
  page,
  pageSize,
  totalFiltered,
  totalPage,
  itemCount,
  onPageChange,
  onPageSizeChange
}) => {
  const { t } = useTranslation();
  const pageSizeId = useId();

  const pageStart = (page - 1) * pageSize;
  const rangeText = t("crud.common.info")
    .replace("_START_", String(itemCount > 0 ? pageStart + 1 : 0))
    .replace("_END_", String(Math.min(pageStart + itemCount, totalFiltered)))
    .replace("_TOTAL_", String(totalFiltered));
  const pageText = t("crud.common.paginate.info")
    .replace("_PAGE_", String(page))
    .replace("_TOTAL_", String(totalPage));

  const onFirstPage = page <= 1;
  const onLastPage = page >= totalPage;

  return (
    <nav
      aria-label={t("message_history.list.pagination")}
      className="flex flex-col gap-2 border-t border-gray-200 px-2 py-2 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-300"
    >
      {/* Narrow panes and phones: previous / page x of y / next. */}
      <div
        data-testid="pagination-compact"
        className="flex items-center justify-between gap-2 sm:hidden"
      >
        <button
          type="button"
          aria-label={t("crud.common.paginate.previous")}
          disabled={onFirstPage}
          onClick={() => onPageChange(page - 1)}
          className={quietButtonClasses}
        >
          ‹
        </button>
        <span className="whitespace-nowrap">{pageText}</span>
        <button
          type="button"
          aria-label={t("crud.common.paginate.next")}
          disabled={onLastPage}
          onClick={() => onPageChange(page + 1)}
          className={quietButtonClasses}
        >
          ›
        </button>
      </div>

      {/* From `sm` up: the range, the page-size control and the numbered pages, wrapping rather
          than overflowing if the pane is still tight. */}
      <div
        data-testid="pagination-full"
        className="hidden flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex"
      >
        <span className="min-w-0 truncate">{rangeText}</span>

        <span className="flex items-center gap-2">
          <label htmlFor={pageSizeId} className="whitespace-nowrap">
            {t("crud.common.length_menu.show")}
          </label>
          <select
            id={pageSizeId}
            value={String(pageSize)}
            onChange={event => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-md border border-gray-300 bg-transparent px-1 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
          >
            {PAGE_SIZE_OPTIONS.map(option => (
              <option key={option} value={String(option)}>
                {option}
              </option>
            ))}
          </select>
          <span className="whitespace-nowrap">{t("crud.common.length_menu.entries")}</span>
        </span>

        <span className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label={t("crud.common.paginate.previous")}
            disabled={onFirstPage}
            onClick={() => onPageChange(page - 1)}
            className={quietButtonClasses}
          >
            ‹
          </button>
          {buildPageWindow(page, totalPage).map(candidate => (
            <button
              key={candidate}
              type="button"
              aria-current={candidate === page ? "page" : undefined}
              onClick={() => onPageChange(candidate)}
              className={candidate === page ? currentButtonClasses : quietButtonClasses}
            >
              {candidate}
            </button>
          ))}
          <button
            type="button"
            aria-label={t("crud.common.paginate.next")}
            disabled={onLastPage}
            onClick={() => onPageChange(page + 1)}
            className={quietButtonClasses}
          >
            ›
          </button>
        </span>
      </div>
    </nav>
  );
};

export default MessagePagination;
