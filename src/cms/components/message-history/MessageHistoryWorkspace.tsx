// src/cms/components/message-history/MessageHistoryWorkspace.tsx
//
// The Message History screen itself. The same component serves both contexts:
//   - global   (`caseId` is "")  -> the whole organisation's inbox, and the signed-in user's Sent;
//   - one case (`caseId` is set) -> that case's inbound and outbound email.
// The backend decides the scope from the bearer token; nothing here sends a username.
//
// It is a master/detail layout: the folder tabs and the list on the left, the open message on the
// right. On a narrow screen the detail follows the list instead of sitting beside it.
//
// Everything the screen knows about querying lives in `useMessageHistory`; this file is layout and
// the four states a list can be in (loading / empty / error / rows).
import React, { useEffect, useRef } from "react";
import { Send } from "lucide-react";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import MessageDetail from "./MessageDetail";
import MessageFolderTabs from "./MessageFolderTabs";
import { folderPanelId, folderTabId } from "./messageHistoryDomIds";
import MessageList from "./MessageList";
import MessagePagination from "./MessagePagination";
import { useMessageHistory } from "./useMessageHistory";
import type { MessageHistoryUrlState } from "./messageHistoryUrl";

export interface MessageHistoryWorkspaceProps {
  /** `""` for the global history; a case id for the case-scoped one. */
  caseId: string;
  layout?: "page" | "modal";
  /**
   * The position the URL restored. Absent in the case modal, which has no URL of its own.
   */
  initialState?: MessageHistoryUrlState;
  /**
   * Called with the current position whenever it changes, so the page can write it into the URL.
   * The page passes `setSearchParams(..., { replace: true })`; the modal passes nothing.
   */
  onStateChange?: (state: MessageHistoryUrlState) => void;
  /**
   * Opens the send surface. Passed only by a caller that has already checked the reader's permission
   * and has a real case id; the workspace does not know about permissions, and a global history
   * (`caseId: ""`) never renders the control however this is set.
   */
  onSendEmail?: () => void;
}

