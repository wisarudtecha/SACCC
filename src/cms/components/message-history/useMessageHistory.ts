// src/cms/components/message-history/useMessageHistory.ts
//
// One hook owns everything the Message History workspace needs to know: which folder is open,
// which page, which message is selected, and — the part that is easy to get wrong — WHICH
// operation answers each of those.
//
// Three decisions are load-bearing:
//
// 1. THE FOLDER DECIDES THE OPERATION, and the inactive operation is `skip`ped. That is what
//    makes "Send never shows Inbox rows" structurally true instead of a filter someone has to
//    remember, and it is why switching folders does not need stale data cleared by hand.
//
// 2. EVERY READ GOES THROUGH `currentData`, NEVER `data`. RTK Query's `data` is "the last
//    successful result this hook ever saw, whatever its argument was": on an argument change it
//    keeps serving the previous argument's payload until the new one SUCCEEDS. A failed read
//    never succeeds, so `data` would show the previous case's messages — or the previous
//    selection's email — indefinitely. `currentData` is scoped to the current argument.
//
// 3. A FAILED READ IS NOT AN EMPTY LIST. `readCaseMessageListPage` returns `null` for a
//    rejection (including the BFF's HTTP-style `status: "401"` envelope, which the shared
//    classifier calls "unknown"), and only an actual empty array produces the empty state.
//    See `src/cms/utils/caseMessageResponse.ts`.
//
// Pagination is server-side: the request carries `start`/`length`, and the page's own
// `currentPage`/`pageSize`/`totalFiltered`/`totalPage` drive the footer.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useGetCaseMessageInboundByIdQuery,
  useGetCaseMessageInboundListQuery,
  useGetCaseMessageOutboundByIdQuery,
  useGetCaseMessageOutboundListQuery
} from "@/cms/store/api/caseMessageApi";
import { readMutationError } from "@/core/utils/apiResponseStatus";
import {
  readCaseMessageFailureMessage,
  readCaseMessageListPage,
  readCaseMessageRecord
} from "@/cms/utils/caseMessageResponse";
import type { CaseMessageHistoryItem, MessageFolder } from "@/cms/types/caseMessage";
import type { MessageHistoryUrlState } from "./messageHistoryUrl";

/** Ten per page, matching the API's documented default. */
export const DEFAULT_PAGE_SIZE = 10;

export type MessageListState = "loading" | "ready" | "empty" | "error";
export type MessageDetailState = "idle" | "loading" | "ready" | "error";

export interface UseMessageHistoryArgs {
  /** `""` for the global history; a case id for the case-scoped one. */
  caseId: string;
  /**
   * What the URL restored. Read ONCE, at mount: they are the screen's starting position, not
   * controlled props, so a later change cannot fight the user's own paging.
   */
  initialFolder?: MessageFolder;
  initialPage?: number;
  initialPageSize?: number;
  initialMessageId?: string | null;
}

export interface UseMessageHistoryResult {
  folder: MessageFolder;
  setFolder: (folder: MessageFolder) => void;
  page: number;
  pageSize: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  /**
   * Adopt a position that came from outside — the url changed under the screen, e.g. the reader
   * clicked the menu entry, which links to the bare path. Without this the url would reset while
   * the component kept its old folder and open message.
   */
  restore: (state: MessageHistoryUrlState) => void;
  items: CaseMessageHistoryItem[];
  totalFiltered: number;
  totalPage: number;
  listState: MessageListState;
  /** The server's own wording for a failed read; `""` when it said nothing. */
  listError: string;
  selectedId: string | null;
  select: (id: string | null) => void;
  detail: CaseMessageHistoryItem | null;
  detailState: MessageDetailState;
  detailError: string;
  /** Re-request whatever is on screen. Never a page reload. */
  retry: () => void;
}

const isUsableId = (value: string | null): value is string =>
  typeof value === "string" && value.trim() !== "";

