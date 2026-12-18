// src/cms/components/message-history/messageHistoryUrl.ts
//
// The screen's position, as URL parameters. This is what makes Back work: clicking a case id pushes
// a new history entry, and the entry before it already describes the folder, the page and the open
// message, so the browser restores all three without any storage. It also makes "open Message
// History from the menu" a reset, because the menu links to the bare path.
//
// Keys: `folder`, `page`, `pageSize`, `message`. `caseId` is NOT one of them — the case scope belongs
// to the route (`/message-history?caseId=…`) and is read by the page, not by this module.
//
// Writing omits every default so a pristine screen has a clean URL; reading tolerates anything,
// because a URL is user-editable and a hand-typed page number must not break the screen.
import type { MessageFolder } from "@/cms/types/caseMessage";

export interface MessageHistoryUrlState {
  folder: MessageFolder;
  page: number;
  pageSize: number;
  messageId: string | null;
}

export const DEFAULT_FOLDER: MessageFolder = "inbox";
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 10;

/** The page sizes the footer offers. A value outside this set cannot be displayed by the control. */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

const readPositiveInteger = (value: string | null, fallback: number): number => {
  if (value === null) {
    return fallback;
  }
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 ? numeric : fallback;
};

export const readMessageHistoryParams = (search: URLSearchParams): MessageHistoryUrlState => {
  const folder: MessageFolder = search.get("folder") === "sent" ? "sent" : DEFAULT_FOLDER;

  const requestedPageSize = readPositiveInteger(search.get("pageSize"), DEFAULT_PAGE_SIZE);
  const pageSize = PAGE_SIZE_OPTIONS.includes(requestedPageSize)
    ? requestedPageSize
    : DEFAULT_PAGE_SIZE;

  const rawMessage = search.get("message");
  const messageId = typeof rawMessage === "string" && rawMessage.trim() !== ""
    ? rawMessage.trim()
    : null;

  return {
    folder,
    page: readPositiveInteger(search.get("page"), DEFAULT_PAGE),
    pageSize,
    messageId
  };
};

export const writeMessageHistoryParams = (state: MessageHistoryUrlState): URLSearchParams => {
  const params = new URLSearchParams();

  if (state.folder !== DEFAULT_FOLDER) {
    params.set("folder", state.folder);
  }
  if (state.page !== DEFAULT_PAGE) {
    params.set("page", String(state.page));
  }
  if (state.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set("pageSize", String(state.pageSize));
  }
  if (state.messageId !== null && state.messageId.trim() !== "") {
    params.set("message", state.messageId);
  }

  return params;
};