const MessageHistoryWorkspace: React.FC<MessageHistoryWorkspaceProps> = ({
  caseId,
  layout = "page",
  initialState,
  onStateChange,
  onSendEmail
}) => {
  const { t } = useTranslation();
  const history = useMessageHistory({
    caseId,
    initialFolder: initialState?.folder,
    initialPage: initialState?.page,
    initialPageSize: initialState?.pageSize,
    initialMessageId: initialState?.messageId
  });

  const { folder, page, pageSize, selectedId } = history;

  // The handler is held in a ref so an inline arrow from the page cannot re-run this effect on
  // every render (a new function identity in a dependency array is a documented loop here).
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  // What this screen last reported upwards. A url that no longer matches it changed from the
  // OUTSIDE — a menu entry linking to the bare path, or a hand-edited address — and the screen must
  // adopt it. Comparing against the reported state (not against the current props) is what keeps a
  // user's own page switch from being reverted by a momentarily stale url.
  const reportedRef = useRef<MessageHistoryUrlState | null>(initialState ?? null);

  useEffect(() => {
    onStateChangeRef.current?.({ folder, page, pageSize, messageId: selectedId });
    reportedRef.current = { folder, page, pageSize, messageId: selectedId };
  }, [folder, page, pageSize, selectedId]);

  const { restore } = history;
  useEffect(() => {
    if (!initialState) {
      return;
    }
    const reported = reportedRef.current;
    const unchanged = reported
      && reported.folder === initialState.folder
      && reported.page === initialState.page
      && reported.pageSize === initialState.pageSize
      && reported.messageId === initialState.messageId;
    if (!unchanged) {
      restore(initialState);
    }
  }, [initialState, restore]);

  const isCaseScoped = caseId.trim() !== "";
  const emptyCopyKey = isCaseScoped
    ? `message_history.list.empty.${history.folder}`
    : `message_history.list.empty.global_${history.folder}`;

  // The two panes are INDEPENDENT, on a page and in the dialog alike.
  //
  // `items-start` stops the grid stretching the shorter pane to the taller one's height — which is
  // what made a one-row list as tall as its detail pane in the dialog. Each pane then sizes to its
  // own content and caps itself, so a long message scrolls inside its own box instead of moving the
  // list.
  //
  // The dialog cap is expressed against the dialog's own height (`h-[85vh]` in
  // CaseMessageHistoryModal) minus its chrome — title, tabs, paddings and gaps, about 10rem — because
  // a percentage cap resolves against a content-sized grid row, which is circular. Change one of the
  // two and the other has to follow.
  const paneClasses = layout === "modal"
    ? "grid min-h-0 flex-1 content-start gap-3 overflow-hidden md:grid-cols-[minmax(17rem,22rem)_1fr] md:items-start"
    : "grid gap-3 md:grid-cols-[minmax(17rem,22rem)_1fr] md:items-start";

  const paneCap = layout === "modal" ? "max-h-[calc(85vh-10rem)]" : "max-h-[70vh]";

  // The list pane owns a full height of its own (not the detail pane's) so the pagination footer
  // is pinned to its bottom even when there are only a few rows. The detail pane stays content-sized
  // and capped, so the two panes remain independent. In the dialog the height leaves room for the
  // dialog chrome (padding, header, tabs, gaps and the footer padding) inside its `85vh` box.
  const listPaneHeight = layout === "modal" ? "h-[calc(85vh-13rem)]" : "h-[70vh]";

  const listPaneClasses =
    `flex ${listPaneHeight} min-h-0 flex-col overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800`;

  const detailPaneClasses =
    `${paneCap} min-h-0 min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-gray-200 dark:border-gray-800`;

  // Sending belongs to a CASE, so the control renders on a case scope only - and only when the caller,
  // which owns the permission check, passed a handler.
  const sendAction = isCaseScoped && onSendEmail
    ? (
      <button
        type="button"
        data-testid="message-history-send"
        onClick={onSendEmail}
        className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white shadow-theme-xs transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {t("message_history.send.action.open")}
      </button>
    )
    : null;

  return (
    <section
      data-testid="message-history-root"
      // In the dialog the workspace must OWN a bounded height, otherwise the grid's `flex-1`
      // divides a content-sized section and the dialog clips a long list instead of scrolling it.
      // On a page it grows with its content, which is what a page wants.
      className={layout === "modal" ? "relative flex h-full min-h-0 flex-col gap-3 pb-10" : "flex min-h-0 flex-col gap-3"}
    >
      {/* One column: title, then the scope beneath it. Side by side put the scope under the
          dialog's absolutely-positioned close button in the case modal. */}
      <header data-testid="message-history-header" className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="message-history-title"
            className="min-w-0 text-base font-semibold text-gray-900 dark:text-white"
          >
            {t("message_history.title")}
          </h2>
          {/* On the page the action sits in the header. In the DIALOG it is rendered at the bottom
              edge instead (see `sendAction` below), because the dialog's own close button owns the
              top-right corner and a button placed here was hidden behind it. */}
          {layout === "page" && sendAction}
        </div>

        {/* The scope line stays UNDER the title: beside it in the dialog it sat beneath the
            absolutely-positioned close button. */}
        <span data-testid="message-history-scope" className="text-xs text-gray-500 dark:text-gray-400">
          {isCaseScoped
            ? t("message_history.scope_case").replace("_CASE_", caseId)
            : t("message_history.subtitle_global")}
        </span>
      </header>

      <MessageFolderTabs value={history.folder} onChange={history.setFolder} />

      <div className={paneClasses}>
        <div
          role="tabpanel"
          id={folderPanelId(history.folder)}
          aria-labelledby={folderTabId(history.folder)}
          data-testid="message-list-pane"
          className={listPaneClasses}
        >
          {/* The rows live in their own scroller so the pagination below stays put while they
              move, and `overscroll-contain` keeps a long list from scrolling the page behind the
              dialog once it reaches its end. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {history.listState === "loading" && (
              <p className="p-4 text-sm text-gray-500 dark:text-gray-400" aria-busy="true">
                {t("message_history.list.loading")}
              </p>
            )}

            {history.listState === "empty" && (
              <p className="p-4 text-sm text-gray-500 dark:text-gray-400">{t(emptyCopyKey)}</p>
            )}

            {history.listState === "error" && (
              <div className="flex flex-col items-start gap-2 p-4 text-sm text-error-600 dark:text-error-400">
                <p>{history.listError || t("message_history.list.error")}</p>
                <Button variant="outline" size="sm" onClick={history.retry}>
                  {t("message_history.list.retry")}
                </Button>
              </div>
            )}

            {history.listState === "ready" && (
              <MessageList
                items={history.items}
                folder={history.folder}
                selectedId={history.selectedId}
                onSelect={history.select}
              />
            )}
          </div>

          {history.listState === "ready" && history.totalPage > 0 && (
            <MessagePagination
              page={history.page}
              pageSize={history.pageSize}
              totalFiltered={history.totalFiltered}
              totalPage={history.totalPage}
              itemCount={history.items.length}
              onPageChange={history.setPage}
              onPageSizeChange={history.setPageSize}
            />
          )}
        </div>

        {/* Bottom-right of the dialog, clear of its close button and of both panes' own footers. */}
        {layout === "modal" && sendAction && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end">
            <span className="pointer-events-auto">{sendAction}</span>
          </div>
        )}

        <div data-testid="message-detail-pane" className={detailPaneClasses}>
          <MessageDetail
            item={history.detail}
            folder={history.folder}
            state={history.detailState}
            error={history.detailError}
            onRetry={history.retry}
          />
        </div>
      </div>
    </section>
  );
};

export default MessageHistoryWorkspace;