export const useMessageHistory = ({
  caseId,
  initialFolder,
  initialPage,
  initialPageSize,
  initialMessageId
}: UseMessageHistoryArgs): UseMessageHistoryResult => {
  // Lazy initialisers: the restored position is read exactly once, at mount.
  const [folder, setFolderState] = useState<MessageFolder>(() => initialFolder ?? "inbox");
  const [page, setPageState] = useState(() =>
    typeof initialPage === "number" && Number.isFinite(initialPage) && initialPage >= 1
      ? Math.trunc(initialPage)
      : 1
  );
  const [pageSize, setPageSizeState] = useState(() =>
    typeof initialPageSize === "number" && Number.isFinite(initialPageSize) && initialPageSize > 0
      ? Math.trunc(initialPageSize)
      : DEFAULT_PAGE_SIZE
  );
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    isUsableId(initialMessageId ?? null) ? (initialMessageId as string) : null
  );

  const start = (page - 1) * pageSize;

  // Only the active folder's list is requested. `caseId` is always a string, so the global
  // request really carries `caseId: ""` rather than dropping the key.
  const inboundQuery = useGetCaseMessageInboundListQuery(
    { caseId, start, length: pageSize },
    { skip: folder !== "inbox" }
  );
  const outboundQuery = useGetCaseMessageOutboundListQuery(
    { caseId, start, length: pageSize },
    { skip: folder !== "sent" }
  );

  const activeList = folder === "inbox" ? inboundQuery : outboundQuery;
  const activeListEnvelope = activeList.currentData;

  const listPage = useMemo(
    () => readCaseMessageListPage(activeListEnvelope),
    [activeListEnvelope]
  );

  const listError = useMemo(() => {
    if (activeList.isError) {
      return readMutationError(activeList.error);
    }
    return listPage === null && activeListEnvelope !== undefined
      ? readCaseMessageFailureMessage(activeListEnvelope)
      : "";
  }, [activeList.error, activeList.isError, activeListEnvelope, listPage]);

  const listState: MessageListState = (() => {
    if (activeList.isError || (activeListEnvelope !== undefined && listPage === null)) {
      return "error";
    }
    if (listPage === null) {
      return "loading";
    }
    return listPage.items.length === 0 ? "empty" : "ready";
  })();

  // The ById operation follows the folder as well: an Inbox id must never be asked of the
  // outbound endpoint (or the other way round), and an empty id is never requested at all.
  const hasSelection = isUsableId(selectedId);
  const inboundDetail = useGetCaseMessageInboundByIdQuery(selectedId ?? "", {
    skip: !hasSelection || folder !== "inbox"
  });
  const outboundDetail = useGetCaseMessageOutboundByIdQuery(selectedId ?? "", {
    skip: !hasSelection || folder !== "sent"
  });

  const activeDetail = folder === "inbox" ? inboundDetail : outboundDetail;
  const activeDetailEnvelope = activeDetail.currentData;

  const detail = useMemo(
    () => (hasSelection ? readCaseMessageRecord(activeDetailEnvelope) : null),
    [hasSelection, activeDetailEnvelope]
  );

  const detailError = useMemo(() => {
    if (activeDetail.isError) {
      return readMutationError(activeDetail.error);
    }
    return activeDetailEnvelope !== undefined
      ? readCaseMessageFailureMessage(activeDetailEnvelope)
      : "";
  }, [activeDetail.error, activeDetail.isError, activeDetailEnvelope]);

  const detailState: MessageDetailState = (() => {
    if (!hasSelection) {
      return "idle";
    }
    if (detail) {
      return "ready";
    }
    if (activeDetail.isError || activeDetailEnvelope !== undefined) {
      return "error";
    }
    return "loading";
  })();

  // A different case, or a different folder, is a different question: back to the first page,
  // and nothing selected from the old scope may survive into the new one.
  //
  // The ref starts at the pair the component MOUNTED with, so the first run of this effect is the
  // "nothing changed" case and is skipped. Without that guard the effect fired on mount and undid
  // everything the URL had restored — page 3 went back to 1 and the open message was dropped.
  const scopeRef = useRef({ caseId, folder });
  useEffect(() => {
    const previous = scopeRef.current;
    if (previous.caseId === caseId && previous.folder === folder) {
      return;
    }
    scopeRef.current = { caseId, folder };
    setPageState(1);
    setSelectedId(null);
  }, [caseId, folder]);

  const setFolder = useCallback((next: MessageFolder) => {
    setFolderState(next);
  }, []);

  const setPage = useCallback((next: number) => {
    setPageState(Number.isFinite(next) && next >= 1 ? Math.trunc(next) : 1);
  }, []);

  const setPageSize = useCallback((size: number) => {
    const safe = Number.isFinite(size) && size > 0 ? Math.trunc(size) : DEFAULT_PAGE_SIZE;
    setPageSizeState(safe);
    // A larger page can leave the current page number beyond the end of the collection.
    setPageState(1);
  }, []);

  const select = useCallback((id: string | null) => {
    setSelectedId(isUsableId(id) ? id : null);
  }, []);

  /**
   * Adopt a position from the url.
   *
   * `scopeRef` is updated FIRST so the reset effect below sees "the scope did not change" and does
   * not immediately clear the page and selection this call just set. That is the difference between
   * a restore and a scope change, and it is why the two live together.
   */
  const restore = useCallback((state: MessageHistoryUrlState) => {
    scopeRef.current = { caseId, folder: state.folder };
    setFolderState(state.folder);
    setPageState(Number.isFinite(state.page) && state.page >= 1 ? Math.trunc(state.page) : 1);
    setPageSizeState(
      Number.isFinite(state.pageSize) && state.pageSize > 0 ? Math.trunc(state.pageSize) : DEFAULT_PAGE_SIZE
    );
    setSelectedId(isUsableId(state.messageId) ? state.messageId : null);
  }, [caseId]);

  const retry = useCallback(() => {
    if (folder === "inbox") {
      void inboundQuery.refetch();
    } else {
      void outboundQuery.refetch();
    }
    if (!hasSelection) {
      return;
    }
    if (folder === "inbox") {
      void inboundDetail.refetch();
    } else {
      void outboundDetail.refetch();
    }
  }, [
    folder,
    hasSelection,
    inboundDetail,
    inboundQuery,
    outboundDetail,
    outboundQuery
  ]);

  return {
    folder,
    setFolder,
    page,
    pageSize,
    setPage,
    setPageSize,
    restore,
    items: listPage?.items ?? [],
    totalFiltered: listPage?.totalFiltered ?? 0,
    totalPage: listPage?.totalPage ?? 1,
    listState,
    listError,
    selectedId,
    select,
    detail,
    detailState,
    detailError,
    retry
  };
};
